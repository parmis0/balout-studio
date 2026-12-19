import { $ } from './dom.js';
import { ScrollTrigger, scrollToSection } from './motion.js';

const KEY = 'scroll-position';

/**
 * After a reload the browser returns to the old place before the page has its full height, and lands
 * somewhere else. So the page remembers the place itself.
 */
export function rememberScroll() {
  ScrollTrigger.clearScrollMemory('manual'); // sets history.scrollRestoration, and keeps it
  addEventListener('pagehide', () => {
    sessionStorage.setItem(KEY, JSON.stringify({ path: location.href, y: scrollY }));
  });
}

/** Call it when the page has its full height. */
export function restoreScroll() {
  const saved = JSON.parse(sessionStorage.getItem(KEY) ?? 'null');
  sessionStorage.removeItem(KEY);
  const [navigation] = performance.getEntriesByType('navigation');
  const isReturning = navigation?.type === 'reload' || navigation?.type === 'back_forward';

  if (isReturning && saved?.path === location.href) {
    if (scrollY === 0) scrollTo({ top: saved.y, behavior: 'instant' });
  } else if (location.hash.length > 1 && $(`[id="${CSS.escape(location.hash.slice(1))}"]`)) {
    scrollToSection(location.hash);
  }
}
