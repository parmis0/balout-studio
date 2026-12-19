import { $ } from '../lib/dom.js';
import { prefersReducedMotion } from '../lib/media.js';
import { gsap, ScrollTrigger } from '../lib/motion.js';

/** Design / result slider. */
export function initCompare() {
  const slider = $('#ba');
  const range = $('#baRange');
  const setPosition = (percent) => slider.style.setProperty('--pos', `${percent}%`);

  range.addEventListener('input', () => setPosition(100 - range.value));
  setPosition(50);

  if (prefersReducedMotion) return;
  ScrollTrigger.create({
    trigger: slider,
    start: 'top 75%',
    once: true,
    onEnter: () => {
      const position = { value: 85 };
      gsap.to(position, {
        value: 50,
        duration: 1.6,
        ease: 'power3.inOut',
        onUpdate: () => {
          setPosition(position.value);
          range.value = 100 - position.value;
        },
      });
    },
  });
}
