const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹';

/**
 * Number with Persian digits, the same as toLocaleString('fa-IR'). Written by hand because the page
 * needs it at once, and the first use of the browser's own version keeps a phone busy for 0.2 s.
 */
export function formatNumber(value, maximumFractionDigits = 0) {
  const scale = 10 ** maximumFractionDigits;
  const rounded = Math.round((Math.abs(Number(value)) + Number.EPSILON) * scale) / scale;
  const [whole, fraction] = String(rounded).split('.');
  const text =
    whole.replace(/\B(?=(\d{3})+$)/g, '٬') + (fraction === undefined ? '' : `٫${fraction}`);
  const sign = Number(value) < 0 && rounded !== 0 ? '\u200e−' : '';
  return sign + text.replace(/\d/g, (digit) => PERSIAN_DIGITS[digit]);
}
