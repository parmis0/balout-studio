import { safeJson } from '../page/head.js';

export const PLACE = '<!-- saved content -->';

/** Puts the content into a page as data. It is not a script that runs, so the security policy allows it. */
export const insertSavedContent = (html, saved) =>
  html.replace(
    PLACE,
    () => `<script type="application/json" id="savedContent">${safeJson(saved)}</script>`,
  );
