import { siteLinks, siteTexts } from '../../shared/page/site-data.js';
import { LISTS } from '../../shared/page/templates.js';
import { CONTENT, GALLERY, SITE } from '../content.js';
import { ASSETS } from './assets.js';
import { $, $$ } from './dom.js';

/**
 * Fills the page with the content of the admin panel. The server has done this already; it is for a
 * build that is served without it.
 */
export function bindSiteData() {
  if ($('#faqList').firstElementChild) return;

  document.title = CONTENT.SEO.title;
  const links = siteLinks(CONTENT);
  const texts = siteTexts(CONTENT);
  $$('[data-site]').forEach((el) => {
    const key = el.dataset.site;
    if (links[key]) el.href = links[key];
    else el.innerHTML = texts[key];
  });
  $$('[data-site-count]').forEach((el) => {
    el.dataset.count = SITE[el.dataset.siteCount];
  });
  $$('[data-project]').forEach((el) => {
    el.textContent = GALLERY[el.dataset.project];
  });
  for (const [id, template] of Object.entries(LISTS)) {
    $(`#${id}`).innerHTML = template(CONTENT, ASSETS);
  }
}
