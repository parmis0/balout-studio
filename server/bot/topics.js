import { MATERIALS, PRICE_LABELS } from '../../src/data/materials.js';
import { formatNumber } from '../../shared/format.js';
import { countKeywords, normalizeText } from './text.js';

/*
 * What the bot can answer. Every fact comes from the site's own content, so both always say the same
 * and the bot never makes anything up.
 */

const lines = (...parts) => parts.filter(Boolean).join('\n');
const bullets = (items) => items.map((item) => `• ${item}`).join('\n');

const materialAnswer = ({ name, priceLevel, structure, bestFor, leadTime, pros, cons }) =>
  lines(
    `${name} (سطح قیمت: ${PRICE_LABELS[priceLevel]})`,
    structure,
    `\nمناسب برای: ${bestFor}`,
    `زمان ساخت در: ${leadTime}`,
    `\nخوبی‌ها:\n${bullets(pros)}`,
    `\nضعف‌ها:\n${bullets(cons)}`,
  );

const MATERIAL_NICKNAMES = {
  melamine: ['ملامین'],
  acrylic: ['های گلاس', 'اکریلیک'],
  lacquer: ['پلی اورتان', 'پلی یورتان'],
  veneer: ['روکش چوب', 'روکش طبیعی', 'چوب طبیعی'],
};

// Places of two promises in shared/content/defaults.js.
const DELIVERY = 2;
const WARRANTY = 3;

/** Takes the result of `buildContent`. */
export function createTopics({ SITE, TIERS, SPACES, STEPS, PROMISES, FAQ }) {
  const faq = (id) => FAQ.find((entry) => entry.id === id)?.answer;
  const tierSpecs = (label) =>
    bullets(TIERS.map(({ name, specs }) => `${name}: ${Object.fromEntries(specs)[label]}`));

  function priceAnswer(lead) {
    const space = SPACES.find(({ name }) => name === lead?.projectType);
    const isKitchen = !space || space === SPACES[0];
    const prices = isKitchen
      ? lines(
          'قیمت هر متر کابینت، شامل پایین، بالا و نصب:',
          bullets(
            TIERS.map(
              ({ name, price, audience }) =>
                `${name}: ${formatNumber(price)} میلیون تومان (${audience})`,
            ),
          ),
        )
      : `${space.name}: از متری ${formatNumber(space.startPrice)} میلیون تومان.`;
    return lines(
      prices,
      lead?.estimate && `\nبرآوردی که در سایت گرفتید:\n${lead.estimate}`,
      '\nقیمت دقیق بعد از بازدید و متره، در پیش‌فاکتور نوشته می‌شود.',
    );
  }

  /** `button` puts the topic in the menu; the others are only found by what the customer writes. */
  const topics = [
    {
      id: 'price',
      button: 'قیمت',
      keywords: ['قیمت', 'هزینه', 'نرخ', 'متری', 'چنده', 'چند تومن', 'چند تومان', 'چقدر میشه'],
      answer: priceAnswer,
    },
    {
      id: 'materials',
      button: 'جنس در',
      keywords: ['جنس', 'متریال', 'ام دی اف', 'mdf', 'رنگ', 'ضد آب', 'ضد رطوبت', 'کدوم بهتره'],
      answer: () =>
        lines(
          'جنس‌هایی که برای در کابینت کار می‌کنیم:',
          bullets(MATERIALS.map(({ name, bestFor }) => `${name}: ${bestFor}`)),
          '\nبرای خوبی‌ها و ضعف‌های هر کدام، اسمش را بزنید.',
        ),
    },
    {
      id: 'time',
      button: 'زمان ساخت',
      keywords: ['چند روز', 'چند هفته', 'چند ماه', 'چقدر طول', 'طول میکش', 'تحویل', 'اماده میش'],
      answer: () =>
        lines(
          faq('time') && `${faq('time')}\n`,
          tierSpecs('ساخت و نصب'),
          `\n${PROMISES[DELIVERY].text}`,
        ),
    },
    {
      id: 'warranty',
      button: 'ضمانت',
      keywords: ['ضمانت', 'گارانتی', 'خدمات پس از'],
      answer: () =>
        lines(`${PROMISES[WARRANTY].text}\n`, 'مدت ضمانت در هر سطح کیفیت:', tierSpecs('ضمانت')),
    },
    {
      id: 'visit',
      button: 'بازدید رایگان',
      keywords: ['بازدید', 'متره', 'اندازه گیری', 'اندازه بگیر', 'طراحی', 'طرح سه بعدی'],
      answer: () =>
        lines(faq('visit'), `\nبرای هماهنگی زمان بازدید تماس می‌گیریم. ساعت کاری: ${SITE.hours}.`),
    },
    {
      id: 'steps',
      button: 'مراحل کار',
      keywords: ['مراحل', 'مرحله', 'روند کار', 'از کجا شروع'],
      answer: () =>
        STEPS.map(
          ({ title, duration, text }, index) =>
            `${formatNumber(index + 1)}. ${title} (${duration})\n${text}`,
        ).join('\n\n'),
    },
    {
      id: 'payment',
      button: 'پرداخت',
      keywords: ['پرداخت', 'قسط', 'اقساط', 'پیش پرداخت'],
      faq: 'payment',
      answer: () => faq('payment'),
    },
    {
      id: 'contact',
      button: 'تماس و نشانی',
      keywords: [
        'ادرس',
        'نشانی',
        'کجایید',
        'کجاست',
        'شماره تماس',
        'شماره تلفن',
        'ساعت کار',
        'نمایشگاه',
      ],
      answer: () =>
        lines(`تلفن: ${SITE.phoneText}`, `نشانی: ${SITE.address}`, `ساعت کاری: ${SITE.hours}`),
    },
    {
      id: 'removal',
      keywords: ['کابینت قدیم', 'کابینت قبلی', 'جمع کردن', 'جمع میکن', 'تخریب'],
      faq: 'removal',
      answer: () => faq('removal'),
    },
    {
      id: 'appliances',
      keywords: ['لوازم برقی', 'اجاق گاز', 'هود', 'یخچال', 'ظرفشویی'],
      faq: 'appliances',
      answer: () => faq('appliances'),
    },
    {
      id: 'mess',
      keywords: ['شلوغ', 'کثیف', 'گرد و خاک', 'سر و صدا', 'سروصدا'],
      faq: 'mess',
      answer: () => faq('mess'),
    },
    ...MATERIALS.map((material) => ({
      id: `material-${material.id}`,
      material: material.name,
      keywords: [material.name, ...(MATERIAL_NICKNAMES[material.id] ?? [])],
      answer: () => materialAnswer(material),
    })),
  ];

  // A question that was removed in the panel has no answer any more.
  const available = topics.filter((topic) => !topic.faq || faq(topic.faq));

  return {
    topics: available,

    findTopic: (id) => available.find((topic) => topic.id === id),

    /** The topics a message is about, best first; empty when the bot should not guess. */
    matchTopics(message, limit = 2) {
      const text = normalizeText(message);
      const scored = available.map((topic) => ({
        topic,
        score: countKeywords(text, topic.keywords),
      }));
      const best = Math.max(...scored.map(({ score }) => score));
      if (best === 0) return [];
      return scored
        .filter(({ score }) => score === best)
        .slice(0, limit)
        .map(({ topic }) => topic);
    },
  };
}

const GREETINGS = ['سلام', 'درود', 'وقت بخیر', 'خسته نباشید', 'hello'];
const THANKS = ['ممنون', 'مرسی', 'تشکر', 'متشکر', 'سپاس', 'دمت گرم', 'دستتون درد'];
const MAX_SMALL_TALK_WORDS = 5;

export function smallTalk(message) {
  const text = normalizeText(message);
  if (text.trim().split(' ').length > MAX_SMALL_TALK_WORDS) return null;
  if (countKeywords(text, THANKS)) return 'thanks';
  return countKeywords(text, GREETINGS) ? 'greeting' : null;
}
