import { formatNumber } from '../../shared/format.js';

const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';
const isReduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Moves something that was just drawn; most movement is in admin.css. */
export function play(node, keyframes, options) {
  if (!isReduced()) node?.animate(keyframes, { duration: 420, easing: EASE, ...options });
}

export const rise = (node, delay = 0) =>
  play(node, [{ opacity: 0, transform: 'translateY(14px)' }, {}], { delay, fill: 'backwards' });

/** Counts from the number that is shown to `value`. */
export function countTo(node, value) {
  const from = Number(node.dataset.value ?? 0);
  node.dataset.value = value;
  if (from === value || isReduced() || document.hidden) {
    node.textContent = formatNumber(value);
    return;
  }
  const start = performance.now();
  const step = (now) => {
    // Something newer is counting.
    if (Number(node.dataset.value) !== value) return;
    const share = Math.min(Math.max((now - start) / 700, 0), 1);
    node.textContent = formatNumber(from + (value - from) * (1 - (1 - share) ** 3));
    if (share < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

/** Changes the page; browsers that can, move the parts to their new places. */
export function morph(change) {
  if (!document.startViewTransition || isReduced()) {
    change();
    return;
  }
  const transition = document.startViewTransition(change);
  // Skipped when the next one starts early; the change itself is still made.
  transition.ready.catch(() => {});
}
