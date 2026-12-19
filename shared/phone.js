/** Persian and Arabic digits -> 0-9. */
export const toLatinDigits = (text) =>
  text
    .replace(/[۰-۹]/g, (digit) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(digit))
    .replace(/[٠-٩]/g, (digit) => '٠١٢٣٤٥٦٧٨٩'.indexOf(digit));

/** Iranian mobile number typed with Persian, Arabic or Latin digits -> 09xxxxxxxxx. */
export const normalizePhone = (text) =>
  toLatinDigits(text)
    .replace(/[\s-]/g, '')
    .replace(/^(\+98|0098)/, '0');

/** Expects the output of `normalizePhone`. */
export const isMobileNumber = (phone) => /^09\d{9}$/.test(phone);
