import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, beforeEach, describe, test } from 'node:test';
import { buildApp } from '../app.js';
import { loadConfig } from '../config.js';
import { openDatabase } from '../db/client.js';
import { leads } from '../db/schema.js';

const validLead = (changes) => ({
  requestId: randomUUID(),
  name: 'سارا احمدی',
  phone: '09121234567',
  projectType: 'آشپزخانه',
  area: 'ونک',
  preferredTime: 'عصر',
  message: 'کابینت قدیمی باید جمع شود',
  estimate: null,
  trap: '',
  ...changes,
});

describe('POST /api/v1/leads', () => {
  let database;
  let app;
  let visitor = 0;

  // Every call comes from its own address, unless a test is about the rate limit.
  const send = (payload, remoteAddress = `10.0.0.${++visitor}`) =>
    app.inject({ method: 'POST', url: '/api/v1/leads', payload, remoteAddress });
  const stored = () => database.db.select().from(leads);

  before(async () => {
    database = await openDatabase({ inMemory: true });
    app = await buildApp({ db: database.db, logLevel: 'silent' });
  });
  beforeEach(() => database.db.delete(leads));
  after(async () => {
    await app.close();
    await database.close();
  });

  test('stores a request and returns a tracking code', async () => {
    const response = await send(validLead());
    assert.equal(response.statusCode, 201);
    const { data } = response.json();
    assert.match(data.trackingCode, /^BL-[2-9A-HJKMNP-Z]{6}$/);
    assert.deepEqual(Object.keys(data).sort(), ['chats', 'createdAt', 'trackingCode']);

    assert.deepEqual(data.chats, []);

    const [lead] = await stored();
    assert.equal(lead.name, 'سارا احمدی');
    assert.equal(lead.status, 'new');
    assert.equal(lead.trackingCode, data.trackingCode);
  });

  test('accepts Persian digits and the +98 prefix', async () => {
    await send(validLead({ phone: '+۹۸ ۹۱۲ ۱۲۳ ۴۵۶۷' }));
    assert.equal((await stored())[0].phone, '09121234567');
  });

  test('names every invalid field', async () => {
    const response = await send(validLead({ name: '  ', phone: '12345' }));
    assert.equal(response.statusCode, 422);
    const { code, details } = response.json().error;
    assert.equal(code, 'validation_error');
    assert.deepEqual(
      details.map(({ field }) => field),
      ['name', 'phone'],
    );
    assert.equal((await stored()).length, 0);
  });

  test('stores a repeated request only once', async () => {
    const lead = validLead();
    const first = await send(lead);
    const second = await send(lead);
    assert.equal(second.statusCode, 200);
    assert.equal(second.json().data.trackingCode, first.json().data.trackingCode);
    assert.equal((await stored()).length, 1);
  });

  test('stores a request only once when it arrives several times at the same moment', async () => {
    const lead = validLead();
    const responses = await Promise.all([send(lead), send(lead), send(lead)]);
    assert.equal(new Set(responses.map((response) => response.json().data.trackingCode)).size, 1);
    assert.equal((await stored()).length, 1);
  });

  test('keeps a filled trap field apart as spam', async () => {
    const response = await send(validLead({ trap: 'https://spam.test' }));
    assert.equal(response.statusCode, 201);
    assert.equal((await stored())[0].status, 'spam');
  });

  test('accepts three requests a day from one phone number', async () => {
    for (let i = 0; i < 3; i++) assert.equal((await send(validLead())).statusCode, 201);
    const response = await send(validLead());
    assert.equal(response.statusCode, 429);
    assert.equal(response.json().error.code, 'too_many_leads');
  });

  test('false requests marked as spam do not lock out the owner of the number', async () => {
    for (let i = 0; i < 3; i++) await send(validLead());
    await database.db.update(leads).set({ status: 'spam' });
    assert.equal((await send(validLead())).statusCode, 201);
  });

  test('limits the open addresses that ask the database', async () => {
    const codes = async (url, total) => {
      const answers = [];
      for (let i = 0; i < total; i++) {
        answers.push((await app.inject({ url, remoteAddress: '10.8.8.8' })).statusCode);
      }
      return answers;
    };
    const health = await codes('/api/health', 31);
    assert.deepEqual([health[29], health[30]], [200, 429]);
    const image = `/api/v1/images/${randomUUID()}/small`;
    assert.deepEqual((await codes(image, 601)).slice(-2), [404, 429]);
  });

  test('limits the number of requests from one address', async () => {
    const codes = [];
    for (let i = 0; i < 21; i++) codes.push((await send({}, '10.9.9.9')).statusCode);
    assert.deepEqual([...new Set(codes)], [422, 429]);
    assert.equal(codes.indexOf(429), 20);
  });

  test('behind a proxy, every visitor has a limit of their own', async () => {
    const proxied = await buildApp({ db: database.db, trustProxy: 'loopback', logLevel: 'silent' });
    const from = (ip) =>
      proxied.inject({
        method: 'POST',
        url: '/api/v1/leads',
        payload: {},
        headers: { 'x-forwarded-for': ip },
      });
    for (let i = 0; i < 20; i++) await from('5.5.5.5');
    assert.equal((await from('5.5.5.5')).statusCode, 429);
    assert.equal((await from('6.6.6.6')).statusCode, 422);
    await proxied.close();
    assert.throws(() => loadConfig({ TRUST_PROXY: '1' }), /TRUST_PROXY/);
    assert.equal(loadConfig({ TRUST_PROXY: '0' }).trustProxy, '');
  });

  test('treats SQL and HTML as plain text', async () => {
    const name = `'); drop table leads; --<script>`;
    assert.equal((await send(validLead({ name }))).statusCode, 201);
    assert.equal((await stored())[0].name, name);
  });

  test('removes control characters that PostgreSQL cannot store', async () => {
    const response = await send(validLead({ message: 'خط اول\nخط\u0000 دوم' }));
    assert.equal(response.statusCode, 201);
    assert.equal((await stored())[0].message, 'خط اول\nخط  دوم');
  });

  test('ignores fields the visitor may not set', async () => {
    await send(validLead({ status: 'contract', trackingCode: 'BL-HACKED' }));
    const [lead] = await stored();
    assert.equal(lead.status, 'new');
    assert.notEqual(lead.trackingCode, 'BL-HACKED');
  });

  test('refuses anything but small JSON bodies', async () => {
    const post = (contentType, payload) =>
      app.inject({
        method: 'POST',
        url: '/api/v1/leads',
        headers: { 'content-type': contentType },
        payload,
        remoteAddress: `10.0.1.${++visitor}`,
      });
    assert.equal((await post('text/plain', JSON.stringify(validLead()))).statusCode, 415);
    assert.equal((await post('application/json', '{broken')).statusCode, 400);
    const large = JSON.stringify(validLead({ message: 'x'.repeat(20000) }));
    assert.equal((await post('application/json', large)).statusCode, 413);
  });

  test('hides internal errors', async () => {
    const brokenDb = {
      select: () => {
        throw new Error('secret table name');
      },
    };
    const broken = await buildApp({ db: brokenDb, content: {}, logLevel: 'silent' });
    const response = await broken.inject({
      method: 'POST',
      url: '/api/v1/leads',
      payload: validLead(),
    });
    await broken.close();
    assert.equal(response.statusCode, 500);
    assert.doesNotMatch(response.body, /secret/);
  });
});
