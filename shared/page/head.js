import { DEFAULT_CONTENT } from '../content/defaults.js';
import { escapeHtml } from '../escape-html.js';
import { photoUrl } from './templates.js';

const DAYS = {
  Sat: 'Saturday',
  Sun: 'Sunday',
  Mon: 'Monday',
  Tue: 'Tuesday',
  Wed: 'Wednesday',
  Thu: 'Thursday',
  Fri: 'Friday',
};
export const RIALS_PER_MILLION_TOMAN = 10_000_000;
const hour = (value) => (value === 24 ? '23:59' : `${String(value).padStart(2, '0')}:00`);

/** Data inside a script element; "<" could end the element early. */
export const safeJson = (value) => JSON.stringify(value).replace(/</g, '\\u003c');

/** Picture for link previews: the first photo of the gallery once the owner has uploaded one. */
function shareImage({ GALLERY }, siteUrl) {
  const [{ image, caption }] = GALLERY.photos;
  const isUploaded = photoUrl(image, 'large', '').startsWith('/api/');
  return isUploaded
    ? { url: siteUrl + photoUrl(image, 'large'), alt: caption }
    : { url: `${siteUrl}/assets/img/share.jpg`, alt: caption, width: 1200, height: 630 };
}

/** The sample address and phone number must not reach Google as facts about a real business. */
export const isRealBusiness = ({ SITE }) =>
  SITE.address !== DEFAULT_CONTENT.business.address &&
  SITE.phoneText !== DEFAULT_CONTENT.business.phone;

function businessData(content, siteUrl) {
  const { SITE, SPACES, SEO } = content;
  const { from, to, closedDays } = SITE.openingHours;
  return {
    '@type': 'HomeAndConstructionBusiness',
    '@id': `${siteUrl}/#business`,
    name: SITE.brand,
    description: SEO.description,
    url: `${siteUrl}/`,
    image: shareImage(content, siteUrl).url,
    telephone: SITE.phone,
    address: {
      '@type': 'PostalAddress',
      streetAddress: SITE.address,
      addressLocality: SITE.city,
      addressCountry: 'IR',
    },
    hasMap: SITE.mapUrl,
    areaServed: SITE.city,
    openingHoursSpecification: {
      '@type': 'OpeningHoursSpecification',
      dayOfWeek: Object.keys(DAYS)
        .filter((day) => !closedDays.includes(day))
        .map((day) => DAYS[day]),
      opens: hour(from),
      closes: hour(to),
    },
    makesOffer: SPACES.map(({ name, startPrice }) => ({
      '@type': 'Offer',
      itemOffered: { '@type': 'Service', name },
      priceSpecification: {
        '@type': 'UnitPriceSpecification',
        minPrice: startPrice * RIALS_PER_MILLION_TOMAN,
        priceCurrency: 'IRR',
        unitCode: 'MTR',
      },
    })),
  };
}

/** The questions of a page, so search engines and AI answers can quote them word for word. */
export const faqData = (questions, pageUrl) => ({
  '@type': 'FAQPage',
  '@id': `${pageUrl}#faq`,
  inLanguage: 'fa-IR',
  mainEntity: questions.map(({ question, answer }) => ({
    '@type': 'Question',
    name: question,
    acceptedAnswer: { '@type': 'Answer', text: answer },
  })),
});

/** Facts for search engines, see https://schema.org. `items` are the facts of one page. */
export const structuredData = (
  content,
  siteUrl,
  items = [faqData(content.FAQ, `${siteUrl}/`)],
) => ({
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'WebSite',
      '@id': `${siteUrl}/#website`,
      name: content.SITE.brand,
      alternateName: new URL(siteUrl).hostname,
      url: `${siteUrl}/`,
      inLanguage: 'fa-IR',
    },
    ...(isRealBusiness(content) ? [businessData(content, siteUrl)] : []),
    ...items,
  ],
});

/**
 * Tags for search engines and link previews. Most need the full address of the site. `page` is the
 * home page unless it says otherwise: its path, title, description and `data(url)`, its own facts.
 */
export function headTags(content, siteUrl, page = {}) {
  const { SITE, SEO } = content;
  const { path = '/', title = SEO.title, description = SEO.description, data } = page;
  const property = (name, value) => `<meta property="${name}" content="${escapeHtml(value)}" />`;
  const tags = [
    property('og:type', 'website'),
    property('og:locale', 'fa_IR'),
    property('og:site_name', SITE.brand),
    property('og:title', title),
    property('og:description', description),
  ];
  if (siteUrl) {
    const image = shareImage(content, siteUrl);
    const url = siteUrl + path;
    tags.push(
      `<link rel="canonical" href="${escapeHtml(url)}" />`,
      property('og:url', url),
      property('og:image', image.url),
      property('og:image:alt', image.alt),
      ...(image.width
        ? [property('og:image:width', image.width), property('og:image:height', image.height)]
        : []),
      '<meta name="twitter:card" content="summary_large_image" />',
      `<script type="application/ld+json">${safeJson(structuredData(content, siteUrl, data?.(url)))}</script>`,
    );
  }
  return tags.join('\n    ');
}
