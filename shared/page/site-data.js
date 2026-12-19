import { escapeHtml } from '../escape-html.js';
import { formatNumber } from '../format.js';
import { whatsappUrl } from '../whatsapp.js';

/** Addresses for links with `data-site`. */
export const siteLinks = ({ SITE }) => ({
  tel: `tel:${SITE.phone}`,
  wa: whatsappUrl(SITE.whatsapp, `سلام، از سایت ${SITE.brand} پیام می‌دهم.`),
  map: SITE.mapUrl,
});

/** HTML for the other elements with `data-site`. */
export function siteTexts({ SITE, HERO }) {
  const words = escapeHtml(SITE.brand).split(' ');
  const last = words.pop();
  return {
    brand: escapeHtml(SITE.brand),
    // The last word of the name is bold.
    brandHtml: [...words, `<b>${last}</b>`].join(' '),
    city: escapeHtml(SITE.city),
    address: escapeHtml(SITE.address),
    hours: escapeHtml(SITE.hours),
    phoneText: escapeHtml(SITE.phoneText),
    standardPrice: formatNumber(SITE.prices.standard),
    heroTitle: escapeHtml(HERO.title).split('\n').join('<br>'),
    heroText: escapeHtml(HERO.text),
  };
}
