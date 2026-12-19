import { bindSiteData } from './lib/bind-site-data.js';
import { $$ } from './lib/dom.js';
import { isSmallScreen } from './lib/media.js';
import { ScrollTrigger } from './lib/motion.js';
import { nextTask } from './lib/next-task.js';
import { rememberScroll, restoreScroll } from './lib/scroll-position.js';
import { initCabinet } from './scenes/cabinet/index.js';
import { initDoor } from './scenes/door/index.js';
import { startKitchen } from './scenes/kitchen/index.js';
import { initAnatomy } from './sections/anatomy.js';
import { initCalculator } from './sections/calculator.js';
import { initCompare } from './sections/compare.js';
import { initContact } from './sections/contact.js';
import { initGallery, initGalleryScroll } from './sections/gallery.js';
import { initHeader } from './sections/header.js';
import { initHero } from './sections/hero.js';
import { initLoader } from './sections/loader.js';
import { initMaterials } from './sections/materials.js';
import { initSpaces } from './sections/spaces.js';
import { initTiers } from './sections/tiers.js';
import { initTrust } from './sections/trust.js';
import { initCursor } from './ui/cursor.js';
import { bindMagnetic } from './ui/magnetic.js';
import { initDetails } from './ui/details.js';
import { initReveals } from './ui/reveal.js';

// Elements that are revealed by scroll are hidden only when this script runs (styles/base.css).
document.documentElement.classList.add('has-motion');

bindSiteData();
rememberScroll();

/** See the end of styles/layout.css. Comes before everything that measures the page. */
const SECTION_LAYOUTS = $$('main > section:not(.hero)').map((section) => () => {
  section.classList.add('laid-out');
  section.getBoundingClientRect();
});

/** In page order; the effects at the end need the finished markup. */
const STEPS = [
  initLoader,
  ...SECTION_LAYOUTS,
  initHero,
  initHeader,
  initSpaces,
  initCompare,
  initAnatomy,
  initTiers,
  initCalculator,
  initMaterials,
  initGallery,
  initTrust,
  initDetails,
  initContact,
  initReveals,
  initGalleryScroll,
  bindMagnetic,
  initCursor,
];

async function start() {
  for (const step of STEPS) {
    step();
    await nextTask(); // one long task would freeze a phone
  }
  // ScrollTrigger measures the page on load; after that only late changes need another look.
  if (document.readyState === 'complete') ScrollTrigger.refresh();
  if (document.fonts.status !== 'loaded') document.fonts.ready.then(() => ScrollTrigger.refresh());

  // Phones open on a picture of the kitchen; its 3D version waits until the page itself is there.
  if (isSmallScreen() && document.readyState !== 'complete') {
    addEventListener('load', startKitchen);
  } else {
    startKitchen();
  }

  initCabinet();
  initDoor();
  restoreScroll();
}

start();
