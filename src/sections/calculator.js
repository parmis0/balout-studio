import { findTier, SITE, SPACES, TIERS } from '../content.js';
import { findLayout, LAYOUTS } from '../data/layouts.js';
import { $, $$ } from '../lib/dom.js';
import { formatNumber } from '../../shared/format.js';
import { prefersReducedMotion } from '../lib/media.js';
import { gsap, scrollToSection, ScrollTrigger } from '../lib/motion.js';
import { estimatePrice } from './calculator/estimate.js';
import { createPlan } from './calculator/plan.js';
import { receiptTemplate } from './calculator/receipt.js';
import { attachEstimate, setProjectType } from './contact.js';

/* Price calculator: a floor plan with draggable walls, and a receipt that is printed on every change. */

const layoutButtons = $('#layouts');
const tierButtons = $('#tierSeg');
const optionButtons = $('#calcOpts');
const receipt = $('#receipt');

const state = {
  layoutId: 'L',
  tierId: 'standard',
  withUpper: true,
  withWorktop: false,
  /** Wall lengths are remembered per layout. */
  lengths: Object.fromEntries(LAYOUTS.map(({ id, lengths }) => [id, [...lengths]])),
};

/** Everything the plan, the estimate and the receipt need to know. */
const getKitchen = () => ({
  layout: findLayout(state.layoutId),
  tier: findTier(state.tierId),
  lengths: state.lengths[state.layoutId],
  withUpper: state.withUpper,
  withWorktop: state.withWorktop,
});

const plan = createPlan($('#deskSvg'), {
  getKitchen,
  onResize: (index, length) => {
    state.lengths[state.layoutId][index] = length;
    renderReceipt();
  },
  onResizeEnd: printReceipt,
});

function renderReceipt() {
  const kitchen = getKitchen();
  receipt.innerHTML = receiptTemplate(kitchen, estimatePrice(kitchen, SITE));
}

function printReceipt() {
  renderReceipt();
  if (prefersReducedMotion) return;
  gsap.fromTo(receipt, { yPercent: -100 }, { yPercent: 0, duration: 1.2, ease: 'steps(16)' });
}

function renderControls() {
  $$('[data-layout]', layoutButtons).forEach((button) => {
    button.setAttribute('aria-pressed', button.dataset.layout === state.layoutId);
  });
  $$('[data-tier]', tierButtons).forEach((button) => {
    button.setAttribute('aria-pressed', button.dataset.tier === state.tierId);
  });
  $$('[data-option]', optionButtons).forEach((button) => {
    button.setAttribute('aria-pressed', state[button.dataset.option]);
  });
}

function update(changes) {
  Object.assign(state, changes);
  renderControls();
  plan.draw();
  printReceipt();
}

/** Also used by the quality levels section. */
export const setCalculatorTier = (tierId) => update({ tierId });

function sendEstimate(event) {
  if (!event.target.closest('#calcCta')) return;
  event.preventDefault();
  const kitchen = getKitchen();
  const { min, max } = estimatePrice(kitchen, SITE);
  const range = `${formatNumber(min)} تا ${formatNumber(max)} میلیون تومان`;
  const walls = kitchen.lengths.map((length) => formatNumber(length, 1)).join(' + ');
  const { layout, tier } = kitchen;

  attachEstimate({
    summary: `برآورد شما ضمیمه شد: آشپزخانه ${layout.name}، ${tier.name}، ${range}`,
    details: `آشپزخانه ${layout.name}، سطح ${tier.name}، طول دیوارها ${walls} متر، برآورد ${range}`,
  });
  setProjectType(SPACES[0].name);
  scrollToSection('#contact');
}

/** Calls `handler` with the value of the clicked button's data attribute. */
function onButtonClick(group, attribute, handler) {
  group.addEventListener('click', (event) => {
    const button = event.target.closest(`[data-${attribute}]`);
    if (button) handler(button.dataset[attribute]);
  });
}

export function initCalculator() {
  const buttonTemplate = (attribute) => (item) =>
    `<button type="button" data-${attribute}="${item.id}">${item.name}</button>`;
  layoutButtons.innerHTML = LAYOUTS.map(buttonTemplate('layout')).join('');
  tierButtons.innerHTML = TIERS.map(buttonTemplate('tier')).join('');

  renderControls();
  plan.draw();
  renderReceipt();

  onButtonClick(layoutButtons, 'layout', (layoutId) => update({ layoutId }));
  onButtonClick(tierButtons, 'tier', (tierId) => update({ tierId }));
  onButtonClick(optionButtons, 'option', (option) => update({ [option]: !state[option] }));
  receipt.addEventListener('click', sendEstimate);

  ScrollTrigger.create({
    trigger: '.printer',
    start: 'top 80%',
    once: true,
    onEnter: printReceipt,
  });
}
