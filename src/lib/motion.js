import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { $ } from './dom.js';
import { prefersReducedMotion } from './media.js';

gsap.registerPlugin(ScrollTrigger);
gsap.defaults({ ease: 'power3.out' });

// <html> has scroll-padding-top for the fixed header and Lenis already subtracts it.
const ANCHOR_OFFSET = 10;

/** Smooth scroll. Null when the visitor prefers reduced motion. */
const lenis = prefersReducedMotion
  ? null
  : new Lenis({
      lerp: 0.085,
      smoothWheel: true,
      wheelMultiplier: 0.95,
      anchors: { offset: ANCHOR_OFFSET },
    });

if (lenis) {
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((time) => lenis.raf(time * 1000));
  gsap.ticker.lagSmoothing(0);
}

export const scrollToSection = (selector) => {
  if (lenis) lenis.scrollTo(selector, { offset: ANCHOR_OFFSET, duration: 1.5 });
  else $(selector).scrollIntoView({ behavior: 'smooth' });
};

export const jumpToTop = () => {
  if (lenis) lenis.scrollTo(0, { immediate: true, force: true });
  else scrollTo(0, 0);
};

export const lockScroll = () => lenis?.stop();
export const unlockScroll = () => lenis?.start();

export const onScroll = (handler) => {
  if (lenis) lenis.on('scroll', ({ scroll }) => handler(scroll));
  else addEventListener('scroll', () => handler(scrollY));
};

export { gsap, ScrollTrigger };
