import { buildContent } from '../content/build.js';
import { insertSavedContent, PLACE } from '../content/insert.js';
import { escapeHtml } from '../escape-html.js';
import { formatNumber } from '../format.js';
import { headTags } from './head.js';
import { siteLinks, siteTexts } from './site-data.js';
import { LISTS } from './templates.js';

/** Replaces what a pattern finds; a page that lost the place is an error, not a silent gap. */
export function replace(html, pattern, replacer) {
  let found = false;
  const result = html.replace(pattern, (...match) => {
    found = true;
    return replacer(...match);
  });
  if (!found) throw new Error(`the page has no place for ${pattern}`);
  return result;
}

/** Fills elements such as <b data-site="city">...</b>. They hold no element of their own kind. */
function fillElements(html, attribute, values) {
  const keys = Object.keys(values).join('|');
  return html.replace(
    new RegExp(`(<(\\w+)\\b[^>]*\\b${attribute}="(${keys})"[^>]*>)[\\s\\S]*?(</\\2\\s*>)`, 'g'),
    (match, open, tag, key, close) => open + values[key] + close,
  );
}

/** Fills the links and texts with `data-site`: phone, brand, address. Shared by every page. */
export function fillSite(html, content) {
  for (const [key, url] of Object.entries(siteLinks(content))) {
    html = html.replace(new RegExp(`<a\\b[^>]*\\bdata-site="${key}"[^>]*>`, 'g'), (tag) =>
      tag.replace(/href="[^"]*"/, () => `href="${escapeHtml(url)}"`),
    );
  }
  return fillElements(html, 'data-site', siteTexts(content));
}

/** Writes the title and the description of a page. */
export function fillTitle(html, title, description) {
  html = replace(html, /<title>[^<]*<\/title>/, () => `<title>${escapeHtml(title)}</title>`);
  return replace(
    html,
    /(<meta\s+name="description"\s+content=")[^"]*/,
    (match, start) => start + escapeHtml(description),
  );
}

/**
 * Writes the content into index.html: texts, lists, tags for search engines, and the saved part as
 * data for the scripts. `siteUrl` is the public address, for example https://example.com.
 */
export function renderPage(html, saved, siteUrl = null) {
  const content = buildContent(saved);
  const { SITE, SEO, GALLERY } = content;

  html = fillTitle(html, SEO.title, SEO.description);
  html = replace(html, PLACE, () => `${headTags(content, siteUrl)}\n    ${PLACE}`);

  html = fillSite(html, content);
  const { title, size, level, duration, place } = GALLERY;
  const facts = Object.entries({ title, size, level, duration, place }).map(([key, value]) => [
    key,
    escapeHtml(value),
  ]);
  html = fillElements(html, 'data-project', Object.fromEntries(facts));
  // The counters start at zero in the browser; without scripts the real number is there.
  html = html.replace(
    /<b data-count="(\d+)"(?: data-site-count="(\w+)")?\s*>[^<]*/g,
    (match, count, key) => {
      const value = key ? SITE[key] : Number(count);
      return `<b data-count="${value}"${key ? ` data-site-count="${key}"` : ''}>${formatNumber(value)}`;
    },
  );
  for (const [id, template] of Object.entries(LISTS)) {
    html = replace(
      html,
      new RegExp(`(<\\w+\\b[^>]*\\bid="${id}"[^>]*>)\\s*(?=</)`),
      (open) => open + template(content),
    );
  }
  return insertSavedContent(html, saved);
}
