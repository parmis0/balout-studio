import { KITCHEN_PARTS } from '../data/kitchen-parts.js';
import { $, $$ } from '../lib/dom.js';
import { emit, on } from '../lib/events.js';
import { formatNumber } from '../../shared/format.js';
import { isSmallScreen, prefersReducedMotion } from '../lib/media.js';
import { gsap, jumpToTop, lockScroll, scrollToSection, unlockScroll } from '../lib/motion.js';
import { addToMessage } from './contact.js';

/* The page around the 3D kitchen: headline, part details and controls. The scene is scenes/kitchen. */

const hero = $('#hero');
const header = $('#top');
const headline = $('#heroCopy');
const panel = $('#panel');
const moreButton = $('#moreBtn');

const CONTROLS_DELAY = 4.3; // seconds, about when the camera arrives

const seenParts = new Set();
let currentPart = null; // the part in close-up, or null in the overview

/* ---------- intro ---------- */

/** The headline gets measured like a drawing: the line runs out while the number counts up. */
function drawDimension() {
  const length = { value: 0 };
  return gsap
    .timeline({ defaults: { duration: 1.4, ease: 'power3.inOut' } })
    .fromTo(
      '#dim',
      { clipPath: 'inset(-10px 0 -10px 100%)' },
      { clipPath: 'inset(-10px 0 -10px 0%)' },
    )
    .to(
      length,
      {
        value: 320,
        onUpdate: () => ($('#dimNum').textContent = formatNumber(Math.round(length.value))),
      },
      0,
    );
}

/** Phones: the headline is there as soon as the rings open. */
const playShortIntro = () => gsap.delayedCall(prefersReducedMotion ? 0 : 1.2, drawDimension);

function playIntro() {
  gsap
    .timeline({ delay: prefersReducedMotion ? 0 : 2.2 })
    .fromTo('.hero-copy .kicker', { y: 20, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.8 })
    .fromTo(
      '.hero h1 .motion-line',
      { yPercent: 105 },
      { yPercent: 0, duration: 1.1, ease: 'expo.out', stagger: 0.12 },
      '-=.5',
    )
    .add(drawDimension(), '-=.6')
    .fromTo(
      '.hero .lead, .hero-actions, .ticks',
      { y: 24, autoAlpha: 0 },
      { y: 0, autoAlpha: 1, duration: 0.9, stagger: 0.1 },
      '-=.7',
    );
}

/** What can be touched appears when the 3D kitchen is there to answer. */
function showControls() {
  gsap
    .timeline({ delay: prefersReducedMotion ? 0 : CONTROLS_DELAY })
    .fromTo('.discover', { y: 16, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.9 })
    .call(() => $('#markers').classList.add('shown'), null, '-=.4');
}

/** The markers show their names one after another. */
function peekMarkers() {
  if (prefersReducedMotion) return;
  $$('.mk').forEach((marker, i) => {
    gsap.delayedCall(i * 0.25, () => marker.classList.add('peek'));
    gsap.delayedCall(i * 0.25 + 1.1, () => marker.classList.remove('peek'));
  });
}

/* ---------- details panel ---------- */

/** Desktop: a card that slides in from the side. Phones: the words fade in over the picture. */
const hiddenPanel = () =>
  isSmallScreen() ? { autoAlpha: 0, xPercent: 0 } : { autoAlpha: 1, xPercent: 105 };

function setExpanded(expanded) {
  panel.classList.toggle('more', expanded);
  $('#pMore').inert = isSmallScreen() && !expanded;
  moreButton.setAttribute('aria-expanded', expanded);
  moreButton.textContent = expanded ? 'کمتر' : 'جزئیات';
}

function fillPanel(part, index) {
  $('#pCount').textContent = `${formatNumber(index + 1)} از ${formatNumber(KITCHEN_PARTS.length)}`;
  $('#pKicker').textContent = part.kicker;
  $('#pTitle').textContent = part.title;
  $('#pText').textContent = part.text;
  $('#pTier').textContent = part.tier;
  $('#pSpecs').innerHTML = part.specs.map((spec) => `<li>${spec}</li>`).join('');
  panel.setAttribute('aria-hidden', 'false');
  panel.scrollTop = 0;
}

function markAsSeen(index) {
  seenParts.add(index);
  $(`.mk[data-index="${index}"]`)?.classList.add('seen');
  const total = KITCHEN_PARTS.length;
  $('#discBar').style.width = `${(seenParts.size / total) * 100}%`;
  $('#discText').textContent =
    seenParts.size === total
      ? 'همه بخش‌ها را دیدید.'
      : `${formatNumber(seenParts.size)} از ${formatNumber(total)} بخش را دیدید`;
}

function openPanel() {
  const small = isSmallScreen();
  gsap.to(
    headline,
    small
      ? { autoAlpha: 0, duration: 0.4 }
      : { x: -headline.offsetWidth - 120, duration: 0.9, ease: 'power3.inOut' },
  );
  gsap.set(panel, { ...hiddenPanel(), visibility: 'visible' }); // the phone may have been turned
  gsap.to(panel, {
    xPercent: 0,
    autoAlpha: 1,
    duration: small ? 0.7 : 1.1,
    ease: 'expo.out',
    delay: small ? 0.8 : 0.5,
    overwrite: true,
  });
}

function refreshPanel() {
  if (isSmallScreen()) {
    gsap.fromTo(
      '#pKicker, #pTitle, #pText',
      { autoAlpha: 0 },
      { autoAlpha: 1, stagger: 0.08, duration: 0.5 },
    );
  } else {
    gsap.fromTo('.panel-in > *', { y: 14 }, { y: 0, stagger: 0.04, duration: 0.6 });
  }
}

function showPart(index) {
  const wasOpen = currentPart !== null;
  currentPart = KITCHEN_PARTS[index];
  fillPanel(currentPart, index);
  markAsSeen(index);

  jumpToTop();
  lockScroll();
  header.classList.add('away');
  hero.classList.add('focus');
  setExpanded(false);
  if (wasOpen) refreshPanel();
  else openPanel();
}

function showOverview() {
  currentPart = null;
  panel.setAttribute('aria-hidden', 'true');
  hero.classList.remove('focus');
  header.classList.remove('away');
  gsap.to(panel, {
    ...hiddenPanel(),
    duration: isSmallScreen() ? 0.35 : 0.8,
    ease: 'power3.in',
    overwrite: true,
    onComplete: () => gsap.set(panel, { visibility: 'hidden' }),
  });
  gsap.to(headline, { x: 0, autoAlpha: 1, duration: 1.1, delay: 0.6 });
  unlockScroll();
}

/* ---------- controls ---------- */

/** Phones: swipe sideways for the next part, swipe up to leave the close-up and go on down the page. */
function initSwipe() {
  let start = null;
  hero.addEventListener(
    'touchstart',
    ({ touches }) => {
      const canSwipe = currentPart && isSmallScreen() && touches.length === 1;
      start = canSwipe ? { x: touches[0].clientX, y: touches[0].clientY } : null;
    },
    { passive: true },
  );
  hero.addEventListener('touchend', ({ changedTouches }) => {
    if (!start || !currentPart) return;
    const dx = changedTouches[0].clientX - start.x;
    const dy = changedTouches[0].clientY - start.y;
    start = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      emit(dx > 0 ? 'kitchen:go-next' : 'kitchen:go-previous');
    } else if (dy < -60 && !panel.classList.contains('more')) {
      emit('kitchen:go-back');
    }
  });
}

function requestCurrentPart(event) {
  event.preventDefault();
  if (currentPart) addToMessage(`«${currentPart.title}» را در طرحم می‌خواهم.`);
  emit('kitchen:go-back');
  setTimeout(() => scrollToSection('#contact'), 900);
}

export function initHero() {
  gsap.set(panel, { ...hiddenPanel(), visibility: 'hidden' });

  const startsWithPicture = isSmallScreen();
  if (startsWithPicture) gsap.set('.discover', { autoAlpha: 0 });
  on('hero:open', startsWithPicture ? playShortIntro : playIntro);
  on('kitchen:ready', () => {
    hero.classList.add('live');
    showControls();
  });
  on('kitchen:intro-done', peekMarkers);
  on('kitchen:focus', showPart);
  on('kitchen:overview', showOverview);
  on('kitchen:tour', (running) => {
    $('#tourBtn').classList.toggle('on', running);
    $('#tourLabel').textContent = running ? 'توقف تور' : 'تور خودکار';
  });
  on('kitchen:open-all', (allOpen) => {
    const button = $('#openAllBtn');
    button.setAttribute('aria-pressed', allOpen);
    button.textContent = allOpen ? 'بستن همه درها' : 'باز کردن همه درها';
  });

  const requests = {
    '#tourBtn': 'kitchen:toggle-tour',
    '#openAllBtn': 'kitchen:toggle-all',
    '#closeBtn': 'kitchen:go-back',
    '#backBtn': 'kitchen:go-back',
    '#nextBtn': 'kitchen:go-next',
    '#prevBtn': 'kitchen:go-previous',
  };
  for (const [selector, request] of Object.entries(requests)) {
    $(selector).addEventListener('click', () => emit(request));
  }
  moreButton.addEventListener('click', () => setExpanded(!panel.classList.contains('more')));
  $('#pCta').addEventListener('click', requestCurrentPart);
  initSwipe();
}
