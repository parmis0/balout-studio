export const STATUS_LABELS = {
  new: 'جدید',
  contacted: 'تماس گرفته شد',
  visit: 'بازدید',
  contract: 'قرارداد',
  lost: 'از دست رفت',
  spam: 'هرزنامه',
};

/** For the round picture beside a name. */
export const initial = (name) => name.trim()[0] ?? '';

/** What to say after a change of a request, by method and the first part of the path. */
export const LEAD_CHANGES = {
  'PATCH ': ({ status }) => `وضعیت شد: ${STATUS_LABELS[status]}`,
  'POST notes': () => 'یادداشت ثبت شد.',
  'DELETE notes': () => 'یادداشت حذف شد.',
  'POST messages': () => 'پیام فرستاده شد.',
};

const timeZone = 'Asia/Tehran';
const dayKey = new Intl.DateTimeFormat('en-CA', { timeZone });
const time = new Intl.DateTimeFormat('fa-IR', { timeZone, hour: '2-digit', minute: '2-digit' });
const day = new Intl.DateTimeFormat('fa-IR', { timeZone, day: 'numeric', month: 'long' });
const dayWithYear = new Intl.DateTimeFormat('fa-IR', { timeZone, dateStyle: 'long' });
const year = new Intl.DateTimeFormat('fa-IR', { timeZone, year: 'numeric' });
const DAY = 24 * 60 * 60 * 1000;

/** "امروز ۱۴:۳۰", "دیروز ۹:۰۰", "۱۲ آذر" or, for another year, "۱۲ آذر ۱۴۰۴". */
export function formatWhen(value, { withTime = false } = {}) {
  const date = new Date(value);
  const key = dayKey.format(date);
  if (key === dayKey.format(Date.now())) return `امروز ${time.format(date)}`;
  if (key === dayKey.format(Date.now() - DAY)) return `دیروز ${time.format(date)}`;
  const sameYear = year.format(date) === year.format(Date.now());
  const text = (sameYear ? day : dayWithYear).format(date);
  return withTime ? `${text}، ${time.format(date)}` : text;
}
