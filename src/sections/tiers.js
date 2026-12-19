import { findTier, TIERS } from '../content.js';
import { assetUrl } from '../lib/assets.js';
import { $, $$ } from '../lib/dom.js';
import { formatNumber } from '../../shared/format.js';
import { prefersReducedMotion } from '../lib/media.js';
import { gsap, scrollToSection } from '../lib/motion.js';
import { setCalculatorTier } from './calculator.js';
import { escapeHtml } from '../../shared/escape-html.js';

const figure = $('#cutFig');
const tabs = $('#cutSeg');
const priceEl = $('#cutPrice');

let selectedId = TIERS.find((tier) => tier.popular).id;
const shownPrice = { value: findTier(selectedId).price };

const tabTemplate = ({ id, name, popular }) =>
  `<button role="tab" type="button" data-tier="${id}">${name}${popular ? '<i>پرطرفدار</i>' : ''}</button>`;

const imageTemplate = ({ id, alt }) => {
  const small = assetUrl(`img/tier-${id}-m.webp`);
  const large = assetUrl(`img/tier-${id}.webp`);
  return `
    <img data-tier="${id}" src="${small}" srcset="${small} 640w, ${large} 1000w"
      sizes="(max-width: 860px) 92vw, 620px" width="1100" height="900"
      alt="${alt}" loading="lazy" decoding="async">`;
};

const dotTemplate = ({ x, y }, i) =>
  `<i data-layer="${i}" style="left:${x}%;top:${y}%">${formatNumber(i + 1)}</i>`;

const layerTemplate = ({ name, note }, i) =>
  `<li data-layer="${i}"><em>${formatNumber(i + 1)}</em><span><b>${name}</b>${note}</span></li>`;

const specTemplate = ([label, value]) =>
  `<div><dt>${label}</dt><dd>${escapeHtml(value)}</dd></div>`;

const showPrice = () => {
  priceEl.textContent = formatNumber(Math.round(shownPrice.value));
};

function render() {
  const tier = findTier(selectedId);
  $$('[data-tier]', tabs).forEach((tab) => {
    tab.setAttribute('aria-selected', tab.dataset.tier === selectedId);
  });
  $$('img', figure).forEach((image) => {
    const isShown = image.dataset.tier === selectedId;
    image.classList.toggle('on', isShown);
    image.setAttribute('aria-hidden', !isShown);
  });
  $('.tx-dots', figure).innerHTML = tier.layers.map(dotTemplate).join('');
  $('.tx-list', figure).innerHTML = tier.layers.map(layerTemplate).join('');
  $('#cutWho').textContent = `${tier.audience}. لبه: ${tier.edge}.`;
  $('#cutDl').innerHTML = tier.specs.map(specTemplate).join('');
}

function selectTier(id) {
  selectedId = id;
  render();

  if (!prefersReducedMotion) {
    gsap.from('#cutFig .tx-dots i, #cutFig .tx-list li', {
      autoAlpha: 0,
      duration: 0.45,
      stagger: 0.05,
      delay: 0.2,
      ease: 'power2.out',
    });
  }
  gsap.to(shownPrice, {
    value: findTier(id).price,
    duration: prefersReducedMotion ? 0 : 0.8,
    onUpdate: showPrice,
  });
}

/** Pointing at a layer's name lights up its dot, and the other way round. */
function highlightLayer(index) {
  $$('[data-layer]', figure).forEach((el) => {
    el.classList.toggle('hot', el.dataset.layer === index);
  });
}

/** Quality levels: a door with its layers pulled apart, and what each level costs. */
export function initTiers() {
  tabs.innerHTML = TIERS.map(tabTemplate).join('');
  figure.innerHTML = `
    <div class="tx-pic">${TIERS.map(imageTemplate).join('')}<div class="tx-dots"></div></div>
    <ol class="tx-list"></ol>`;
  render();
  showPrice();

  tabs.addEventListener('click', (event) => {
    const tab = event.target.closest('[data-tier]');
    if (tab) selectTier(tab.dataset.tier);
  });
  figure.addEventListener('pointerover', (event) => {
    highlightLayer(event.target.closest('[data-layer]')?.dataset.layer);
  });
  figure.addEventListener('pointerout', () => highlightLayer(null));

  $('#cutGo').addEventListener('click', () => {
    setCalculatorTier(selectedId);
    scrollToSection('#calc');
  });
}
