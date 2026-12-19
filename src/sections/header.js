import { SITE } from '../content.js';
import { $, $$ } from '../lib/dom.js';
import { formatNumber } from '../../shared/format.js';
import { lockScroll, onScroll, scrollToSection, unlockScroll } from '../lib/motion.js';

const header = $('#top');
const hero = $('#hero');
const nav = $('#nav');
const runner = $('#navRun');
const burger = $('#burger');
const menu = $('#mmenu');

const navLinks = $$('a', nav);
const navSections = navLinks.map((link) => $(link.getAttribute('href')));

let currentLink = null;
let lastScroll = 0;
let menuOpen = false;

/** The line under the menu slides to the hovered link and rests on the section in view. */
function moveRunner(link) {
  runner.style.opacity = link ? 1 : 0;
  if (!link) return;
  runner.style.width = `${link.offsetWidth}px`;
  runner.style.transform = `translateX(${link.offsetLeft}px)`;
}

function markCurrentSection() {
  let link = null;
  navSections.forEach((section, i) => {
    if (section.getBoundingClientRect().top < innerHeight * 0.45) link = navLinks[i];
  });
  if (link === currentLink) return;
  currentLink?.removeAttribute('aria-current');
  link?.setAttribute('aria-current', 'true');
  currentLink = link;
  moveRunner(link);
}

function updateOnScroll(scroll) {
  if (menuOpen) return;
  markCurrentSection();
  header.classList.toggle('solid', scroll > innerHeight * 0.6);
  // While a kitchen part is open, the hero decides whether the header is visible.
  if (!hero.classList.contains('focus')) {
    header.classList.toggle('away', scroll > lastScroll && scroll > innerHeight);
  }
  lastScroll = scroll;
}

function setMenu(open) {
  if (open === menuOpen) return;
  menuOpen = open;
  document.body.classList.toggle('menu-open', open);
  burger.setAttribute('aria-expanded', open);
  burger.setAttribute('aria-label', open ? 'بستن منو' : 'باز کردن منو');
  menu.setAttribute('aria-hidden', !open);

  if (!open) {
    unlockScroll();
    lastScroll = scrollY;
    updateOnScroll(scrollY);
    return;
  }
  const currentHref = currentLink?.getAttribute('href');
  $$('nav a', menu).forEach((link) => {
    if (link.getAttribute('href') === currentHref) link.setAttribute('aria-current', 'true');
    else link.removeAttribute('aria-current');
  });
  header.classList.remove('away');
  header.classList.add('solid');
  menu.scrollTop = 0;
  lockScroll();
}

/** "Open now" label next to the phone number, always in Tehran time. */
function showOpeningStatus() {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Tehran',
    weekday: 'short',
    hour: 'numeric',
    hourCycle: 'h23',
  }).formatToParts(new Date());
  const now = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  const hour = Number(now.hour);
  const { from, to, closedDays } = SITE.openingHours;
  const isOpen = !closedDays.includes(now.weekday) && hour >= from && hour < to;

  $$('.js-open').forEach((el) => {
    el.classList.toggle('on', isOpen);
    el.textContent = isOpen
      ? 'الان پاسخ می‌دهیم'
      : `پاسخگویی ${formatNumber(from)} تا ${formatNumber(to)}`;
  });
}

export function initHeader() {
  navLinks.forEach((link) => {
    link.addEventListener('pointerenter', () => moveRunner(link));
    link.addEventListener('focus', () => moveRunner(link));
  });
  nav.addEventListener('pointerleave', () => moveRunner(currentLink));
  nav.addEventListener('focusout', () => moveRunner(currentLink));
  addEventListener('resize', () => moveRunner(currentLink));

  burger.addEventListener('click', () => setMenu(!menuOpen));
  menu.addEventListener('click', (event) => {
    const link = event.target.closest('a[href^="#"]');
    if (!link) return;
    event.preventDefault();
    setMenu(false);
    scrollToSection(link.getAttribute('href'));
  });
  $('#mmScrim').addEventListener('click', () => setMenu(false));
  header.addEventListener('click', (event) => event.target.closest('a') && setMenu(false), true);
  addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !menuOpen) return;
    setMenu(false);
    burger.focus();
  });
  matchMedia('(min-width: 981px)').addEventListener('change', (event) => {
    if (event.matches) setMenu(false);
  });

  onScroll(updateOnScroll);
  showOpeningStatus();
}
