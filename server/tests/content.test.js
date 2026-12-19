import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, before, beforeEach, describe, test } from 'node:test';
import sharp from 'sharp';
import { buildContent } from '../../shared/content/build.js';
import { DEFAULT_CONTENT } from '../../shared/content/defaults.js';
import { hashPassword } from '../admin/password.js';
import { createAdminRepository } from '../admin/repository.js';
import { buildApp } from '../app.js';
import { createTopics } from '../bot/topics.js';
import { createContentService } from '../content/service.js';
import { SECTIONS } from '../content/validation.js';
import { openDatabase } from '../db/client.js';
import { contentSections, images } from '../db/schema.js';

const ACCOUNT = { username: 'sara', password: 'a long test password' };

let database;
let content;
let app;
let cookie;

const call = (method, path, { payload, headers } = {}) =>
  app.inject({
    method,
    url: `/api/v1/admin${path}`,
    payload,
    headers: { 'sec-fetch-site': 'same-origin', ...(cookie && { cookie }), ...headers },
  });
const save = (section, value) => call('PUT', `/content/${section}`, { payload: value });
const copy = (section) => structuredClone(DEFAULT_CONTENT[section]);
const fieldsOf = (response) => response.json().error.details.map(({ field }) => field);

const makePhoto = (width, height, format = 'jpeg') =>
  sharp({ create: { width, height, channels: 3, background: '#a87' } })
    .withExif({ IFD0: { Copyright: 'secret-place' } })
    .toFormat(format)
    .toBuffer();
const upload = (payload, type = 'image/jpeg') =>
  call('POST', '/images', { payload, headers: { 'content-type': type } });

before(async () => {
  database = await openDatabase({ inMemory: true });
  content = await createContentService(database.db);
  app = await buildApp({ db: database.db, content, logLevel: 'silent' });
  const hash = await hashPassword(ACCOUNT.password);
  await createAdminRepository(database.db).saveAdmin(ACCOUNT.username, hash);
  const response = await call('POST', '/session', { payload: ACCOUNT });
  cookie = String(response.headers['set-cookie']).split(';')[0];
});
beforeEach(async () => {
  await database.db.delete(images);
  for (const section of SECTIONS) await content.reset(section);
});
after(async () => {
  await app.close();
  await database.close();
});

describe('content', () => {
  test('every default passes the rules of the editor', async () => {
    assert.deepEqual([...SECTIONS].sort(), Object.keys(DEFAULT_CONTENT).sort());
    for (const section of SECTIONS) {
      const response = await save(section, DEFAULT_CONTENT[section]);
      assert.equal(response.statusCode, 200, `${section}: ${response.body}`);
      assert.deepEqual(response.json().data.sections[section], DEFAULT_CONTENT[section]);
    }
  });

  test('fills the words in braces', () => {
    const prices = { ...copy('prices'), warranty: 10, buildWeeks: 8, economy: 20 };
    const built = buildContent({ prices });
    assert.equal(built.TIERS[1].specs[2][1], '۱۰ سال');
    assert.equal(built.STEPS[4].duration, '۷ تا ۱۰ هفته');
    assert.equal(built.TIERS[2].specs[2][1], '۱۲ سال');
    assert.equal(built.SPACES[0].startPrice, 20);
    assert.doesNotMatch(JSON.stringify(built), /\{[^"{}]+\}/);
  });

  test('turns typed phone numbers into links', () => {
    const site = (changes) => buildContent({ business: { ...copy('business'), ...changes } }).SITE;
    assert.equal(site({ phone: '021-88 11 22 33' }).phone, '+982188112233');
    assert.equal(site({ phone: '021-88112233' }).phoneText, '۰۲۱-۸۸۱۱۲۲۳۳');
    assert.equal(site({ phone: '۰۲۱۸۸۱۱۲۲۳۳' }).phone, '+982188112233');
    assert.equal(site({ whatsapp: '09121112233' }).whatsapp, '989121112233');
  });
});

describe('editing', () => {
  test('changes the site and the bot at once, and can be taken back', async () => {
    const answerOf = (id) => createTopics(content.getContent()).findTopic(id)?.answer();
    const faq = copy('faq').filter(({ id }) => id !== 'mess');
    faq.find(({ id }) => id === 'payment').answer = 'فقط نقد.';
    const saved = (await save('faq', faq)).json().data;
    assert.equal(saved.changes.faq.updatedBy, 'sara');
    assert.equal(answerOf('payment'), 'فقط نقد.');
    assert.equal(answerOf('mess'), undefined);
    assert.deepEqual((await app.inject('/api/v1/content')).json(), { data: { faq } });

    // After a restart too.
    const restarted = await createContentService(database.db);
    assert.deepEqual(restarted.getSaved(), { faq });

    const reset = (await call('DELETE', '/content/faq')).json().data;
    assert.deepEqual(reset.sections.faq, DEFAULT_CONTENT.faq);
    assert.equal(reset.changes.faq, undefined);
    assert.match(answerOf('payment'), /مرحله‌ای/);
  });

  test('names the fields that are wrong and stores nothing', async () => {
    const business = { ...copy('business'), brand: ' ', whatsapp: '021' };
    business.mapUrl = 'javascript:alert(1)';
    assert.deepEqual(fieldsOf(await save('business', business)).sort(), [
      'brand',
      'mapUrl',
      'whatsapp',
    ]);
    const hours = { ...copy('business'), openFrom: 20 };
    assert.deepEqual(fieldsOf(await save('business', hours)), ['openTo']);

    const steps = copy('steps');
    steps[1].text = 'تا {ضمانتت} سال';
    assert.deepEqual(fieldsOf(await save('steps', steps)), ['1.text']);
    assert.deepEqual(fieldsOf(await save('prices', { ...copy('prices'), luxury: null })), [
      'luxury',
    ]);

    const spaces = copy('spaces');
    spaces[2].startPrice = null;
    spaces[3].name = spaces[1].name;
    assert.deepEqual(fieldsOf(await save('spaces', spaces)), ['2.startPrice', '3.name']);
    assert.equal((await save('steps', copy('steps').slice(1))).statusCode, 422);
    assert.equal((await save('faq', [])).statusCode, 422);
    assert.deepEqual(await database.db.select().from(contentSections), []);
  });

  test('needs a session and a section that exists', async () => {
    assert.equal((await save('__proto__', {})).statusCode, 404);
    assert.equal((await save('other', {})).statusCode, 404);
    const own = cookie;
    cookie = null;
    const photo = await makePhoto(10, 10);
    const answers = [
      await call('GET', '/content'),
      await save('prices', copy('prices')),
      await call('DELETE', '/content/prices'),
      await upload(photo),
    ];
    cookie = own;
    for (const { statusCode } of answers) assert.equal(statusCode, 401);
    const foreign = { 'sec-fetch-site': 'cross-site' };
    const response = await call('PUT', '/content/prices', { payload: {}, headers: foreign });
    assert.equal(response.statusCode, 403);
  });

  test('stored content that no longer fits falls back to the default', async () => {
    await database.db
      .insert(contentSections)
      .values({ section: 'steps', value: [{ title: 'old' }], updatedBy: 'sara' });
    const restarted = await createContentService(database.db);
    assert.deepEqual(restarted.getContent().STEPS[0], DEFAULT_CONTENT.steps[0]);
  });
});

describe('photos', () => {
  const withPhoto = (image) => {
    const gallery = copy('gallery');
    gallery.photos[0] = { image, caption: 'تازه' };
    return gallery;
  };

  test('are made smaller, lose hidden data and can be shown', async () => {
    const response = await upload(await makePhoto(3000, 1500));
    assert.equal(response.statusCode, 201, response.body);
    const { id } = response.json().data;
    for (const [size, width] of [
      ['large', 1600],
      ['small', 800],
    ]) {
      const picture = await app.inject(`/api/v1/images/${id}/${size}`);
      assert.equal(picture.headers['content-type'], 'image/webp');
      assert.match(picture.headers['cache-control'], /immutable/);
      const data = await sharp(picture.rawPayload).metadata();
      assert.deepEqual([data.format, data.width, data.exif], ['webp', width, undefined]);
    }
    assert.equal((await save('gallery', withPhoto(id))).statusCode, 200);
    assert.equal(content.getContent().GALLERY.photos[0].image, id);
  });

  test('anything else is refused', async () => {
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>');
    assert.equal((await upload(svg, 'image/png')).statusCode, 422);
    assert.equal((await upload(svg, 'image/svg+xml')).statusCode, 415);
    assert.equal((await upload(Buffer.from('hello'))).statusCode, 422);
    assert.equal((await call('POST', '/images', { payload: { a: 1 } })).statusCode, 415);
    assert.equal((await upload(Buffer.alloc(11 * 1024 * 1024))).statusCode, 413);
    assert.deepEqual(fieldsOf(await save('gallery', withPhoto(randomUUID()))), ['photos.0.image']);
    assert.equal((await save('gallery', withPhoto('../../.env'))).statusCode, 422);
    assert.equal((await app.inject(`/api/v1/images/${randomUUID()}/large`)).statusCode, 404);
    assert.equal((await app.inject('/api/v1/images/x/large')).statusCode, 404);
  });

  test('old ones that are not used any more are cleaned up', async () => {
    const ids = [];
    for (let i = 0; i < 3; i++) {
      ids.push((await upload(await makePhoto(20, 20))).json().data.id);
    }
    const [used, unused, fresh] = ids;
    await database.db.update(images).set({ createdAt: new Date(Date.now() - 2 * 864e5) });
    const added = (await upload(await makePhoto(20, 20))).json().data.id;
    await save('gallery', withPhoto(used));
    const left = (await database.db.select({ id: images.id }).from(images)).map(({ id }) => id);
    assert.deepEqual(left.sort(), [used, added].sort());
    assert.ok(!left.includes(unused) && !left.includes(fresh));
  });
});
