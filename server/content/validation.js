import { z } from 'zod';
import { findUnknownPlaceholders } from '../../shared/content/build.js';
import { BUILT_IN_IMAGES } from '../../shared/content/defaults.js';
import { isMobileNumber, normalizePhone, toLatinDigits } from '../../shared/phone.js';
import { ApiError } from '../lib/errors.js';
import { removeControlCharacters } from '../lib/text.js';

/* One schema per section of shared/content/defaults.js. The messages are shown next to the fields. */

const required = 'این قسمت را پر کنید.';

const plain = (max) =>
  z
    .string({ error: required })
    .transform(removeControlCharacters)
    .pipe(z.string().min(1, required).max(max, `حداکثر ${max} حرف.`));

/** A text that may hold words in braces, see build.js. */
const text = (max) =>
  plain(max).superRefine((value, context) => {
    const [unknown] = findUnknownPlaceholders(value);
    if (!unknown) return;
    context.addIssue({
      code: 'custom',
      message: `«${unknown}» را نمی‌شناسم. راهنمای بالا را ببینید.`,
    });
  });

const whole = (min, max) =>
  z
    .number({ error: 'یک عدد بنویسید.' })
    .int('عدد کامل بنویسید، بدون اعشار.')
    .min(min, `حداقل ${min}.`)
    .max(max, `حداکثر ${max}.`);
const price = whole(1, 10_000);

const business = z
  .object({
    brand: plain(40),
    city: plain(40),
    address: plain(160),
    mapUrl: z
      .string({ error: required })
      .trim()
      .max(1000)
      .refine(
        (value) => URL.canParse(value) && new URL(value).protocol === 'https:',
        'لینک کامل نقشه را بگذارید؛ با https شروع می‌شود.',
      ),
    phone: plain(30).refine(
      (value) => /^\+?\d{3,15}$/.test(toLatinDigits(value).replace(/[\s()-]/g, '')),
      'شماره تلفن را با کد شهر بنویسید.',
    ),
    whatsapp: z
      .string({ error: required })
      .transform(normalizePhone)
      .refine(isMobileNumber, 'شماره موبایل باید ۱۱ رقم و با ۰۹ شروع شود.'),
    hours: plain(80),
    openFrom: whole(0, 23),
    openTo: whole(1, 24),
    closedDays: z.array(z.enum(['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri'])).max(7),
  })
  .refine(({ openFrom, openTo }) => openFrom < openTo, {
    path: ['openTo'],
    message: 'پایان کار باید بعد از شروع باشد.',
  });

const schemas = {
  business,
  prices: z.object({
    economy: price,
    standard: price,
    luxury: price,
    worktopPerMetre: price,
    warranty: whole(1, 50),
    buildWeeks: whole(1, 52),
  }),
  hero: z.object({
    title: text(80).refine((value) => value.split('\n').length <= 3, 'حداکثر سه خط.'),
    text: text(240),
  }),
  seo: z.object({ title: text(90), description: text(240) }),
  spaces: z
    .array(
      z.object({
        name: text(40),
        startPrice: price.nullable(),
        features: z.array(text(60)).length(3),
      }),
    )
    .length(6)
    .superRefine((spaces, context) => {
      spaces.forEach(({ name, startPrice }, i) => {
        // The kitchen has no price of its own.
        if (i > 0 && startPrice === null) {
          context.addIssue({ code: 'custom', path: [i, 'startPrice'], message: 'یک عدد بنویسید.' });
        }
        // The form and the bot find a space by its name.
        if (spaces.findIndex((other) => other.name === name) < i) {
          context.addIssue({ code: 'custom', path: [i, 'name'], message: 'این نام تکراری است.' });
        }
      });
    }),
  tiers: z
    .array(
      z.object({
        audience: text(100),
        door: text(60),
        hardware: text(60),
        warranty: text(40),
        time: text(40),
      }),
    )
    .length(3),
  steps: z.array(z.object({ title: text(50), duration: text(40), text: text(240) })).length(6),
  gallery: z.object({
    title: text(60),
    size: text(40),
    level: text(40),
    duration: text(40),
    place: text(40),
    photos: z
      .array(
        z.object({
          image: z.union([z.enum(BUILT_IN_IMAGES), z.uuid()], { error: 'عکس را انتخاب کنید.' }),
          caption: text(60),
        }),
      )
      .min(4, 'حداقل ۴ عکس لازم است.')
      .max(24, 'حداکثر ۲۴ عکس.'),
  }),
  promises: z.array(z.object({ title: text(60), text: text(300) })).length(4),
  faq: z
    .array(
      z.object({
        id: z.string().regex(/^[\w-]{1,40}$/),
        question: text(120),
        answer: text(800),
      }),
    )
    .min(1, 'حداقل یک سؤال لازم است.')
    .max(20, 'حداکثر ۲۰ سؤال.')
    .refine((faq) => new Set(faq.map(({ id }) => id)).size === faq.length),
};

export const SECTIONS = Object.keys(schemas);

/** For what comes from the database: undefined when it no longer fits. */
export const readSection = (section, value) => schemas[section]?.safeParse(value).data;

export function parseSection(section, value) {
  const result = schemas[section].safeParse(value);
  if (result.success) return result.data;
  throw invalidContent(
    result.error.issues.map(({ path, message }) => ({ field: path.join('.'), message })),
  );
}

export const invalidContent = (details) =>
  new ApiError(422, 'validation_error', 'بعضی قسمت‌ها درست نیست؛ چیزی ذخیره نشد.', details);
