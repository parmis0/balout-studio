import { buildContent } from '../../shared/content/build.js';
import { formatNumber } from '../../shared/format.js';
import { el } from './el.js';

const SHOWN = { title: 60, description: 155 };

const shorten = (text, max) =>
  text.length > max ? `${text.slice(0, max).replace(/\s+\S*$/, '')} …` : text;

/** Roughly how Google shows the page. `update(sections)` takes the sections as they are typed. */
export function createSearchPreview() {
  const site = el('span', { class: 'sp-site' });
  const title = el('span', { class: 'sp-title' });
  const description = el('span', { class: 'sp-text' });
  const count = el('small', { class: 'hint' });

  return {
    view: el(
      'figure',
      { class: 'search-preview' },
      el('figcaption', {}, 'تقریباً این‌طور در گوگل دیده می‌شود'),
      el('div', {}, site, title, description),
      count,
    ),
    update(sections) {
      const { SITE, SEO } = buildContent(sections);
      site.textContent = SITE.brand;
      title.textContent = shorten(SEO.title, SHOWN.title);
      description.textContent = shorten(SEO.description, SHOWN.description);
      count.textContent = `عنوان ${formatNumber(SEO.title.length)} حرف، توضیح ${formatNumber(SEO.description.length)} حرف`;
    },
  };
}
