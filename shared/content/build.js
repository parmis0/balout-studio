import { formatNumber } from '../format.js';
import { toLatinDigits } from '../phone.js';
import { DEFAULT_CONTENT } from './defaults.js';
import { TIER_DESIGNS } from './tiers.js';

/** Words that may stand in braces in a text; {ضمانت+2} and {ساخت-1} also work. */
const PLACEHOLDERS = {
  ضمانت: ({ prices }) => prices.warranty,
  ساخت: ({ prices }) => prices.buildWeeks,
  'قیمت اقتصادی': ({ prices }) => prices.economy,
  'قیمت استاندارد': ({ prices }) => prices.standard,
  'قیمت لوکس': ({ prices }) => prices.luxury,
  شهر: ({ business }) => business.city,
  برند: ({ business }) => business.brand,
};
const IN_BRACES = /\{\s*([^{}+-]+?)\s*([+-]\s*[\d۰-۹]+)?\s*\}/g;

function fillText(text, content) {
  return text.replace(IN_BRACES, (original, name, change = '0') => {
    const value = PLACEHOLDERS[name]?.(content);
    if (value == null) return original;
    if (typeof value === 'string') return value;
    return formatNumber(value + Number(toLatinDigits(change).replace(/\s/g, '')), 1);
  });
}

/** Fills the placeholders of every text in a list or an object. */
function fill(value, content) {
  if (typeof value === 'string') return fillText(value, content);
  if (Array.isArray(value)) return value.map((item) => fill(item, content));
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, fill(item, content)]),
    );
  }
  return value;
}

/** Words in braces that mean nothing, so a typing mistake never shows up on the site. */
export const findUnknownPlaceholders = (text) =>
  (text.match(/\{[^{}]*\}/g) ?? []).filter((part) => {
    const [whole, name] = [...part.matchAll(IN_BRACES)][0] ?? [];
    return whole !== part || !Object.hasOwn(PLACEHOLDERS, name);
  });

const toPersianDigits = (text) =>
  toLatinDigits(text).replace(/\d/g, (digit) => '۰۱۲۳۴۵۶۷۸۹'[digit]);

/** Number for a tel: link: +98... for Iranian numbers, short numbers stay as they are. */
function toDialable(text) {
  const digits = toLatinDigits(text).replace(/[^\d+]/g, '');
  return digits.replace(/^00/, '+').replace(/^0/, '+98');
}

function buildSite({ business, prices, chats }) {
  const { phone, openFrom, openTo, closedDays, ...rest } = business;
  return {
    ...rest,
    phone: toDialable(phone),
    phoneText: toPersianDigits(phone),
    // Bots that answer now: [{ platform, label, url }]. Empty when none is connected.
    chats,
    openingHours: { from: openFrom, to: openTo, closedDays },
    warranty: prices.warranty,
    buildWeeks: prices.buildWeeks,
    prices: { economy: prices.economy, standard: prices.standard, luxury: prices.luxury },
    worktopPerMetre: prices.worktopPerMetre,
  };
}

/**
 * Turns what is stored into what the page and the bot use. `saved` holds the sections that were
 * changed in the panel, with the same shape as DEFAULT_CONTENT; the others keep their defaults. The
 * server adds `chats`, the links to its bots.
 */
export function buildContent(saved = {}) {
  const raw = { chats: [], ...DEFAULT_CONTENT, ...saved };
  const { hero, seo, spaces, tiers, steps, gallery, promises, faq } = fill(raw, raw);
  return {
    SITE: buildSite(raw),
    HERO: hero,
    SEO: seo,
    SPACES: spaces.map((space) => ({
      ...space,
      startPrice: space.startPrice ?? raw.prices.economy,
    })),
    TIERS: TIER_DESIGNS.map((design, i) => ({
      ...design,
      price: raw.prices[design.id],
      audience: tiers[i].audience,
      specs: [
        ['در', tiers[i].door],
        ['لولا و ریل', tiers[i].hardware],
        ['ضمانت', tiers[i].warranty],
        ['ساخت و نصب', tiers[i].time],
      ],
    })),
    STEPS: steps,
    GALLERY: gallery,
    PROMISES: promises,
    FAQ: faq,
  };
}
