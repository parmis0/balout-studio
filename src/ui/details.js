import { $, $$ } from '../lib/dom.js';
import { prefersReducedMotion } from '../lib/media.js';
import { gsap, ScrollTrigger } from '../lib/motion.js';

const OPEN_TIME = 0.5; // seconds

/** Questions and comparison tables unfold softly. */
export function initDetails() {
  $$('main details').forEach((item) => {
    item.addEventListener('toggle', () => {
      if (item.open && !prefersReducedMotion) {
        gsap.fromTo(
          $('.unfold', item),
          { height: 0, autoAlpha: 0 },
          { height: 'auto', autoAlpha: 1, duration: OPEN_TIME },
        );
      }
      // The page height changed: everything below has moved.
      setTimeout(() => ScrollTrigger.refresh(), OPEN_TIME * 1000 + 20);
    });
  });
}
