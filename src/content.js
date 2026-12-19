import { buildContent } from '../shared/content/build.js';

/** The server writes what was changed in the admin panel into the page, so nothing has to be fetched. */
function readSavedContent() {
  const element = document.querySelector('#savedContent');
  return element ? JSON.parse(element.textContent) : {};
}

/** Everything that can be edited in the admin panel, ready to show. */
export const CONTENT = buildContent(readSavedContent());
export const { SITE, SPACES, TIERS, GALLERY } = CONTENT;

export const findTier = (id) => TIERS.find((tier) => tier.id === id);
