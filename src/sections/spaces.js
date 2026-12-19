import { $, $$ } from '../lib/dom.js';
import { prefersReducedMotion } from '../lib/media.js';
import { scrollToSection, ScrollTrigger } from '../lib/motion.js';
import { setProjectType } from './contact.js';

/** The wall of cabinets: one door per kind of work, with the details behind it. */
export function initSpaces() {
  const list = $('#spacesList');
  list.addEventListener('click', (event) => {
    const request = event.target.closest('[data-type]');
    if (request) {
      event.preventDefault();
      setProjectType(request.dataset.type);
      scrollToSection('#contact');
      return;
    }
    const cabinet = event.target.closest('.bay');
    if (!cabinet) return;
    const wasOpen = cabinet.classList.contains('open');
    $$('.bay.open', list).forEach((other) => other.classList.remove('open'));
    if (!wasOpen) cabinet.classList.add('open');
  });
  list.addEventListener('keydown', (event) => {
    if (!['Enter', ' '].includes(event.key) || !event.target.classList.contains('bay')) return;
    event.preventDefault();
    event.target.click();
  });

  if (prefersReducedMotion) return;
  // The doors open a crack one after another, as a hint that they can be opened.
  ScrollTrigger.create({
    trigger: '#cw',
    start: 'top 70%',
    once: true,
    onEnter: () =>
      $$('.bay', list).forEach((cabinet, i) => {
        setTimeout(() => cabinet.classList.add('peek'), i * 110);
        setTimeout(() => cabinet.classList.remove('peek'), 700 + i * 110);
      }),
  });
}
