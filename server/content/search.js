import { escapeHtml } from '../../shared/escape-html.js';
import { SERVICE_PAGES } from '../../shared/content/service-pages.js';
import { formatNumber } from '../../shared/format.js';
import { isRealBusiness } from '../../shared/page/head.js';
import { photoUrl } from '../../shared/page/templates.js';

/**
 * llms.txt (https://llmstxt.org): a short, plain summary of the business for AI assistants and
 * answer engines. The sample address and phone never appear in it, like in the structured data.
 */
export function llmsText(content, siteUrl) {
  const { SITE, SEO, SPACES, TIERS, FAQ } = content;
  const lines = [`# ${SITE.brand}`, '', `> ${SEO.description}`, ''];
  if (isRealBusiness(content)) {
    lines.push(
      '## اطلاعات تماس',
      '',
      `- شهر و محدوده خدمات: ${SITE.city}`,
      `- نشانی: ${SITE.address}`,
      `- تلفن: ${SITE.phoneText}`,
      `- ساعت کاری: ${SITE.hours}`,
      '',
    );
  }
  lines.push(
    '## خدمات',
    '',
    ...SPACES.map(
      ({ name, startPrice }, i) =>
        `- [${name}](${siteUrl}/${SERVICE_PAGES[i].slug}): از متری ${formatNumber(startPrice)} میلیون تومان (${SITE.city}). ${SERVICE_PAGES[i].summary}`,
    ),
    '',
    '## قیمت هر متر کابینت آشپزخانه (با نصب، بدون صفحه کار)',
    '',
    ...TIERS.map(
      ({ name, price, specs }) =>
        `- ${name}: ${formatNumber(price)} میلیون تومان؛ ${specs.map(([label, value]) => `${label}: ${value}`).join('، ')}`,
    ),
    '',
    '## سؤال‌های رایج',
    '',
    ...FAQ.flatMap(({ question, answer }) => [`### ${question}`, '', answer, '']),
    '## صفحه‌ها',
    '',
    `- [صفحه اصلی](${siteUrl}/): خدمات، قیمت‌ها، مراحل کار، متریال و نمونه‌کار`,
    `- [سؤال‌های رایج](${siteUrl}/#faq)`,
    `- [ماشین‌حساب قیمت](${siteUrl}/#calc)`,
    `- [رزرو بازدید رایگان](${siteUrl}/#contact)`,
    '',
  );
  return lines.join('\n');
}

/** robots.txt and the sitemap. Both need the public address of the site. */
export function registerSearchFiles(app, { content, siteUrl }) {
  // The panel is not listed here: that would only point to it. Its own page says noindex.
  app.get('/robots.txt', async (request, reply) =>
    reply
      .type('text/plain; charset=utf-8')
      .send(`User-agent: *\nDisallow:\n${siteUrl ? `\nSitemap: ${siteUrl}/sitemap.xml\n` : ''}`),
  );
  if (!siteUrl) return;

  app.get('/llms.txt', async (request, reply) =>
    reply.type('text/plain; charset=utf-8').send(llmsText(content.getContent(), siteUrl)),
  );

  app.get('/sitemap.xml', async (request, reply) => {
    const changed = content.getLastChange();
    const images = content
      .getContent()
      .GALLERY.photos.map(({ image }) => `${siteUrl}${photoUrl(image, 'large', '/assets/')}`);
    reply.type('application/xml; charset=utf-8');
    const lastmod = changed ? `\n    <lastmod>${changed.toISOString()}</lastmod>` : '';
    const services = SERVICE_PAGES.map(
      ({ slug }) => `
  <url>
    <loc>${escapeHtml(siteUrl)}/${slug}</loc>${lastmod}
  </url>`,
    ).join('');
    return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
  <url>
    <loc>${escapeHtml(siteUrl)}/</loc>${lastmod}
${images.map((url) => `    <image:image><image:loc>${escapeHtml(url)}</image:loc></image:image>`).join('\n')}
  </url>${services}
</urlset>
`;
  });
}
