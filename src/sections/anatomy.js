import { TIERS } from '../content.js';
import { CABINET_LAYERS } from '../data/cabinet-layers.js';
import { $ } from '../lib/dom.js';
import { emit, on } from '../lib/events.js';
import { prefersReducedMotion } from '../lib/media.js';
import { ScrollTrigger } from '../lib/motion.js';
import { formatNumber } from '../../shared/format.js';

/* The words of the exploded cabinet, and the scroll that pulls it apart. The scene is scenes/cabinet. */

const SCROLL_LENGTH = 4.6; // screens

const optionTemplate = (option, i) => `<div><dt>${TIERS[i].name}</dt><dd>${option}</dd></div>`;

const stepTemplate = ({ name, text, options }, i) => `
  <li>
    <h3><em>${formatNumber(i + 1)}</em>${name}</h3>
    <div class="as-body"><div>
      <p>${text}</p>
      <dl>${options.map(optionTemplate).join('')}</dl>
    </div></div>
  </li>`;

export function initAnatomy() {
  const section = $('#anatomy');
  $('#anaSteps').innerHTML = CABINET_LAYERS.map(stepTemplate).join('');

  if (prefersReducedMotion) {
    section.classList.add('static');
    return;
  }
  const trigger = ScrollTrigger.create({
    trigger: section,
    start: 'top top',
    end: () => `+=${innerHeight * SCROLL_LENGTH}`,
    pin: '.ana-pin',
    anticipatePin: 1,
    refreshPriority: 1,
    invalidateOnRefresh: true,
    onUpdate: ({ progress }) => emit('cabinet:progress', progress),
  });
  // A visitor can also arrive in the middle of it.
  on('cabinet:ready', () => emit('cabinet:progress', trigger.progress));
}
