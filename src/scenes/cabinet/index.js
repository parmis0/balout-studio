import { MODELS } from '../../config/models.js';
import { CABINET_LAYERS } from '../../data/cabinet-layers.js';
import { $, $$ } from '../../lib/dom.js';
import { emit, on } from '../../lib/events.js';
import { isSmallScreen, prefersReducedMotion } from '../../lib/media.js';
import { whenNear } from '../../lib/when-near.js';
import { runScene } from '../shared/run-scene.js';

/* The page's side of the exploded cabinet: its steps, progress bar and name tag. */

const canvas = $('#cab');

const getView = () => ({
  width: canvas.clientWidth,
  height: canvas.clientHeight,
  pixelRatio: Math.min(devicePixelRatio, 2),
  isSmall: isSmallScreen(),
  reducedMotion: prefersReducedMotion,
});

/** Name tag that follows the current layer on the canvas. */
function createTag() {
  const tag = document.createElement('div');
  tag.className = 'ana-tag';
  tag.setAttribute('aria-hidden', 'true');
  canvas.after(tag);
  return tag;
}

/** Nothing is downloaded until the section is near. */
export function initCabinet() {
  const steps = $$('#anaSteps li');
  const bar = $('#anaBar');
  const tag = createTag();

  const receivers = {
    step(index) {
      steps.forEach((step, i) => step.classList.toggle('on', i === index));
      tag.classList.toggle('show', index >= 0 && canvas.classList.contains('ready'));
      if (index >= 0) tag.textContent = CABINET_LAYERS[index].name;
    },
    bar(progress) {
      bar.style.transform = `scaleX(${progress})`;
    },
    tag({ left, top }) {
      tag.classList.add('show');
      tag.style.transform = `translate(${left}px,${canvas.offsetTop + top}px)`;
    },
    ready() {
      canvas.classList.add('ready');
    },
    error() {
      canvas.style.visibility = 'hidden';
    },
  };

  whenNear($('#anatomy'), '100% 0px', () => {
    const send = runScene('cabinet', {
      canvas,
      getView,
      models: { model: MODELS.cabinet },
      receive: (name, detail) => receivers[name](detail),
    });
    on('cabinet:progress', (progress) => send('progress', progress));
    emit('cabinet:ready');
    new ResizeObserver(() => send('resize', getView())).observe(canvas);
    new IntersectionObserver((entries) => send('visible', entries.at(-1).isIntersecting), {
      rootMargin: '100px',
    }).observe(canvas);
  });
}
