/** One spelling for every way of typing Persian, with a space around it so words can be looked up. */
export function normalizeText(text) {
  const plain = text
    .toLowerCase()
    .replace(/ي|ى/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ۀ|ة/g, 'ه')
    .replace(/[\u064B-\u065F\u0670\u0640\u200C\u200D]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
  // "می شه" and "می‌شه" become "میشه".
  return ` ${plain.replace(/(^| )(ن?می) /g, '$1$2')} `;
}

/** Keywords match the start of a word, so "قیمت" also finds "قیمتش". Expects normalized text. */
export const countKeywords = (text, keywords) =>
  keywords.filter((keyword) => text.includes(normalizeText(keyword).trimEnd())).length;

export const shorten = (text, max) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);
