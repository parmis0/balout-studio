import { el } from './el.js';

const SHOWN_FOR = 2600;

/** A short confirmation at the bottom of the window. */
export function createToast() {
  const view = el('p', { class: 'toast', role: 'status' });
  let timer;
  return {
    view,
    show(text) {
      clearTimeout(timer);
      view.textContent = text;
      view.classList.add('is-shown');
      timer = setTimeout(() => view.classList.remove('is-shown'), SHOWN_FOR);
    },
  };
}
