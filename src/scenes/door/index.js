import { MODELS } from '../../config/models.js';
import { $ } from '../../lib/dom.js';
import { emit, on } from '../../lib/events.js';
import { prefersReducedMotion } from '../../lib/media.js';
import { whenNear } from '../../lib/when-near.js';
import { runScene } from '../shared/run-scene.js';

/* The page's side of the sample door in the materials section: pointer, finish and view. */

const TURN_PER_PIXEL = 0.01;

const canvas = $('#doorGl');
const stage = canvas.parentElement;

const getView = () => ({
  width: canvas.clientWidth,
  height: canvas.clientHeight,
  pixelRatio: Math.min(devicePixelRatio, 2),
  reducedMotion: prefersReducedMotion,
});

function connect(send) {
  let userTurn = 0;
  let drag = null;

  stage.addEventListener('pointermove', (event) => {
    const box = stage.getBoundingClientRect();
    if (drag) {
      userTurn = drag.turn + (event.clientX - drag.x) * TURN_PER_PIXEL;
      send('turn', userTurn);
    }
    // From the middle of the stage, -0.5 to 0.5.
    send('pointer', {
      x: (event.clientX - box.left) / box.width - 0.5,
      y: (event.clientY - box.top) / box.height - 0.5,
    });
  });
  stage.addEventListener('pointerdown', (event) => {
    if (event.target.closest('button')) return;
    drag = { x: event.clientX, turn: userTurn };
    stage.setPointerCapture(event.pointerId);
    send('hold', true);
  });
  const stopDragging = () => {
    drag = null;
    send('hold', false);
  };
  stage.addEventListener('pointerup', stopDragging);
  stage.addEventListener('pointercancel', stopDragging);
  stage.addEventListener('pointerleave', () => send('pointer', { x: 0, y: 0 }));

  on('door:set', (finish) => send('finish', finish));
  on('door:view', (name) => {
    userTurn = 0;
    send('pose', name);
  });
  new ResizeObserver(() => send('resize', getView())).observe(canvas);
  new IntersectionObserver((entries) => send('visible', entries.at(-1).isIntersecting)).observe(
    canvas,
  );
}

/** Nothing is downloaded until the section is near. */
export function initDoor() {
  whenNear(stage, '150% 0px', () => {
    const receive = () => canvas.classList.add('ready'); // the only message of this scene
    connect(runScene('door', { canvas, getView, models: { model: MODELS.door }, receive }));
    emit('door:ready');
  });
}
