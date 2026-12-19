import { $ } from '../lib/dom.js';
import { prefersReducedMotion } from '../lib/media.js';
import { gsap, ScrollTrigger } from '../lib/motion.js';

/** The written guarantee: it is signed while you scroll, then stamped. */
export function initTrust() {
  if (prefersReducedMotion) {
    $('#stamp').style.opacity = 1;
    return;
  }

  const signature = $('#signPath');
  const length = signature.getTotalLength();
  gsap.set(signature, { strokeDasharray: length, strokeDashoffset: length });
  gsap.to(signature, {
    strokeDashoffset: 0,
    ease: 'none',
    scrollTrigger: { trigger: '#deed', start: 'top 60%', end: 'bottom 75%', scrub: 1 },
  });
  gsap.from('#promises li', {
    y: 16,
    autoAlpha: 0,
    stagger: 0.12,
    duration: 0.8,
    scrollTrigger: { trigger: '#deed', start: 'top 75%', once: true },
  });
  ScrollTrigger.create({
    trigger: '#deed',
    start: 'bottom 80%',
    once: true,
    onEnter: () =>
      gsap.fromTo(
        '#stamp',
        { scale: 1.8, opacity: 0, rotation: -30 },
        { scale: 1, opacity: 1, rotation: -12, duration: 0.45, ease: 'power4.in' },
      ),
  });
}
