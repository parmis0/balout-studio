import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, beforeEach, describe, test } from 'node:test';
import { hashPassword, verifyPassword } from '../admin/password.js';
import { createAdminRepository } from '../admin/repository.js';
import { buildApp } from '../app.js';
import { loadConfig } from '../config.js';
import { openDatabase } from '../db/client.js';
import { admins, adminSessions, leads } from '../db/schema.js';

const ACCOUNT = { username: 'sara', password: 'a long test password' };

let database;
let app;
let cookie;
let visitor = 0;

const call = (method, path, { payload, headers } = {}) =>
  app.inject({
    method,
    url: `/api/v1/admin${path}`,
    payload,
    headers: { ...(cookie && { cookie }), ...(headers ?? { 'sec-fetch-site': 'same-origin' }) },
    remoteAddress: `10.1.0.${++visitor % 250}`,
  });

async function signIn(account = ACCOUNT) {
  const response = await call('POST', '/session', { payload: account });
  const [value] = [response.headers['set-cookie'] ?? ''].flat();
  return { response, header: value, cookie: value.split(';')[0] };
}

async function storeLead(changes) {
  const [lead] = await database.db
    .insert(leads)
    .values({
      requestId: randomUUID(),
      trackingCode: `BL-${randomUUID().slice(0, 6).toUpperCase()}`,
      name: 'سارا احمدی',
      phone: '09121234567',
      projectType: 'آشپزخانه',
      ...changes,
    })
    .returning();
  return lead;
}
const names = async (query) =>
  (await call('GET', `/leads?${new URLSearchParams(query)}`)).json().data.map(({ name }) => name);

before(async () => {
  database = await openDatabase({ inMemory: true });
  app = await buildApp({ db: database.db, logLevel: 'silent' });
  const hash = await hashPassword(ACCOUNT.password);
  await createAdminRepository(database.db).saveAdmin(ACCOUNT.username, hash);
});
beforeEach(async () => {
  await database.db.delete(leads);
  cookie = null;
  cookie = (await signIn()).cookie;
});
after(async () => {
  await app.close();
  await database.close();
});

describe('signing in', () => {
  test('gives a cookie that scripts and other sites cannot use', async () => {
    const { response, header } = await signIn();
    assert.equal(response.statusCode, 200);
    assert.match(header, /HttpOnly/);
    assert.match(header, /Path=\/api\/v1\/admin/);
    assert.match(header, /SameSite=(Strict|Lax)/);
    assert.equal(response.headers['cache-control'], 'no-store');
  });

  test('the cookie is only sent over HTTPS when the site uses it', async () => {
    const online = await buildApp({ db: database.db, trustProxy: 'loopback', logLevel: 'silent' });
    const response = await online.inject({
      method: 'POST',
      url: '/api/v1/admin/session',
      payload: ACCOUNT,
      headers: { 'sec-fetch-site': 'same-origin', 'x-forwarded-proto': 'https' },
    });
    await online.close();
    assert.match(
      String(response.headers['set-cookie']),
      /Secure.*SameSite=Strict|SameSite=Strict.*Secure/,
    );
  });

  test('in production the cookie needs HTTPS, even when the proxy is not set up', async (t) => {
    const before = process.env.NODE_ENV;
    t.after(() => {
      if (before === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = before;
    });
    process.env.NODE_ENV = 'production';
    assert.match((await signIn()).header, /Secure/);
  });

  test('what is searched for never reaches the log', async (t) => {
    const written = t.mock.method(process.stdout, 'write', () => true);
    const logging = await buildApp({ db: database.db });
    let output;
    try {
      await logging.inject({ url: '/api/v1/admin/leads?q=09121234567' });
      await logging.close();
    } finally {
      output = written.mock.calls.map(({ arguments: [text] }) => String(text)).join('');
      written.mock.restore();
    }
    assert.doesNotMatch(output, /09121234567/);
  });

  test('a wrong name and a wrong password get the same answer', async () => {
    const wrongName = (await signIn({ ...ACCOUNT, username: 'nobody' })).response;
    const wrongPassword = (await signIn({ ...ACCOUNT, password: 'wrong' })).response;
    assert.equal(wrongName.statusCode, 401);
    assert.equal(wrongName.body, wrongPassword.body);
    assert.equal(wrongName.headers['set-cookie'], undefined);
  });

  test('is limited to ten attempts', async () => {
    const attempt = () =>
      app.inject({
        method: 'POST',
        url: '/api/v1/admin/session',
        payload: {},
        headers: { 'sec-fetch-site': 'same-origin' },
        remoteAddress: '10.2.2.2',
      });
    const codes = [];
    for (let i = 0; i < 11; i++) codes.push((await attempt()).statusCode);
    assert.equal(codes.indexOf(429), 10);
  });

  test('passwords are stored as salted hashes, session tokens as hashes', async () => {
    const [first, second] = await Promise.all([hashPassword('same'), hashPassword('same')]);
    assert.notEqual(first, second);
    assert.equal(await verifyPassword('same', first), true);
    assert.equal(await verifyPassword('other', first), false);
    const stored = JSON.stringify(await database.db.select().from(adminSessions));
    assert.ok(!stored.includes(cookie.split('=')[1]));
  });
});

describe('access', () => {
  test('nothing works without a session', async () => {
    const { id } = await storeLead();
    cookie = null;
    const answers = [
      await call('GET', '/session'),
      await call('GET', '/leads'),
      await call('GET', `/leads/${id}`),
      await call('PATCH', `/leads/${id}`, { payload: { status: 'lost' } }),
      await call('POST', `/leads/${id}/notes`, { payload: { text: 'x' } }),
      await call('DELETE', `/leads/${id}/notes/${id}`),
    ];
    for (const answer of answers) {
      assert.equal(answer.statusCode, 401);
      assert.doesNotMatch(answer.body, /سارا/);
    }
    cookie = 'balout_admin=made-up';
    assert.equal((await call('GET', '/leads')).statusCode, 401);
  });

  test('ends with signing out, with time and with a new password', async () => {
    const old = cookie;
    await call('DELETE', '/session');
    assert.equal((await call('GET', '/leads', { headers: { cookie: old } })).statusCode, 401);

    ({ cookie } = await signIn());
    await database.db.update(adminSessions).set({ expiresAt: new Date(Date.now() - 1000) });
    assert.equal((await call('GET', '/leads')).statusCode, 401);

    ({ cookie } = await signIn());
    const hash = await hashPassword(ACCOUNT.password);
    await createAdminRepository(database.db).saveAdmin(ACCOUNT.username, hash);
    assert.equal((await call('GET', '/leads')).statusCode, 401);
  });

  test('refuses changes that come from another site', async () => {
    const { id } = await storeLead();
    const change = (headers) =>
      call('PATCH', `/leads/${id}`, { payload: { status: 'lost' }, headers });
    assert.equal((await change({ 'sec-fetch-site': 'cross-site' })).statusCode, 403);
    assert.equal((await change({ 'sec-fetch-site': 'same-site' })).statusCode, 403);
    assert.equal((await change({ origin: 'https://evil.test' })).statusCode, 403);
    assert.equal((await change({})).statusCode, 403);
    const own = { host: '192.168.1.5:5173', origin: 'http://192.168.1.5:5173' };
    assert.equal((await change(own)).statusCode, 200);
  });
});

describe('accounts', () => {
  const NEW_PASSWORD = 'sabz derakht panjere 7';
  const change = (currentPassword, newPassword) =>
    call('PUT', '/password', { payload: { currentPassword, newPassword } });
  const remove = (id, currentPassword = ACCOUNT.password) =>
    call('POST', `/accounts/${id}/removal`, { payload: { currentPassword } });
  const list = async () => (await call('GET', '/accounts')).json();
  const add = async (username, options) => {
    const hash = await hashPassword(ACCOUNT.password);
    await createAdminRepository(database.db).saveAdmin(username, hash, options);
  };

  beforeEach(async () => {
    await database.db.delete(admins);
    await add(ACCOUNT.username);
    ({ cookie } = await signIn());
  });

  test('a new password ends the other sessions and replaces this one', async () => {
    const other = (await signIn()).cookie;
    const before = cookie;
    const response = await change(ACCOUNT.password, NEW_PASSWORD);
    assert.equal(response.statusCode, 200, response.body);
    for (const old of [other, before]) {
      cookie = old;
      assert.equal((await call('GET', '/leads')).statusCode, 401);
    }
    cookie = String(response.headers['set-cookie']).split(';')[0];
    assert.equal((await call('GET', '/leads')).statusCode, 200);
    assert.equal((await signIn()).response.statusCode, 401);
    const again = await signIn({ ...ACCOUNT, password: NEW_PASSWORD });
    assert.equal(again.response.statusCode, 200);
  });

  test('a new password needs the old one and has to be good', async () => {
    const weak = ['short', 'aaaaaaaaaaaaaaaa', 'sara12341234', 'Password1234', ACCOUNT.password];
    assert.equal((await change('wrong', NEW_PASSWORD)).statusCode, 422);
    for (const password of weak) {
      const response = await change(ACCOUNT.password, password);
      assert.equal(response.statusCode, 422, password);
      assert.equal(response.json().error.details[0].field, 'newPassword');
    }
    assert.equal((await call('GET', '/leads')).statusCode, 200);
  });

  test('a temporary password opens nothing until it is replaced', async () => {
    await add('karfarma', { mustChangePassword: true });
    const { response, cookie: own } = await signIn({ ...ACCOUNT, username: 'karfarma' });
    assert.equal(response.json().data.mustChangePassword, true);
    cookie = own;
    for (const path of ['/leads', '/content', '/accounts']) {
      assert.equal((await call('GET', path)).json().error.code, 'password_change_required');
    }
    assert.equal((await call('POST', '/images', { payload: {} })).statusCode, 403);
    assert.equal((await call('GET', '/session')).statusCode, 200);
    const changed = await change(ACCOUNT.password, NEW_PASSWORD);
    cookie = String(changed.headers['set-cookie']).split(';')[0];
    assert.equal((await call('GET', '/leads')).statusCode, 200);
  });

  test('can be removed with the own password, but never the last one', async () => {
    await add('ali');
    const ali = await signIn({ ...ACCOUNT, username: 'ali' });
    const { data } = await list();
    assert.doesNotMatch(JSON.stringify(data), /hash/i);
    assert.deepEqual(
      data.map(({ username, isYou }) => [username, isYou]),
      [
        ['sara', true],
        ['ali', false],
      ],
    );
    const [me, other] = data;
    assert.equal((await remove(other.id, 'wrong')).statusCode, 422);
    assert.equal((await remove(randomUUID())).statusCode, 404);
    assert.equal((await remove(other.id)).statusCode, 200);
    assert.equal((await remove(me.id)).statusCode, 409);
    cookie = ali.cookie;
    assert.equal((await call('GET', '/leads')).statusCode, 401);
  });

  test('other devices can be signed out', async () => {
    const other = (await signIn()).cookie;
    assert.equal((await list()).meta.otherSessions, 1);
    await call('DELETE', '/sessions/others');
    assert.equal((await list()).meta.otherSessions, 0);
    cookie = other;
    assert.equal((await call('GET', '/leads')).statusCode, 401);
  });

  test('a session ends when it is not used for two days', async () => {
    const used = (days) =>
      database.db
        .update(adminSessions)
        .set({ lastUsedAt: new Date(Date.now() - days * 24 * 60 * 60 * 1000) });
    await used(1.9);
    assert.equal((await call('GET', '/leads')).statusCode, 200);
    const [{ lastUsedAt }] = await database.db.select().from(adminSessions);
    assert.ok(Date.now() - lastUsedAt < 60_000);
    await used(2.1);
    assert.equal((await call('GET', '/leads')).statusCode, 401);
  });

  test('guessing from many addresses is stopped, for unknown names too', async () => {
    for (const username of ['guessed', 'nobody-here']) {
      if (username === 'guessed') await add(username);
      const wrong = { username, password: 'wrong' };
      const answers = await Promise.all(Array.from({ length: 201 }, () => signIn(wrong)));
      const codes = answers.map(({ response }) => response.statusCode);
      assert.equal(codes.filter((code) => code === 401).length, 200);
      assert.equal((await signIn({ ...ACCOUNT, username })).response.statusCode, 429);
    }
    const open = cookie;
    for (let i = 0; i < 10; i++) await change('wrong', NEW_PASSWORD);
    assert.equal((await change(ACCOUNT.password, NEW_PASSWORD)).statusCode, 429);
    assert.equal(cookie, open);
  });
});

describe('requests', () => {
  test('are counted per day in Iran, with empty days and without spam', async () => {
    const DAY = 24 * 60 * 60 * 1000;
    await storeLead();
    await storeLead();
    await storeLead({ status: 'spam' });
    await storeLead({ createdAt: new Date(Date.now() - 3 * DAY) });
    await storeLead({ createdAt: new Date(Date.now() - 20 * DAY) });
    const { data } = (await call('GET', '/leads/days')).json();
    assert.deepEqual(
      data.map(({ total }) => total),
      [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 2],
    );
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tehran' }).format();
    assert.equal(data.at(-1).day, today);
    cookie = null;
    assert.equal((await call('GET', '/leads/days')).statusCode, 401);
  });

  test('are listed newest first, with counts and without spam', async () => {
    await storeLead({ name: 'قدیمی', createdAt: new Date(Date.now() - 1000) });
    await storeLead({ name: 'تازه' });
    await storeLead({ name: 'هرز', status: 'spam' });
    const { data, meta } = (await call('GET', '/leads')).json();
    assert.deepEqual(
      data.map(({ name }) => name),
      ['تازه', 'قدیمی'],
    );
    assert.deepEqual(meta, { total: 2, page: 1, pageCount: 1, counts: { new: 2, spam: 1 } });
    assert.deepEqual(await names({ status: 'spam' }), ['هرز']);
    assert.doesNotMatch(JSON.stringify(data), /requestId|chatCode/);
  });

  test('are split into pages', async () => {
    for (let i = 0; i < 23; i++) await storeLead({ name: `مشتری ${i}` });
    assert.equal((await names({})).length, 20);
    assert.equal((await names({ page: 2 })).length, 3);
  });

  test('are found by name, phone, place and code', async () => {
    const lead = await storeLead({ name: 'كيان علي', phone: '09351112233', area: 'ونک' });
    await storeLead({ name: 'دیگری' });
    const searches = [
      'کیان',
      'علی',
      '۰۹۳۵۱۱۱',
      '+98 935 111',
      'ونک',
      lead.trackingCode.toLowerCase(),
    ];
    for (const q of searches) assert.deepEqual(await names({ q }), ['كيان علي'], q);
    for (const q of ['%', '_', '\\', "'; drop table leads"])
      assert.deepEqual(await names({ q }), [], q);
  });

  test('keep a history of status changes and notes', async () => {
    const { id } = await storeLead();
    await call('PATCH', `/leads/${id}`, { payload: { status: 'contacted' } });
    await call('PATCH', `/leads/${id}`, { payload: { status: 'contacted' } });
    const added = await call('POST', `/leads/${id}/notes`, { payload: { text: ' فردا ساعت ۵ ' } });
    assert.equal(added.statusCode, 201);

    const { status, events } = added.json().data;
    assert.equal(status, 'contacted');
    assert.deepEqual(
      events.map(({ kind, text, author }) => [kind, text, author]),
      [
        ['status', 'contacted', 'sara'],
        ['note', 'فردا ساعت ۵', 'sara'],
      ],
    );

    const [change, note] = events;
    assert.equal((await call('DELETE', `/leads/${id}/notes/${change.id}`)).statusCode, 404);
    const left = (await call('DELETE', `/leads/${id}/notes/${note.id}`)).json().data.events;
    assert.deepEqual(left, [change]);
  });

  test('wrong input is refused', async () => {
    const { id } = await storeLead();
    const change = (payload) => call('PATCH', `/leads/${id}`, { payload });
    assert.equal((await change({ status: 'won' })).statusCode, 422);
    assert.equal(
      (await call('POST', `/leads/${id}/notes`, { payload: { text: ' ' } })).statusCode,
      422,
    );
    assert.equal((await call('GET', '/leads/not-an-id')).statusCode, 422);
    assert.equal((await call('GET', `/leads/${randomUUID()}`)).statusCode, 404);
    assert.equal((await call('GET', '/leads?page=0')).statusCode, 422);
    const missing = `/leads/${randomUUID()}/notes`;
    assert.equal((await call('POST', missing, { payload: { text: 'x' } })).statusCode, 404);
  });
});

describe('a forgotten name or password', () => {
  const KEY = 'k'.repeat(40);
  const NEW_PASSWORD = 'seven quiet lamps';
  let server;
  const recover = (method, payload, headers = { 'sec-fetch-site': 'same-origin' }) =>
    server.inject({
      method,
      url: '/api/v1/admin/recovery',
      payload,
      headers,
      remoteAddress: `10.2.0.${++visitor % 250}`,
    });
  const errorOf = async (response) => (await response).json().error;
  const open = async (recoveryKey) => {
    await server?.close();
    server = await buildApp({ db: database.db, recoveryKey, logLevel: 'silent' });
  };
  after(() => server.close());

  test('without a key on the server nothing opens', async () => {
    await open(null);
    assert.equal((await errorOf(recover('POST', { key: KEY }))).code, 'recovery_off');
    const attempt = { key: KEY, username: 'sara', newPassword: NEW_PASSWORD };
    assert.equal((await errorOf(recover('PUT', attempt))).code, 'recovery_off');
    const keyOf = (value) => loadConfig({ ADMIN_RECOVERY_KEY: value }).recoveryKey;
    assert.deepEqual([keyOf(''), keyOf('short'), keyOf(` ${KEY} `)], [null, null, KEY]);
  });

  test('a wrong key shows no names, and other sites cannot use a right one', async () => {
    await open(KEY);
    const refused = await recover('POST', { key: 'x'.repeat(40) });
    assert.equal(refused.statusCode, 422);
    assert.doesNotMatch(refused.body, /sara/);
    const foreign = await recover('POST', { key: KEY }, { 'sec-fetch-site': 'cross-site' });
    assert.equal(foreign.statusCode, 403);
  });

  test('the key shows the names, sets a password once and ends old sessions', async () => {
    await open(KEY);
    assert.ok((await recover('POST', { key: KEY })).json().data.usernames.includes('sara'));
    const attempt = { key: KEY, username: 'sara', newPassword: NEW_PASSWORD };
    const fieldOf = async (changes) =>
      (await errorOf(recover('PUT', { ...attempt, ...changes }))).details[0].field;
    // Mistakes do not use the key up.
    assert.equal(await fieldOf({ username: 'nobody' }), 'username');
    assert.equal(await fieldOf({ newPassword: 'short' }), 'newPassword');

    const both = await Promise.all([recover('PUT', attempt), recover('PUT', attempt)]);
    assert.deepEqual(both.map(({ statusCode }) => statusCode).sort(), [200, 422]);
    const done = both.find(({ statusCode }) => statusCode === 200);
    assert.match(done.headers['set-cookie'], /HttpOnly/);
    assert.equal((await call('GET', '/session')).statusCode, 401);
    assert.equal((await signIn()).response.statusCode, 401);
    assert.equal(
      (await signIn({ username: 'sara', password: NEW_PASSWORD })).response.statusCode,
      200,
    );
    assert.equal((await errorOf(recover('POST', { key: KEY }))).details[0].field, 'key');

    const hash = await hashPassword(ACCOUNT.password);
    await createAdminRepository(database.db).saveAdmin(ACCOUNT.username, hash);
  });
});
