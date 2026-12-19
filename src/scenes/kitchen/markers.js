import { iconSvg } from '../../data/icons.js';
import { KITCHEN_PARTS } from '../../data/kitchen-parts.js';

const markerTemplate = ({ id, name }, i) => `
  <button class="mk off" type="button" data-index="${i}" style="--i:${i}" aria-label="${name}: رفتن به این بخش و باز کردن">
    <i class="ring"></i><i class="ring r2"></i><b>${iconSvg(id)}</b><span class="tip">${name}</span>
  </button>`;

/** HTML buttons that stick to points in the 3D kitchen, see marker-tracker.js. */
export class Markers {
  #elements;

  constructor(container, onSelect) {
    container.innerHTML = KITCHEN_PARTS.map(markerTemplate).join('');
    this.#elements = [...container.children];
    container.addEventListener('click', (event) => {
      const marker = event.target.closest('[data-index]');
      if (marker) onSelect(Number(marker.dataset.index));
    });
  }

  setActive(index) {
    this.#elements.forEach((el, i) => el.classList.toggle('active', i === index));
  }

  /** `places`: one { left, top, isOff, isBehind, isFlipped } per part, in CSS pixels. */
  place(places) {
    places.forEach(({ left, top, isOff, isBehind, isFlipped }, i) => {
      const el = this.#elements[i];
      el.style.translate = `${left}px ${top}px`;
      el.classList.toggle('off', isOff);
      el.classList.toggle('behind', isBehind);
      el.classList.toggle('flip', isFlipped);
    });
  }
}
