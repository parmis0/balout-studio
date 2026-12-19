import { MATERIALS, PRICE_LABELS, RATING_LABELS, RATING_NAMES } from '../data/materials.js';
import { $, $$ } from '../lib/dom.js';
import { emit, on } from '../lib/events.js';
import { prefersReducedMotion } from '../lib/media.js';
import { gsap, scrollToSection, ScrollTrigger } from '../lib/motion.js';
import { bindMagnetic } from '../ui/magnetic.js';
import { addToMessage } from './contact.js';

const fan = $('#fan');
const info = $('#matInfo');
const views = $('#doorViews');

/** One blade of the sample fan per swatch. */
const SAMPLES = MATERIALS.flatMap((material) =>
  material.swatches.map((swatch) => ({ material, swatch })),
);
let selected = SAMPLES.find(({ material }) => material.id === 'acrylic');
let fanOpen = prefersReducedMotion;

/* ---------- templates ---------- */

/** Classes that give a swatch its grain or shine. */
function getSurfaceClass({ material, swatch }) {
  if (swatch.wood) {
    const hasCalmGrain = material.id === 'melamine' || swatch.wood === '#6e4a30';
    return hasCalmGrain ? 'fw' : 'fw w1';
  }
  if (swatch.glossy || material.id === 'acrylic') return 'fg';
  return material.id === 'membrane' ? 'fs' : '';
}

const bladeTemplate = (sample, i) => {
  const { material, swatch } = sample;
  return `
    <button class="blade" type="button" role="radio" data-index="${i}" aria-label="${material.name}، ${swatch.label}">
      <i class="bl-face ${getSurfaceClass(sample)}" style="background-color:${swatch.wood || swatch.color}"></i>
      <span class="bl-lab"><b>${material.name.split(' ')[0]}</b>${swatch.label}</span>
    </button>`;
};

const barTemplate = (name, value, label, className = '') =>
  `<div class="bar ${className}"><span>${name}</span><i><b style="--v:${value / 5}"></b></i><em>${label}</em></div>`;

const listTemplate = (className, items) =>
  `<ul class="${className}">${items.map((item) => `<li>${item}</li>`).join('')}</ul>`;

const infoTemplate = ({ material, swatch }) => `
  <div>
    <h3>${material.name}</h3>
    <span class="sw-name">${swatch.label}</span>
    <p class="m-struct"><span>ساختار</span>${material.structure}</p>
    <p class="m-for"><span>مناسب برای</span>${material.bestFor}<small>زمان ساخت درها: ${material.leadTime}</small></p>
  </div>
  <div class="bars">
    ${material.ratings.map((value, i) => barTemplate(RATING_NAMES[i], value, RATING_LABELS[value])).join('')}
    ${barTemplate('قیمت', material.priceLevel, PRICE_LABELS[material.priceLevel], 'price')}
  </div>
  <div>
    <div class="pc">${listTemplate('pros', material.pros)}${listTemplate('cons', material.cons)}</div>
    <a href="#contact" class="btn btn-dark" id="sampleBtn" data-magnetic>کیت نمونه واقعی ${material.name} را بفرستید</a>
  </div>`;

/* ---------- fan ---------- */

function getSpread() {
  if (innerWidth < 800) return 70;
  return innerWidth < 1240 ? 78 : 108;
}

function layFan({ instant = false } = {}) {
  const spread = getSpread();
  const still = instant || prefersReducedMotion;
  $$('.blade', fan).forEach((blade, i) => {
    const isSelected = SAMPLES[i] === selected;
    const openAngle = spread / 2 - (spread / (SAMPLES.length - 1)) * i;
    blade.classList.toggle('sel', isSelected);
    blade.setAttribute('aria-checked', isSelected);
    gsap.to(blade, {
      rotation: fanOpen ? openAngle : -2 + i * 0.25,
      y: fanOpen && isSelected ? -34 : 0,
      duration: still ? 0 : 1.1,
      delay: instant ? 0 : i * 0.02,
      ease: 'expo.out',
    });
  });
}

/* ---------- selection ---------- */

const sendToDoor = () =>
  emit('door:set', { materialId: selected.material.id, swatch: selected.swatch });

function renderInfo() {
  $('#matEdge').textContent = selected.material.edge;
  info.innerHTML = infoTemplate(selected);
  bindMagnetic(info);
  if (prefersReducedMotion) return;
  gsap.fromTo(
    '#matInfo > *',
    { y: 16, autoAlpha: 0 },
    { y: 0, autoAlpha: 1, stagger: 0.06, duration: 0.6 },
  );
  gsap.fromTo(
    '#matInfo .bar b',
    { scaleX: 0 },
    { scaleX: 1, duration: 0.9, ease: 'expo.out', stagger: 0.05, delay: 0.15 },
  );
}

/** Door materials: a fan of samples, a 3D door (scenes/door) and the facts about the material. */
export function initMaterials() {
  fan.innerHTML = SAMPLES.map(bladeTemplate).join('');
  renderInfo();
  layFan({ instant: true });

  fan.addEventListener('click', (event) => {
    const blade = event.target.closest('[data-index]');
    if (!blade) return;
    selected = SAMPLES[blade.dataset.index];
    fanOpen = true;
    renderInfo();
    layFan();
    sendToDoor();
  });
  info.addEventListener('click', (event) => {
    if (!event.target.closest('#sampleBtn')) return;
    event.preventDefault();
    addToMessage(`کیت نمونه ${selected.material.name} را می‌خواهم.`);
    scrollToSection('#contact');
  });
  views.addEventListener('click', (event) => {
    const button = event.target.closest('[data-view]');
    if (!button) return;
    $$('[data-view]', views).forEach((other) => {
      other.setAttribute('aria-pressed', other === button);
    });
    emit('door:view', button.dataset.view);
  });
  on('door:ready', sendToDoor);

  let resizeTimer;
  addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => layFan({ instant: true }), 200);
  });

  if (prefersReducedMotion) return;
  ScrollTrigger.create({
    trigger: fan,
    start: 'top 75%',
    once: true,
    onEnter: () => {
      fanOpen = true;
      layFan();
    },
  });
}
