import { $$ } from '../lib/dom.js';
import { hasFinePointer, prefersReducedMotion } from '../lib/media.js';
import { gsap } from '../lib/motion.js';

const bound = new WeakSet();

/** `data-magnetic` buttons lean towards the pointer. Safe to call again for new content. */
export function bindMagnetic(root = document) {
  if (!hasFinePointer || prefersReducedMotion) return;
  $$('[data-magnetic]', root).forEach((el) => {
    if (bound.has(el)) return;
    bound.add(el);
    const moveX = gsap.quickTo(el, 'x', { duration: 0.45 });
    const moveY = gsap.quickTo(el, 'y', { duration: 0.45 });
    el.addEventListener('pointermove', (event) => {
      const box = el.getBoundingClientRect();
      moveX((event.clientX - box.left - box.width / 2) * 0.22);
      moveY((event.clientY - box.top - box.height / 2) * 0.3);
    });
    el.addEventListener('pointerleave', () => {
      moveX(0);
      moveY(0);
    });
  });
}
