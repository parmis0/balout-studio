import { buildContent } from '../../shared/content/build.js';
import { formatNumber } from '../../shared/format.js';
import { photoUrl } from '../lib/assets.js';
import { el } from './el.js';

const SHOWN_PHOTOS = 4;

const figure = (value, label) => el('span', {}, el('b', {}, formatNumber(value)), label);
const quote = (text) => el('span', { class: 'pv-text' }, text);
const count = (list, noun) =>
  el('span', { class: 'pv-count' }, `${formatNumber(list.length)} ${noun}`);

/** What the site shows now in each section, small, for the menu of the content editor. */
export function sectionPreviews(sections) {
  const { SITE, HERO, SEO, SPACES, TIERS, STEPS, GALLERY, PROMISES, FAQ } = buildContent(sections);
  const { photos } = GALLERY;
  return {
    business: el(
      'span',
      { class: 'pv-lines' },
      el('b', {}, SITE.brand),
      el('bdi', { dir: 'ltr' }, SITE.phoneText),
      el('span', {}, SITE.hours),
    ),
    prices: el(
      'span',
      { class: 'pv-figures' },
      figure(SITE.prices.economy, 'اقتصادی'),
      figure(SITE.prices.standard, 'استاندارد'),
      figure(SITE.prices.luxury, 'لوکس'),
    ),
    hero: el('span', { class: 'pv-title' }, HERO.title),
    seo: el(
      'span',
      { class: 'pv-lines' },
      el('span', { class: 'sp-title' }, SEO.title),
      quote(SEO.description),
    ),
    spaces: el(
      'span',
      { class: 'pv-chips' },
      SPACES.map(({ name }) => el('span', {}, name)),
    ),
    gallery: el(
      'span',
      { class: 'pv-photos' },
      photos
        .slice(0, SHOWN_PHOTOS)
        .map(({ image }) => el('img', { src: photoUrl(image, 'small'), alt: '', loading: 'lazy' })),
      photos.length > SHOWN_PHOTOS &&
        el('span', {}, `${formatNumber(photos.length - SHOWN_PHOTOS)} عکس دیگر`),
    ),
    tiers: count(TIERS, 'سطح'),
    steps: count(STEPS, 'مرحله'),
    promises: count(PROMISES, 'تعهد'),
    faq: count(FAQ, 'سؤال'),
  };
}
