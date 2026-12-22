import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, afterEach, before, beforeEach, describe, test } from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import { hashPassword } from '../admin/password.js';
import { createAdminRepository } from '../admin/repository.js';
import { buildApp } from '../app.js';
import { createBots } from '../bot/manager.js';
import { createContentService } from '../content/service.js';
import { loadConfig } from '../config.js';
import { openDatabase, retryWhileUnreachable } from '../db/client.js';
import { botChats, bots as botsTable, leads, ownerMessages } from '../db/schema.js';
import { createSecretBox } from '../lib/secret-box.js';
import { createFakeMessenger } from './fake-messenger.js';

const ACCOUNT = { username: 'sara', password: 'a long test password' };
const SECRET = 'a key for the tests, long enough to be one';
const TOKENS = { telegram: '123:telegram-secret', bale: '456:bale-secret' };
const OWNER = 900;
const CUSTOMER = 1000;

let database;
let content;
let telegram;
let bale;
let bots;
let app;
let cookie;

/** Two messengers behind one fetch, like on the internet. */
const fetch = (url, options) =>
  (url.startsWith('https://tapi.bale.ai/') ? bale : telegram).fetch(url, options);

async function open(options) {
  bots = await createBots({
    db: database.db,
    getContent: content.getContent,
    secretKey: SECRET,
    fetch,
    ...options,
  });
  app = await buildApp({ db: database.db, content, bots, logLevel: 'silent' });
  bots.start();
}
async function close() {
  await bots.stop();
  await app.close();
}

const call = (method, path, payload, headers = {}) =>
  app.inject({
    method,
    url: `/api/v1${path}`,
    payload,
    headers: { cookie, 'sec-fetch-site': 'same-origin', ...headers },
  });
const until = async (check) => {
  for (let i = 0; i < 300; i++) {
    if (await check()) return;
    await wait(10);
  }
  assert.fail('waited too long');
};
const describeBot = async (platform) =>
  (await call('GET', '/admin/bots')).json().data.find((bot) => bot.platform === platform);
const connect = (platform, changes) =>
  call('PUT', `/admin/bots/${platform}`, {
    token: TOKENS[platform],
    currentPassword: ACCOUNT.password,
    ...changes,
  });
const say = (messenger, chatId, text, extra) =>
  messenger.push({
    message: { message_id: 1, chat: { id: chatId, type: 'private' }, text, ...extra },
  });
const texts = (messenger, chatId) => messenger.sentTo(chatId).map(({ text }) => text);

/** Connects a bot and its owner, the way a person does it in the panel. */
async function connectWithOwner(platform, messenger) {
  const { ownerLink } = (await connect(platform)).json().meta;
  say(messenger, OWNER, ownerLink.command);
  await until(async () => (await describeBot(platform)).hasOwner);
}

async function sendLead(name = 'رضا') {
  const response = await call('POST', '/leads', {
    requestId: randomUUID(),
    name,
    phone: `0912${String(Math.random()).slice(2, 9)}`,
    projectType: 'آشپزخانه',
  });
  assert.equal(response.statusCode, 201);
  const [lead] = (await call('GET', '/admin/leads')).json().data;
  return { ...lead, chats: response.json().data.chats };
}

before(async () => {
  database = await openDatabase({ inMemory: true });
  content = await createContentService(database.db);
  await createAdminRepository(database.db).saveAdmin(
    ACCOUNT.username,
    await hashPassword(ACCOUNT.password),
  );
});
after(() => database.close());
beforeEach(async () => {
  for (const table of [ownerMessages, botChats, leads, botsTable]) await database.db.delete(table);
  telegram = createFakeMessenger();
  bale = createFakeMessenger();
  await open();
  const response = await call('POST', '/admin/session', ACCOUNT, { cookie: '' });
  cookie = response.headers['set-cookie'].split(';')[0];
});
afterEach(close);

describe('connecting a bot in the panel', () => {
  test('shows both messengers, and neither on the site while they are off', async () => {
    const list = (await call('GET', '/admin/bots')).json().data;
    assert.deepEqual(
      list.map(({ platform, state, url }) => [platform, state, url]),
      [
        ['telegram', 'off', null],
        ['bale', 'off', null],
      ],
    );
    assert.deepEqual((await call('GET', '/content')).json(), { data: {} });
  });

  test('puts it on the site, keeps the token locked and never shows it', async () => {
    const answer = await connect('bale');
    assert.equal(answer.statusCode, 200);
    assert.doesNotMatch(answer.body, /bale-secret/);
    assert.equal((await describeBot('bale')).url, 'https://ble.ir/balout_test_bot');
    const { chats } = (await call('GET', '/content')).json().data;
    assert.deepEqual(chats, [
      { platform: 'bale', label: 'بله', url: 'https://ble.ir/balout_test_bot' },
    ]);
    const [row] = await database.db.select().from(botsTable);
    assert.doesNotMatch(JSON.stringify(row), /bale-secret/);
    assert.doesNotMatch((await call('GET', '/admin/bots')).body, /bale-secret/);
  });

  test('needs a session, the password and a token the messenger accepts', async () => {
    assert.equal((await call('GET', '/admin/bots', undefined, { cookie: '' })).statusCode, 401);
    assert.equal(
      (await call('PUT', '/admin/bots/bale', {}, { 'sec-fetch-site': 'cross-site' })).statusCode,
      403,
    );
    const fieldOf = async (response) => (await response).json().error.details[0].field;
    assert.equal(await fieldOf(connect('bale', { currentPassword: 'wrong' })), 'currentPassword');
    assert.equal(await fieldOf(connect('bale', { token: 'hello' })), 'token');
    assert.equal(bale.calls.length, 0);
    bale.failNext('getMe', { error_code: 401, description: 'Unauthorized' });
    assert.equal(await fieldOf(connect('bale')), 'token');
    bale.failNext('getMe');
    assert.equal((await connect('bale')).statusCode, 503);
    assert.equal((await connect('whatsapp')).statusCode, 404);
    assert.equal((await describeBot('bale')).state, 'off');
  });

  test('survives a restart, but not another SECRET_KEY', async () => {
    await connectWithOwner('bale', bale);
    await close();
    await open();
    await until(async () => (await describeBot('bale')).state === 'online');
    assert.equal((await describeBot('bale')).hasOwner, true);
    await close();
    await open({ secretKey: `another ${SECRET}` });
    assert.equal((await describeBot('bale')).state, 'locked');
    assert.deepEqual(bots.links(), []);
  });

  test('can be taken back', async () => {
    await connect('bale');
    const remove = (currentPassword) =>
      call('POST', '/admin/bots/bale/removal', { currentPassword });
    assert.equal((await remove('wrong')).statusCode, 422);
    assert.equal((await remove(ACCOUNT.password)).statusCode, 200);
    assert.equal((await describeBot('bale')).state, 'off');
    assert.deepEqual(await database.db.select().from(botsTable), []);
    assert.deepEqual((await call('GET', '/content')).json(), { data: {} });
  });

  test('is refused without SECRET_KEY; the bot of the server settings still works', async () => {
    await close();
    const envBot = { token: '9:server', platform: 'telegram', ownerId: OWNER };
    await open({ secretKey: null, envBot });
    assert.equal((await connect('bale')).json().error.code, 'no_secret_key');
    await until(async () => (await describeBot('telegram')).state === 'online');
    assert.equal((await describeBot('telegram')).source, 'server');
    const removal = { currentPassword: ACCOUNT.password };
    const refused = await call('POST', '/admin/bots/telegram/removal', removal);
    assert.equal(refused.json().error.code, 'not_from_panel');
  });
});

describe('the owner', () => {
  test('is whoever opens the secret link first', async () => {
    const { ownerLink } = (await connect('telegram')).json().meta;
    assert.match(ownerLink.url, /^https:\/\/t\.me\/balout_test_bot\?start=owner_[\w-]{22}$/);
    say(telegram, 5, '/start owner_guessed-code-000000000');
    say(telegram, OWNER, ownerLink.command);
    say(telegram, 6, ownerLink.command);
    await until(() => telegram.sentTo(6).length);
    assert.match(texts(telegram, 5)[0], /قدیمی/);
    assert.match(texts(telegram, OWNER)[0], /وصل شد/);
    assert.match(texts(telegram, 6)[0], /قدیمی/);

    assert.equal((await call('POST', '/admin/bots/telegram/test')).statusCode, 200);
    assert.match(texts(telegram, OWNER).at(-1), /آزمایشی/);
  });

  test('is asked for again only when the bot is another one', async () => {
    await connectWithOwner('telegram', telegram);
    const renewed = await connect('telegram', { token: '123:renewed-token' });
    assert.equal(renewed.json().meta.ownerLink, null);
    assert.equal((await describeBot('telegram')).hasOwner, true);
    const other = await connect('telegram', { token: '789:other-bot' });
    assert.ok(other.json().meta.ownerLink);
    assert.equal((await describeBot('telegram')).hasOwner, false);
  });

  test('gets no test message without a connection', async () => {
    assert.equal((await call('POST', '/admin/bots/bale/test')).json().error.code, 'bot_off');
    await connect('bale');
    assert.equal((await call('POST', '/admin/bots/bale/test')).json().error.code, 'no_owner');
  });
});

describe('two bots at once', () => {
  beforeEach(async () => {
    await connectWithOwner('telegram', telegram);
    await connectWithOwner('bale', bale);
    telegram.clear();
    bale.clear();
  });

  test('both owners hear of a request once, and its sender gets both links', async () => {
    const lead = await sendLead();
    assert.deepEqual(
      lead.chats.map(({ label }) => label),
      ['تلگرام', 'بله'],
    );
    await until(() => telegram.sentTo(OWNER).length && bale.sentTo(OWNER).length);
    await bots.notifyOwners();
    assert.equal(telegram.sentTo(OWNER).length, 1);
    assert.equal(bale.sentTo(OWNER).length, 1);
    assert.match(texts(bale, OWNER)[0], new RegExp(lead.trackingCode));
  });

  test('an answer on one messenger reaches a customer on the other', async () => {
    const lead = await sendLead();
    await until(() => telegram.sentTo(OWNER).length && bale.sentTo(OWNER).length);
    const announced = telegram.lastMessageId();
    say(bale, CUSTOMER, `/start ${lead.chats[1].url.split('=')[1]}`);
    await until(() => bale.sentTo(CUSTOMER).length === 2);
    say(telegram, OWNER, 'فردا می‌آییم', { reply_to_message: { message_id: announced } });
    await until(() => bale.sentTo(CUSTOMER).length === 3);
    assert.match(texts(bale, CUSTOMER)[2], /فردا می‌آییم/);
    await until(() => telegram.sentTo(OWNER).length === 2);
    assert.match(texts(telegram, OWNER)[1], /فرستاده شد/);
  });

  test('the panel writes to the customer once they opened the bot', async () => {
    const lead = await sendLead();
    const path = `/admin/leads/${lead.id}`;
    const write = () => call('POST', `${path}/messages`, { text: 'سلام، کی بیاییم؟' });
    assert.deepEqual((await call('GET', path)).json().data.messengers, []);
    assert.equal((await write()).json().error.code, 'not_in_bot');

    say(bale, CUSTOMER, `/start ${lead.chats[1].url.split('=')[1]}`);
    await until(() => bale.sentTo(CUSTOMER).length === 2);
    const { data } = (await write()).json();
    assert.deepEqual(data.messengers, ['بله']);
    assert.match(texts(bale, CUSTOMER)[2], /کی بیاییم/);
    assert.deepEqual(
      data.events.map(({ kind, text, author }) => [kind, text, author]),
      [['message', 'بله: سلام، کی بیاییم؟', 'sara']],
    );

    bale.failNext('sendMessage', { error_code: 403, description: 'Forbidden' });
    assert.equal((await write()).json().error.code, 'not_sent');
    assert.equal((await call('GET', path)).json().data.events.length, 1);
  });
});

test('with an owner on one messenger only, questions from the other go there', async () => {
  await connectWithOwner('telegram', telegram);
  await connect('bale');
  await until(async () => (await describeBot('bale')).state === 'online');
  say(bale, CUSTOMER, 'لولای کابینتم شکسته');
  await until(() => telegram.sentTo(OWNER).length === 2);
  assert.match(texts(telegram, OWNER)[1], /سؤال مشتری از بله/);
  await until(() => bale.sentTo(CUSTOMER).length === 1);
  const question = telegram.lastMessageId();
  say(telegram, OWNER, 'درستش می‌کنیم', { reply_to_message: { message_id: question } });
  await until(() => bale.sentTo(CUSTOMER).length === 2);
  assert.match(texts(bale, CUSTOMER)[1], /درستش می‌کنیم/);
});

test('locked secrets open only with the same key, for the same place and unchanged', () => {
  const box = createSecretBox(SECRET);
  const sealed = box.lock('1:token', 'bale');
  assert.equal(box.open(sealed, 'bale'), '1:token');
  assert.notEqual(box.lock('1:token', 'bale'), sealed);
  assert.equal(box.open(sealed, 'telegram'), null);
  assert.equal(createSecretBox(`x${SECRET}`).open(sealed, 'bale'), null);
  assert.equal(box.open(`${sealed.slice(0, -2)}AA`, 'bale'), null);
  assert.equal(box.open('nonsense', 'bale'), null);
});

describe('with a webhook, on servers that sleep', () => {
  const SITE = 'https://balout.example';
  let others;

  /** One more server on the same database, as a host starts them when it needs to. */
  async function openAnother() {
    const itsBots = await createBots({
      db: database.db,
      getContent: content.getContent,
      secretKey: SECRET,
      webhookBase: SITE,
      fetch,
    });
    const itsApp = await buildApp({ db: database.db, content, bots: itsBots, logLevel: 'silent' });
    itsBots.start();
    others.push({ bots: itsBots, app: itsApp });
    return itsApp;
  }
  const addressOf = (messenger) =>
    messenger.calls.findLast(({ method }) => method === 'setWebhook').payload.url;
  /** The messenger brings a message; what it caused is done when the answer is there. */
  const bring = (server, messenger, chatId, text, extra) =>
    server.inject({
      method: 'POST',
      url: new URL(addressOf(messenger)).pathname,
      payload: {
        update_id: 1,
        message: { message_id: 1, chat: { id: chatId, type: 'private' }, text, ...extra },
      },
    });

  beforeEach(async () => {
    others = [];
    await close();
    await open({ webhookBase: SITE });
  });
  afterEach(async () => {
    for (const other of others) {
      await other.bots.stop();
      await other.app.close();
    }
  });

  test('the messenger is told where to go and nothing is fetched', async () => {
    assert.equal((await connect('bale')).statusCode, 200);
    assert.equal((await describeBot('bale')).state, 'online');
    assert.match(addressOf(bale), /^https:\/\/balout\.example\/api\/v1\/bots\/bale\/[\w-]{43}$/);
    assert.doesNotMatch(addressOf(bale), /bale-secret/);
    assert.ok(!bale.calls.some(({ method }) => method === 'getUpdates'));
    await bring(app, bale, CUSTOMER, 'قیمت متری چند؟');
    assert.equal(bale.sentTo(CUSTOMER).length, 1);
  });

  test('only the messenger gets in', async () => {
    await connect('bale');
    const path = new URL(addressOf(bale)).pathname;
    const send = (url, payload = { update_id: 1 }) => app.inject({ method: 'POST', url, payload });
    assert.equal((await send(path)).statusCode, 200);
    assert.equal((await send(`${path.slice(0, -1)}!`)).statusCode, 404);
    assert.equal((await send(path.replace('/bale/', '/telegram/'))).statusCode, 404);
    assert.equal((await send('/api/v1/bots/nothing/x')).statusCode, 404);
    assert.equal((await app.inject({ method: 'POST', url: path })).statusCode, 404);
  });

  test('the owner link, the owner and the requests work across servers', async () => {
    const { ownerLink } = (await connect('telegram')).json().meta;
    const second = await openAnother();
    await bring(second, telegram, OWNER, ownerLink.command);
    await bring(app, telegram, 6, ownerLink.command);
    assert.match(texts(telegram, OWNER)[0], /وصل شد/);
    assert.match(texts(telegram, 6)[0], /قدیمی/);
    assert.equal((await describeBot('telegram')).hasOwner, true);

    // Told before the visitor has the answer: the server may sleep right after.
    const lead = await sendLead();
    assert.match(texts(telegram, OWNER).at(-1), new RegExp(lead.trackingCode));
  });

  test('a server that slept through the connection of a bot still knows it', async () => {
    const second = await openAnother();
    await connect('bale');
    const response = await bring(second, bale, CUSTOMER, 'سلام');
    // Looked up at most every few seconds, so the first try may be refused; the messenger repeats it.
    assert.ok([200, 404].includes(response.statusCode));
    others[0].bots.refresh();
    await until(async () => (await bring(second, bale, CUSTOMER, 'سلام')).statusCode === 200);
    await call('POST', '/admin/bots/bale/removal', { currentPassword: ACCOUNT.password });
    assert.equal(bale.calls.at(-1).method, 'deleteWebhook');
    await others[0].bots.refresh();
    assert.deepEqual(others[0].bots.links(), []);
  });

  test('waking up asks once and does not register again', async () => {
    await connect('bale');
    bale.clear();
    await openAnother();
    await until(() => others[0].bots.describe()[1].state === 'online');
    assert.deepEqual(
      bale.calls.map(({ method }) => method),
      ['getWebhookInfo'],
    );
  });

  test('a site the messenger cannot reach is shown in the panel and takes the button away', async () => {
    await connect('telegram');
    telegram.webhook({ pending_update_count: 2, last_error_date: Date.now() / 1000 });
    await openAnother();
    await until(() => others[0].bots.describe()[0].state === 'undelivered');
    assert.deepEqual(others[0].bots.links(), []);
  });

  test('a messenger that does not answer once leaves the button', async () => {
    await connect('bale');
    for (let i = 0; i < 3; i++) bale.failNext('getWebhookInfo');
    await openAnother();
    assert.equal(others[0].bots.links().length, 1);
  });
});

test('webhooks are for a public address only', () => {
  const online = { NODE_ENV: 'production', DATABASE_URL: 'postgresql://x' };
  const baseOf = (env) => loadConfig(env).webhookBase;
  assert.equal(baseOf({ ...online, SITE_URL: 'https://a.example' }), 'https://a.example');
  assert.equal(baseOf({ ...online, SITE_URL: 'http://a.example' }), null);
  assert.equal(baseOf({ SITE_URL: 'https://a.example' }), null);
  assert.equal(baseOf(online), null);
  const vercel = { ...online, VERCEL: '1', VERCEL_PROJECT_PRODUCTION_URL: 'a.vercel.app' };
  assert.equal(baseOf(vercel), 'https://a.vercel.app');
  assert.equal(loadConfig(vercel).trustProxy, true);
});

test('a database that is still waking up gets another try, a wrong password does not', async () => {
  const failing = (error, times) => {
    let calls = 0;
    const run = async () => {
      calls += 1;
      if (calls <= times) throw error;
      return calls;
    };
    return { run, count: () => calls };
  };
  const timeout = new Error('Connection terminated due to connection timeout');
  const options = { delay: 1 };
  assert.equal(await retryWhileUnreachable(failing(timeout, 2).run, options), 3);
  await assert.rejects(retryWhileUnreachable(failing(timeout, 9).run, options));
  const wrong = failing(Object.assign(new Error('password'), { code: '28P01' }), 9);
  await assert.rejects(retryWhileUnreachable(wrong.run, options));
  assert.equal(wrong.count(), 1);
});
