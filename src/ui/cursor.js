import { $, $$ } from '../lib/dom.js';
import { hasFinePointer, prefersReducedMotion } from '../lib/media.js';
import { gsap } from '../lib/motion.js';

const CLICKABLE = 'a,button,input:not([type=range]),select,textarea,summary,label,[role=button]';
const TEXT_FIELD = 'input:not([type=range]):not([type=checkbox]):not([type=radio]),textarea';
const DARK_AREAS = '.hero,.foot,.panel,.lightbox,.top:not(.solid),.ba,.shot';
const CORNERS = [
  [-1, -1],
  [1, -1],
  [1, 1],
  [-1, 1],
];

/**
 * A drafting cross with four corner marks. The marks clamp onto whatever can be clicked, turn into a
 * diamond over an openable cabinet in the 3D kitchen, and stretch sideways over draggable things.
 */
export function initCursor() {
  if (!hasFinePointer || prefersReducedMotion) return;

  const cursor = $('[data-cursor]');
  const cross = $('.c-x', cursor);
  const marks = $$('i', cursor);
  const kitchenCanvas = $('#gl');

  const pointer = { x: 0, y: 0 };
  const frame = { x: 0, y: 0, width: 26, height: 26, angle: 0 };
  let target = null;
  let clickable = null;
  let pressed = false;
  let inside = false;

  document.documentElement.classList.add('has-cursor');

  addEventListener(
    'pointermove',
    (event) => {
      pointer.x = event.clientX;
      pointer.y = event.clientY;
      if (inside) return;
      inside = true;
      frame.x = pointer.x;
      frame.y = pointer.y;
      cursor.classList.add('on');
    },
    { passive: true },
  );
  document.documentElement.addEventListener('pointerleave', () => {
    inside = false;
    cursor.classList.remove('on');
  });
  addEventListener('pointerdown', () => (pressed = true));
  addEventListener('pointerup', () => (pressed = false));
  addEventListener('pointercancel', () => (pressed = false));

  document.addEventListener('pointerover', (event) => {
    target = event.target;
    clickable = target.closest(CLICKABLE);
    cursor.classList.toggle('text', !!target.closest(TEXT_FIELD));
    cursor.classList.toggle('dark', !!target.closest(DARK_AREAS));
  });

  /** Where the four marks want to be right now. */
  const getGoal = () => {
    const goal = { x: pointer.x, y: pointer.y, width: 26, height: 26, angle: 0, snapped: false };
    if (clickable?.isConnected) {
      const box = clickable.getBoundingClientRect();
      if (box.width && box.width < 460 && box.height < 130) {
        goal.x = box.left + box.width / 2;
        goal.y = box.top + box.height / 2;
        goal.width = box.width + 12;
        goal.height = box.height + 12;
        goal.snapped = true;
      } else {
        goal.width = goal.height = 52;
      }
    } else if (target === kitchenCanvas) {
      if (kitchenCanvas.style.cursor === 'pointer') {
        goal.width = goal.height = 46;
        goal.angle = 45;
      }
    } else if (target?.closest('[data-drag]')) {
      goal.width = 74;
    }
    if (pressed) {
      goal.width *= goal.snapped ? 0.95 : 0.7;
      goal.height *= goal.snapped ? 0.9 : 0.7;
    }
    return goal;
  };

  gsap.ticker.add((time, deltaTime) => {
    if (!inside) return;
    const goal = getGoal();
    const ease = 1 - Math.exp(-deltaTime / (goal.snapped ? 75 : 55));
    for (const key of Object.keys(frame)) frame[key] += (goal[key] - frame[key]) * ease;

    const radians = (frame.angle * Math.PI) / 180;
    const cos = Math.cos(radians);
    const sin = Math.sin(radians);
    marks.forEach((mark, i) => {
      const x = (CORNERS[i][0] * frame.width) / 2;
      const y = (CORNERS[i][1] * frame.height) / 2;
      const left = frame.x + x * cos - y * sin;
      const top = frame.y + x * sin + y * cos;
      mark.style.transform = `translate(${left}px,${top}px) rotate(${frame.angle + i * 90}deg)`;
    });
    cross.style.transform = `translate(${pointer.x}px,${pointer.y}px)`;
    cursor.classList.toggle('snap', goal.snapped);
  });
}
