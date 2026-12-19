import { $$ } from '../lib/dom.js';
import { formatNumber } from '../../shared/format.js';
import { prefersReducedMotion } from '../lib/media.js';
import { gsap, ScrollTrigger } from '../lib/motion.js';

const once = (trigger, start) => ({ trigger, start, once: true });

/** Splits headings at <br> into masked lines, so each line can slide in from below. */
function splitHeadings() {
  $$('[data-motion-text="lines"], .hero h1').forEach((heading) => {
    const lines = heading.innerHTML.split(/<br\s*\/?>/i);
    heading.innerHTML = lines
      .map(
        (line) =>
          `<span class="motion-line-mask" aria-hidden="true"><span class="motion-line">${line.trim()}</span></span>`,
      )
      .join(' ');
    heading.setAttribute('aria-label', heading.textContent.replace(/\s+/g, ' ').trim());
  });
}

function revealHeadings() {
  $$('[data-motion-text]').forEach((heading) => {
    gsap.set(heading, { autoAlpha: 1 });
    gsap.fromTo(
      heading.querySelectorAll('.motion-line'),
      { yPercent: 110, rotate: 2 },
      {
        yPercent: 0,
        rotate: 0,
        duration: 1.1,
        ease: 'expo.out',
        stagger: 0.1,
        scrollTrigger: once(heading, 'top 86%'),
      },
    );
  });
}

function revealGroups() {
  $$('[data-reveal-group]').forEach((group) => {
    gsap.fromTo(
      group.querySelectorAll('[data-reveal-item]'),
      { y: 50, autoAlpha: 0, rotateX: -8 },
      {
        y: 0,
        autoAlpha: 1,
        rotateX: 0,
        duration: 1,
        ease: 'power4.out',
        stagger: 0.08,
        scrollTrigger: once(group, 'top 84%'),
      },
    );
  });
}

/** Entrances that belong to one section each. */
function revealSections() {
  $$('.sec-head .muted, .sec-head .tiny').forEach((el) => {
    gsap.from(el, { y: 20, autoAlpha: 0, duration: 0.9, scrollTrigger: once(el, 'top 90%') });
  });
  gsap.fromTo(
    '.step',
    { y: 40, autoAlpha: 0 },
    { y: 0, autoAlpha: 1, stagger: 0.1, duration: 0.9, scrollTrigger: once('#steps', 'top 80%') },
  );
  gsap.from('.sheet', {
    y: 60,
    autoAlpha: 0,
    rotate: -1.5,
    duration: 1.1,
    ease: 'power4.out',
    scrollTrigger: once('.desk', 'top 85%'),
  });
  gsap.from('.cut-body', {
    y: 50,
    autoAlpha: 0,
    duration: 1.1,
    ease: 'power4.out',
    scrollTrigger: once('.cut-body', 'top 85%'),
  });
  gsap.from('.deed', {
    y: 80,
    autoAlpha: 0,
    rotate: 3,
    duration: 1.2,
    ease: 'power4.out',
    scrollTrigger: once('.deed', 'top 90%'),
  });
  gsap.from('.ba', {
    clipPath: 'inset(12% 12% 12% 12% round 24px)',
    duration: 1.4,
    ease: 'expo.out',
    scrollTrigger: once('.ba', 'top 85%'),
  });
  gsap.from('.big-tel span', {
    yPercent: 70,
    autoAlpha: 0,
    duration: 1.1,
    ease: 'power4.out',
    scrollTrigger: once('.big-tel', 'top 88%'),
  });
  gsap.from('.call-links a, .sform', {
    y: 30,
    autoAlpha: 0,
    stagger: 0.08,
    duration: 1,
    scrollTrigger: once('.call-links', 'top 85%'),
  });
}

/** Numbers with `data-count` count up when they come into view. */
function initCounters() {
  $$('[data-count]').forEach((el) => {
    const goal = Number(el.dataset.count);
    if (prefersReducedMotion) {
      el.textContent = formatNumber(goal);
      return;
    }
    el.textContent = formatNumber(0);
    ScrollTrigger.create({
      ...once(el, 'top 88%'),
      onEnter: () => {
        const counter = { value: 0 };
        gsap.to(counter, {
          value: goal,
          duration: 1.8,
          ease: 'power2.out',
          onUpdate: () => (el.textContent = formatNumber(Math.round(counter.value))),
        });
      },
    });
  });
}

export function initReveals() {
  splitHeadings();
  if (prefersReducedMotion) {
    gsap.set('[data-motion-text],[data-reveal-item]', { autoAlpha: 1 });
  } else {
    revealHeadings();
    revealGroups();
    revealSections();
  }
  initCounters();
}
