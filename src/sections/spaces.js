import { $, $$ } from '../lib/dom.js';
import { prefersReducedMotion } from '../lib/media.js';
import { gsap, lockScroll, scrollToSection, ScrollTrigger, unlockScroll } from '../lib/motion.js';
import { setProjectType } from './contact.js';

/** A mouse opens a door by hovering over it, so one click is enough to go in. */
const opensOnHover = matchMedia('(hover: hover) and (pointer: fine)');

/**
 * The service page waits, loaded but hidden, inside the cabinet the pointer rests on (or the door
 * that was tapped open), so the camera can fly straight into it. One page at a time.
 */
let peek = null;
function preload(cabinet) {
  const url = $('.in-more', cabinet).href;
  if (peek?.dataset.url === url) return peek;
  peek?.remove();
  const frame = document.createElement('iframe');
  frame.className = 'page-peek';
  frame.title = '';
  frame.tabIndex = -1;
  frame.inert = true;
  frame.setAttribute('aria-hidden', 'true');
  frame.dataset.url = url;
  frame.addEventListener('load', () => frame.classList.add('ready'), { once: true });
  frame.src = url;
  $('.inside', cabinet).append(frame);
  peek = frame;
  return frame;
}

/**
 * A camera move into a cabinet. The door swings wide, the next page shows inside the cabinet and
 * the camera flies into it, until that page fills the screen at its own size; then the browser
 * goes there, to the same picture.
 *
 * The page sits in the cabinet at scale k, centred. With the wall at scale s on the way to S, the
 * page is drawn at k * s on screen; k moves from "cover the cabinet" to 1 / S, so the page grows
 * smoothly from the size of the cabinet to the size of the screen.
 */
function enterService(cabinet) {
  const link = $('.in-more', cabinet);
  if (prefersReducedMotion) {
    location.assign(link.href);
    return;
  }
  lockScroll();
  const wall = $('#cw');
  const section = wall.closest('section');
  const inside = $('.inside', cabinet);
  const target = inside.getBoundingClientRect();
  const frame = wall.getBoundingClientRect();
  const centre = { x: target.left + target.width / 2, y: target.top + target.height / 2 };
  const [vw, vh] = [innerWidth, innerHeight];
  const [iw, ih] = [inside.clientWidth, inside.clientHeight];
  // Close enough that the cabinet covers the screen.
  const scale = Math.max(vw / iw, vh / ih);
  const start = Math.max(iw / vw, ih / vh);

  const page = preload(cabinet);
  Object.assign(page.style, { width: `${vw}px`, height: `${vh}px` });
  // Measured every frame, so the page lands exactly on the screen whatever the wall does.
  const place = (wallScale) => {
    const progress = Math.log(wallScale) / Math.log(scale);
    const k = start ** (1 - progress) * (1 / scale) ** progress;
    const box = inside.getBoundingClientRect();
    const middle = {
      x: box.left + box.width / 2 + (vw / 2 - box.left - box.width / 2) * progress,
      y: box.top + box.height / 2 + (vh / 2 - box.top - box.height / 2) * progress,
    };
    const x = (middle.x - box.left) / wallScale - (vw * k) / 2;
    const y = (middle.y - box.top) / wallScale - (vh * k) / 2;
    page.style.transform = `translate(${x}px, ${y}px) scale(${k})`;
  };
  section.classList.add('entering');
  place(1);
  const show = () => gsap.fromTo(page, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.45 });
  if (page.classList.contains('ready')) show();
  else page.addEventListener('load', show, { once: true });

  gsap
    .timeline({ onComplete: () => location.assign(link.href) })
    .set(wall, {
      transformOrigin: `${centre.x - frame.left}px ${centre.y - frame.top}px`,
    })
    // The door keeps swinging while the camera starts to move.
    .to($('.cw-door', cabinet), { rotationY: 128, duration: 1.1, ease: 'power2.out' }, 0)
    .to($$('.inside > :not(.page-peek)', cabinet), { autoAlpha: 0, duration: 0.3 }, 0)
    .to(['#top', '#spaces .sec-head'], { autoAlpha: 0, duration: 0.4 }, 0)
    .to(
      wall,
      {
        x: vw / 2 - centre.x,
        y: vh / 2 - centre.y,
        scale,
        duration: 1.3,
        ease: 'power3.inOut',
        onUpdate: () => place(gsap.getProperty(wall, 'scale')),
      },
      0.2,
    );
}

// Back from a service page, the browser may show this page as it was left: in the cabinet.
addEventListener('pageshow', (event) => {
  if (!event.persisted) return;
  peek?.remove();
  peek = null;
  $$('.entering').forEach((section) => section.classList.remove('entering'));
  gsap.set(['#cw', '#top', '#spaces .sec-head', '.cw-door', '.inside > *'], {
    clearProps: 'transform,opacity,visibility',
  });
  unlockScroll();
});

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
    // An open door leads into the page of its service.
    if (cabinet.classList.contains('open') || opensOnHover.matches) {
      event.preventDefault();
      enterService(cabinet);
      return;
    }
    $$('.bay.open', list).forEach((other) => other.classList.remove('open'));
    cabinet.classList.add('open');
    preload(cabinet);
  });
  list.addEventListener('keydown', (event) => {
    if (!['Enter', ' '].includes(event.key) || !event.target.classList.contains('bay')) return;
    event.preventDefault();
    event.target.click();
  });

  // A pointer that rests on a cabinet for a moment will probably go in.
  let resting;
  list.addEventListener(
    'pointerenter',
    (event) => {
      const cabinet = event.target.closest?.('.bay');
      if (!cabinet) return;
      clearTimeout(resting);
      resting = setTimeout(() => preload(cabinet), 180);
    },
    true,
  );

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
