import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { after, before, describe, test } from 'node:test';
import Fastify from 'fastify';
import { buildContent } from '../../shared/content/build.js';
import { DEFAULT_CONTENT } from '../../shared/content/defaults.js';
import { insertSavedContent } from '../../shared/content/insert.js';
import { renderPage } from '../../shared/page/render.js';
import { MATERIALS } from '../../src/data/materials.js';
import { loadConfig } from '../config.js';
import { servePage } from '../content/page.js';
import { registerSearchFiles } from '../content/search.js';

const SITE_URL = 'https://example.com';
const UPLOADED = '0b8f6c0e-4f0e-4a57-9b57-0d5b3c1f2a10';
const realBusiness = {
  ...DEFAULT_CONTENT.business,
  brand: 'کابینت سرو',
  city: 'کرج',
  address: 'کرج، بلوار طالقانی، پلاک ۱۲',
  phone: '026-32112233',
};

let template;
before(async () => {
  template = await readFile(new URL('../../index.html', import.meta.url), 'utf8');
});

const readGraph = (html) =>
  JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/)[1])['@graph'];
const read = (html, pattern) => html.match(pattern)?.[1];

describe('the page without scripts', () => {
  test('holds every text of the panel', () => {
    const html = renderPage(template, { business: realBusiness });
    const { FAQ, STEPS, PROMISES, SPACES, GALLERY, TIERS } = buildContent({
      business: realBusiness,
    });
    const texts = [
      ...FAQ.flatMap(({ question, answer }) => [question, answer]),
      ...STEPS.flatMap(({ title, text }) => [title, text]),
      ...PROMISES.map(({ text }) => text),
      ...SPACES.map(({ name }) => name),
      ...GALLERY.photos.map(({ caption }) => caption),
      ...TIERS.flatMap(({ audience, specs }) => [audience, ...specs.map(([, value]) => value)]),
      ...MATERIALS.flatMap(({ name, bestFor }) => [name, bestFor]),
      'data-site="standardPrice">۳۸<',
    ];
    for (const text of texts) assert.ok(html.includes(text), text);
    assert.ok(html.includes('href="tel:+982632112233"'));
    assert.ok(html.includes('<b data-count="5" data-site-count="warranty">۵</b'));
    const body = html.slice(html.indexOf('<body>'));
    for (const old of ['تهران', 'بلوط</b>', '۰۲۱-']) assert.ok(!body.includes(old), old);
  });

  test('index.html starts with the same texts as the defaults', () => {
    const { SEO } = buildContent();
    assert.ok(template.includes(`<title>${SEO.title}</title>`));
    assert.ok(template.includes(SEO.description));
  });

  test('texts cannot break out of their place', () => {
    const evil = `"><script>alert(1)</script> $& $1`;
    const html = renderPage(
      template,
      {
        business: { ...realBusiness, brand: evil, address: evil },
        seo: { title: evil, description: evil },
        hero: { title: evil, text: evil },
        faq: [{ id: 'x', question: evil, answer: evil }],
      },
      SITE_URL,
    );
    assert.ok(!html.includes('<script>alert'));
    assert.equal(readGraph(html)[1].name, evil);
  });

  test('a page that lost a place is an error', () => {
    assert.throws(() => renderPage(template.replace('id="faqList"', ''), {}), /faqList/);
  });
});

describe('search engines', () => {
  test('get a title, a description, one address and a preview picture', () => {
    const html = renderPage(template, { business: realBusiness }, SITE_URL);
    assert.equal(read(html, /<title>(.*?)</), 'کابینت آشپزخانه سفارشی در کرج | کابینت سرو');
    assert.match(
      read(html, /name="description"\s+content="([^"]*)/),
      /کابینت آشپزخانه در کرج، با طرح/,
    );
    assert.equal(read(html, /rel="canonical" href="([^"]*)/), `${SITE_URL}/`);
    assert.equal(read(html, /og:image" content="([^"]*)/), `${SITE_URL}/assets/img/share.jpg`);

    const gallery = structuredClone(DEFAULT_CONTENT.gallery);
    gallery.photos[0].image = UPLOADED;
    const own = renderPage(template, { gallery }, SITE_URL);
    const image = `${SITE_URL}/api/v1/images/${UPLOADED}/large`;
    assert.equal(read(own, /og:image" content="([^"]*)/), image);
  });

  test('get the facts of a real business, never the sample ones', () => {
    const [website, ...rest] = readGraph(renderPage(template, {}, SITE_URL));
    assert.equal(website['@type'], 'WebSite');
    assert.deepEqual(rest, []);

    const [, business] = readGraph(renderPage(template, { business: realBusiness }, SITE_URL));
    assert.equal(business.telephone, '+982632112233');
    assert.equal(business.address.streetAddress, realBusiness.address);
    const { dayOfWeek, opens, closes } = business.openingHoursSpecification;
    assert.deepEqual([dayOfWeek.length, opens, closes], [6, '09:00', '19:00']);
    assert.ok(!dayOfWeek.includes('Friday'));
    assert.equal(business.makesOffer[0].priceSpecification.minPrice, 300_000_000);
  });

  test('without an address nothing points to a wrong one', () => {
    const html = renderPage(template, {});
    assert.doesNotMatch(html, /canonical|og:url|og:image|ld\+json/);
    assert.match(html, /og:title/);
  });

  test('find robots.txt and the sitemap', async () => {
    const content = {
      getContent: () => buildContent(),
      getLastChange: () => new Date('2026-12-18T10:00:00Z'),
    };
    const site = Fastify();
    registerSearchFiles(site, { content, siteUrl: SITE_URL });
    const robots = await site.inject('/robots.txt');
    assert.match(
      robots.body,
      /^User-agent: \*\nDisallow:\n\nSitemap: https:\/\/example\.com\/sitemap\.xml/,
    );
    const sitemap = await site.inject('/sitemap.xml');
    assert.match(sitemap.headers['content-type'], /application\/xml/);
    assert.match(sitemap.body, /<loc>https:\/\/example\.com\/<\/loc>\s*<lastmod>2026-12-18T/);
    assert.match(
      sitemap.body,
      /<image:loc>https:\/\/example\.com\/assets\/img\/hero-closed\.webp</,
    );
    await site.close();
  });

  test('the address has to be complete', () => {
    assert.equal(loadConfig({ SITE_URL: 'https://example.com/' }).siteUrl, SITE_URL);
    assert.equal(loadConfig({ SITE_URL: '' }).siteUrl, null);
    assert.throws(() => loadConfig({ SITE_URL: 'example.com' }), /SITE_URL/);
  });
});

describe('serving', () => {
  const site = Fastify();
  after(() => site.close());

  test('saved content cannot end its own element', () => {
    const value = { hero: { title: '</script><script>alert(1)</script> $& $1' } };
    const html = insertSavedContent('<head><!-- saved content --></head>', value);
    assert.equal(html.match(/<\/script>/g).length, 1);
    assert.deepEqual(JSON.parse(html.match(/>(\{.*\})</)[1]), value);
  });

  test('the page is only sent again after a change', async () => {
    let saved = {};
    servePage(site, '/', () => saved, JSON.stringify);
    const { etag } = (await site.inject('/')).headers;
    const again = () => site.inject({ url: '/', headers: { 'if-none-match': etag } });
    assert.equal((await again()).statusCode, 304);
    saved = { hero: {} };
    assert.equal((await again()).statusCode, 200);
  });
});
