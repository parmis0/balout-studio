import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, beforeEach, describe, test } from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import { eq } from 'drizzle-orm';
import { buildContent } from '../../shared/content/build.js';
import { formatNumber } from '../../shared/format.js';
import { buildApp } from '../app.js';
import { createBot } from '../bot/index.js';
import { createBots } from '../bot/manager.js';
import { createMessages } from '../bot/messages.js';
import { createTopics } from '../bot/topics.js';
import { loadConfig } from '../config.js';
import { openDatabase } from '../db/client.js';
import { botChats, leads, ownerMessages } from '../db/schema.js';
import { createFakeMessenger } from './fake-messenger.js';

const content = buildContent();
const { SITE } = content;
const { topics: TOPICS, matchTopics } = createTopics(content);
const { menuKeyboard } = createMessages(content, TOPICS);

const OWNER = 900;
const TOKEN = '123:secret-token';

let database;
let messenger;
let bot;
let customer = 1000;
let updateId = 0;

const newBot = (options) =>
  createBot({ db: database.db, token: TOKEN, ownerId: OWNER, fetch: messenger.fetch, ...options });

const chatOf = (id) => ({ id, type: 'private' });
const write = (chatId, text, extra) =>
  bot.handleUpdate({
    update_id: ++updateId,
    message: { message_id: 1, chat: chatOf(chatId), from: { first_name: 'علی' }, text, ...extra },
  });
const press = (chatId, data) =>
  bot.handleUpdate({
    update_id: ++updateId,
    callback_query: {
      id: 'press',
      from: { first_name: 'علی' },
      message: { message_id: 7, chat: chatOf(chatId) },
      data,
    },
  });
const replyToLast = (text, extra) =>
  write(OWNER, text, { reply_to_message: { message_id: messenger.lastMessageId() }, ...extra });

async function storeLead(changes) {
  const [lead] = await database.db
    .insert(leads)
    .values({
      requestId: randomUUID(),
      trackingCode: `BL-${randomUUID().slice(0, 6)}`,
      chatCode: randomUUID(),
      name: 'سارا',
      phone: '09121234567',
      projectType: 'آشپزخانه',
      // Too old to be announced, new enough for the link of the form.
      createdAt: new Date(Date.now() - 4 * 24 * 3600 * 1000),
      ...changes,
    })
    .returning();
  return lead;
}
const findLead = async (id) => (await database.db.select().from(leads).where(eq(leads.id, id)))[0];
const until = async (check) => {
  for (let i = 0; i < 300; i++) {
    if (await check()) return;
    await wait(10);
  }
  assert.fail('waited too long');
};

before(async () => {
  database = await openDatabase({ inMemory: true });
});
after(() => database.close());
beforeEach(async () => {
  await database.db.delete(ownerMessages);
  await database.db.delete(botChats);
  await database.db.delete(leads);
  messenger = createFakeMessenger();
  bot = newBot();
  customer += 1;
});

describe('opening the bot', () => {
  test('recognises the customer by the link of the form', async () => {
    const lead = await storeLead();
    await write(customer, `/start ${lead.chatCode}`);
    const [greeting, menu] = messenger.sentTo(customer);
    assert.match(greeting.text, /سارا/);
    assert.match(greeting.text, new RegExp(lead.trackingCode));
    assert.ok(menu.reply_markup.inline_keyboard.length > 3);
  });

  test('a link works for one person only', async () => {
    const lead = await storeLead();
    await write(customer, `/start ${lead.chatCode}`);
    await write(customer + 500, `/start ${lead.chatCode}`);
    const texts = messenger.sentTo(customer + 500).map(({ text }) => text);
    assert.doesNotMatch(texts.join(), /سارا|BL-/);

    messenger.clear();
    await write(customer, `/start ${lead.chatCode}`);
    assert.match(messenger.sentTo(customer)[0].text, /سارا/);
  });

  test('refuses an old link, a tracking code and a missing code', async () => {
    const old = await storeLead({ createdAt: new Date(Date.now() - 8 * 24 * 3600 * 1000) });
    const lead = await storeLead();
    for (const code of [old.chatCode, lead.trackingCode, ''])
      await write(customer, `/start ${code}`);
    assert.doesNotMatch(
      messenger
        .sentTo(customer)
        .map(({ text }) => text)
        .join(),
      /سارا/,
    );
  });

  test('ignores groups', async () => {
    await bot.handleUpdate({
      update_id: 1,
      message: { message_id: 1, chat: { id: -5, type: 'group' }, text: 'قیمت' },
    });
    assert.equal(messenger.calls.length, 0);
  });
});

describe('answers', () => {
  const questions = {
    price: ['سلام قیمت هر متر چنده؟', 'هزينه‌اش چقدر مي‌شه', 'متری چند؟'],
    time: ['چند هفته طول میکشه؟', 'کی تحویل می دید'],
    warranty: ['گارانتی داره؟', 'ضمانت‌نامه میدید'],
    visit: ['بازدید پولیه؟'],
    payment: ['قسطی هم میدید؟'],
    removal: ['کابینت قدیمی رو میبرید؟'],
    contact: ['آدرس کارگاه'],
    'material-membrane': ['ممبران خوبه؟'],
    'material-acrylic': ['های‌گلاس خط میفته؟'],
    'material-lacquer': ['پلی‌اورتان چطوره'],
  };
  for (const [topic, examples] of Object.entries(questions)) {
    test(`understands questions about ${topic}`, () => {
      for (const text of examples) assert.equal(matchTopics(text)[0]?.id, topic, text);
    });
  }

  test('does not guess', () => {
    for (const text of ['لولای کابینتم شکسته', 'فردا هستید؟', 'چکار کنم', 'سلام']) {
      assert.deepEqual(matchTopics(text), [], text);
    }
  });

  test('takes prices from the site', async () => {
    await write(customer, 'قیمت چنده');
    const [answer] = messenger.sentTo(customer);
    assert.match(answer.text, new RegExp(formatNumber(SITE.prices.luxury)));
    assert.equal(answer.parse_mode, undefined);
  });

  test('every answer and button fits the limits of the messenger', () => {
    const lead = { projectType: 'آشپزخانه', estimate: 'x'.repeat(1000) };
    for (const topic of TOPICS) {
      const text = topic.answer(lead);
      assert.ok(text.length > 10 && text.length <= 4096, topic.id);
      assert.doesNotMatch(text, /undefined|null|NaN|\[object/, topic.id);
      assert.ok(Buffer.byteLength(`topic:${topic.id}`) <= 64);
    }
  });

  test('every button of the menu leads somewhere', async () => {
    for (const { callback_data: data } of menuKeyboard(true).inline_keyboard.flat()) {
      messenger.clear();
      await press(customer, data);
      const methods = messenger.calls.map(({ method }) => method);
      assert.equal(methods[0], 'answerCallbackQuery', data);
      assert.ok(methods.includes(data === 'human' ? 'sendMessage' : 'editMessageText'), data);
    }
  });

  test('a button pressed twice sends nothing extra', async () => {
    messenger.failNext('editMessageText', {
      error_code: 400,
      description: 'Bad Request: message is not modified',
    });
    await press(customer, 'topic:price');
    assert.equal(messenger.sentTo(customer).length, 0);
  });

  test('says so when it cannot read a message', async () => {
    await write(customer, undefined, { location: {} });
    assert.match(messenger.sentTo(customer)[0].text, /بنویسید یا تماس/);
  });

  test('never mentions WhatsApp', () => {
    const { customer: texts, menuOnly } = createMessages(content, TOPICS);
    assert.doesNotMatch(JSON.stringify([texts, menuOnly()]), /واتس|whatsapp|wa\.me/i);
  });
});

describe('questions for the owner', () => {
  test('passes on what it does not know, and brings the answer back', async () => {
    const lead = await storeLead();
    await write(customer, `/start ${lead.chatCode}`);
    await write(customer, 'لولای کابینتم شکسته');
    const [question] = messenger.sentTo(OWNER);
    assert.match(question.text, /لولای کابینتم شکسته/);
    assert.match(question.text, /09121234567/);

    messenger.clear();
    // The newest message is the note to the customer, the question came just before it.
    const questionId = messenger.lastMessageId() - 1;
    await write(OWNER, 'فردا می‌آییم', { reply_to_message: { message_id: questionId } });
    assert.match(messenger.sentTo(customer)[0].text, /فردا می‌آییم/);
    assert.equal(messenger.sentTo(OWNER).length, 1);
  });

  test('passes on the next message after the button, even about a known topic', async () => {
    await press(customer, 'human');
    await write(customer, 'قیمت با تخفیف؟');
    assert.match(messenger.sentTo(OWNER)[0].text, /قیمت با تخفیف/);
    await write(customer, 'قیمت چنده');
    assert.equal(messenger.sentTo(OWNER).length, 1);
  });

  test('passes on a question it answered wrongly', async () => {
    await write(customer, 'قیمت لولای تکی؟');
    await press(customer, 'forward');
    assert.match(messenger.sentTo(OWNER)[0].text, /قیمت لولای تکی/);
  });

  test('a stranger cannot answer in the name of the owner', async () => {
    await write(customer, 'لولای کابینتم شکسته');
    const questionId = messenger.lastMessageId() - 1;
    messenger.clear();
    await write(customer + 500, 'پیام جعلی', { reply_to_message: { message_id: questionId } });
    assert.equal(messenger.sentTo(customer).length, 0);
  });

  test('a new bot does not mix up its messages with those of the old one', async () => {
    await write(customer, 'لولای کابینتم شکسته');
    const questionId = messenger.lastMessageId() - 1;
    messenger.clear();
    bot = newBot({ token: '456:another' });
    await write(OWNER, 'قیمت', { reply_to_message: { message_id: questionId } });
    assert.equal(messenger.sentTo(customer).length, 0);
  });

  test('is honest when the owner cannot be reached', async () => {
    messenger.failNext('sendMessage', { error_code: 403, description: 'Forbidden' });
    await write(customer, 'لولای کابینتم شکسته');
    assert.match(messenger.sentTo(customer)[0].text, /تماس بگیرید/);
  });

  test('limits the questions of one person', async () => {
    for (let i = 0; i < 17; i++) await write(customer, 'لولای کابینتم شکسته');
    assert.equal(messenger.sentTo(OWNER).length, 15);
  });

  test('stops answering a flood of messages', async () => {
    for (let i = 0; i < 40; i++) await write(customer, 'قیمت');
    assert.equal(messenger.sentTo(customer).length, 21);
  });
});

describe('photos and files', () => {
  const forwards = () => messenger.calls.filter(({ method }) => method === 'forwardMessage');

  test('go to the owner below the name of the customer, and can be answered', async () => {
    await write(customer, undefined, { photo: [{}], caption: 'این گوشه', message_id: 55 });
    const [question] = messenger.sentTo(OWNER);
    assert.match(question.text, /این گوشه/);
    assert.deepEqual(forwards()[0].payload, {
      chat_id: OWNER,
      from_chat_id: customer,
      message_id: 55,
    });

    const photo = messenger.lastMessageId();
    messenger.clear();
    await write(OWNER, 'قشنگ است', { reply_to_message: { message_id: photo } });
    assert.match(messenger.sentTo(customer)[0].text, /قشنگ است/);
  });

  test('an album is one question', async () => {
    for (let i = 0; i < 4; i++) {
      await write(customer, undefined, { photo: [{}], media_group_id: 'a', message_id: 60 + i });
    }
    assert.equal(messenger.sentTo(OWNER).length, 1);
    assert.equal(messenger.sentTo(customer).length, 1);
    assert.equal(forwards().length, 4);
  });

  test('are not sent when the owner cannot be told whose they are', async () => {
    messenger.failNext('sendMessage', { error_code: 403, description: 'Forbidden' });
    await write(customer, undefined, { photo: [{}] });
    assert.equal(forwards().length, 0);
    assert.match(messenger.sentTo(customer)[0].text, /تماس بگیرید/);
  });
});

describe('new requests', () => {
  test('are announced once, spam never', async () => {
    const lead = await storeLead({ createdAt: new Date() });
    await storeLead({ createdAt: new Date(), status: 'spam' });
    await Promise.all([bot.notifyOwner(), bot.notifyOwner(), bot.notifyOwner()]);
    assert.equal(messenger.sentTo(OWNER).length, 1);
    assert.match(messenger.sentTo(OWNER)[0].text, new RegExp(lead.trackingCode));

    await replyToLast('سلام');
    assert.match(messenger.sentTo(OWNER).at(-1).text, /هنوز ربات را باز نکرده/);
  });

  test('stay unannounced when the messenger refuses', async () => {
    const lead = await storeLead({ createdAt: new Date() });
    messenger.failNext('sendMessage', { error_code: 403, description: 'Forbidden' });
    await bot.notifyOwner();
    assert.equal((await findLead(lead.id)).ownerNotifiedAt, null);
  });

  test('are looked up only when there may be one, so the database can sleep', async (t) => {
    let lookups = 0;
    const db = new Proxy(database.db, {
      get(target, key) {
        if (key === 'select') lookups++;
        return Reflect.get(target, key, target);
      },
    });
    const idle = newBot({ db });
    t.after(() => idle.stop());
    idle.start();
    // One question to the database, with another one inside.
    await until(() => lookups === 2);
    const polls = () => messenger.calls.filter(({ method }) => method === 'getUpdates').length;
    for (let i = 0; i < 2; i++) {
      const before = polls();
      messenger.push({ edited_message: {} });
      await until(() => polls() > before);
    }
    assert.equal(lookups, 2);
  });

  test('the form gets a link to the bot and the owner a message', async () => {
    const bots = await createBots({
      db: database.db,
      getContent: () => content,
      envBot: { token: TOKEN, platform: 'telegram', ownerId: OWNER },
      fetch: messenger.fetch,
    });
    const app = await buildApp({ db: database.db, bots, logLevel: 'silent' });
    bots.start();
    await until(() => bots.links().length);
    const payload = {
      requestId: randomUUID(),
      name: 'رضا',
      phone: '09121234567',
      projectType: 'آشپزخانه',
    };
    const response = await app.inject({ method: 'POST', url: '/api/v1/leads', payload });
    const { chats, trackingCode } = response.json().data;
    assert.equal(chats.length, 1);
    const [chat] = chats;
    assert.equal(chat.label, 'تلگرام');
    assert.match(chat.url, /^https:\/\/t\.me\/balout_test_bot\?start=[\w-]{22}$/);
    await until(() => messenger.sentTo(OWNER).length);

    const code = chat.url.split('=')[1];
    messenger.push({ message: { message_id: 1, chat: chatOf(customer), text: `/start ${code}` } });
    await until(() => messenger.sentTo(customer).length === 2);
    assert.match(messenger.sentTo(customer)[0].text, new RegExp(trackingCode));

    await bots.stop();
    assert.deepEqual(bots.links('x'), []);
    await app.close();
    assert.equal(messenger.sentTo(customer).length, 2);
  });
});

describe('connection', () => {
  test('starts even when the messenger refuses the list of commands', async () => {
    for (const method of ['deleteWebhook', 'setMyCommands']) {
      messenger.failNext(method, { error_code: 400, description: 'Bad Request' });
    }
    bot.start();
    await until(() => bot.getStatus().state === 'online');
    await bot.stop();
  });

  test('says when the token is used on another server or no longer valid', async () => {
    messenger.failNext('getUpdates', { error_code: 409, description: 'Conflict' });
    bot.start();
    await until(() => bot.getStatus().state === 'conflict');
    // The messenger keeps what customers write, so the link stays for a while.
    assert.ok(bot.chatLink());
    await bot.stop();

    const closed = newBot();
    messenger.failNext('getMe', { error_code: 401, description: 'Unauthorized' });
    closed.start();
    await until(() => closed.getStatus().state === 'rejected');
    assert.equal(closed.chatLink(), null);
    await closed.stop();
  });

  test('waits and repeats after too many requests', async () => {
    messenger.failNext('sendMessage', {
      error_code: 429,
      description: 'Too Many Requests',
      parameters: { retry_after: 1 },
    });
    await write(customer, 'ممنون');
    assert.equal(messenger.sentTo(customer).length, 2);
  });

  test('never logs the token', async () => {
    const log = [];
    const keep = (...args) => log.push(JSON.stringify(args));
    for (let i = 0; i < 3; i++) messenger.failNext('getMe');
    bot.start({ info: keep, warn: keep, error: keep });
    await until(() => log.length);
    await bot.stop();
    assert.doesNotMatch(log.join(), /secret-token/);
  });

  test('runs on Bale with the same code', async () => {
    const bale = newBot({ platform: 'bale' });
    bale.start();
    await until(() => bale.chatLink('x'));
    assert.deepEqual(bale.chatLink('abc'), {
      platform: 'bale',
      label: 'بله',
      url: 'https://ble.ir/balout_test_bot?start=abc',
    });
    assert.ok(messenger.calls.every(({ url }) => url.startsWith('https://tapi.bale.ai/bot')));
    await bale.stop();
  });

  test('settings are optional, but checked', () => {
    assert.equal(loadConfig({ BOT_TOKEN: '', BOT_OWNER_ID: '' }).bot, null);
    assert.throws(() => loadConfig({ BOT_TOKEN: 'not a token' }), /BOT_TOKEN/);
    assert.deepEqual(loadConfig({ BOT_TOKEN: '1:a', BOT_OWNER_ID: '5' }).bot, {
      token: '1:a',
      platform: 'telegram',
      ownerId: 5,
    });
  });
});
