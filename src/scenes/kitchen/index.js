import { MODELS } from '../../config/models.js';
import { $ } from '../../lib/dom.js';
import { emit, on } from '../../lib/events.js';
import { hasFinePointer, isSmallScreen, prefersReducedMotion } from '../../lib/media.js';
import { runScene } from '../shared/run-scene.js';
import { Markers } from './markers.js';

/* The page's side of the 3D kitchen: it starts the engine and passes messages on. The rest of the page
   hears about everything through the kitchen:* events. */

const CLICK_TOLERANCE = 6; // px
const HOVER_INTERVAL = 80; // ms
const REQUESTS = ['go-next', 'go-previous', 'go-back', 'toggle-tour', 'toggle-all'];

const hero = $('#hero');
const canvas = $('#gl');
let markers;
let send; // passes a message to the engine
let isFocused = false;

const getView = () => ({
  width: innerWidth,
  height: hero.clientHeight,
  isSmall: isSmallScreen(),
  isFlat: innerHeight <= 500,
  reducedMotion: prefersReducedMotion,
  pixelRatio: Math.min(devicePixelRatio, isSmallScreen() ? 1.5 : 2),
  stillPixelRatio: Math.min(devicePixelRatio, 2), // a picture that stays may take longer to draw
});

/* ---------- input ---------- */

/** Position on the canvas, 0 to 1 from the top left. */
function getPoint({ clientX, clientY }) {
  const box = canvas.getBoundingClientRect();
  return { x: (clientX - box.left) / box.width, y: (clientY - box.top) / box.height };
}

function initInput() {
  let pressed = null;
  canvas.addEventListener('pointerdown', (event) => {
    pressed = { x: event.clientX, y: event.clientY };
  });
  canvas.addEventListener('pointerup', (event) => {
    if (!pressed) return;
    const moved = Math.hypot(event.clientX - pressed.x, event.clientY - pressed.y);
    if (moved <= CLICK_TOLERANCE) send('press', getPoint(event));
  });

  if (hasFinePointer) {
    let lastHover = 0;
    canvas.addEventListener('pointermove', (event) => {
      const now = performance.now();
      if (now - lastHover < HOVER_INTERVAL) return;
      lastHover = now;
      send('hover', getPoint(event));
    });
  }
  hero.addEventListener('pointermove', (event) => {
    send('look', {
      x: event.clientX / innerWidth - 0.5,
      y: event.clientY / hero.clientHeight - 0.5,
    });
  });

  addEventListener('keydown', ({ key }) => {
    if (!isFocused) return;
    if (key === 'Escape') send('kitchen:go-back');
    if (key === 'ArrowLeft') send('kitchen:go-next'); // right-to-left: left is forward
    if (key === 'ArrowRight') send('kitchen:go-previous');
  });

  addEventListener('resize', () => send('resize', getView()));
  new IntersectionObserver(([entry]) => send('visible', entry.isIntersecting)).observe(hero);

  REQUESTS.forEach((request) => on(`kitchen:${request}`, () => send(`kitchen:${request}`)));
  on('kitchen:focus', (index) => {
    isFocused = true;
    markers.setActive(index);
  });
  on('kitchen:overview', () => {
    isFocused = false;
    markers.setActive(-1);
  });
}

/* ---------- start ---------- */

function receive(name, detail) {
  if (name === 'markers') markers.place(detail);
  else if (name === 'hover') canvas.style.cursor = detail ? 'pointer' : '';
  else emit(name, detail);
}

/**
 * Reads a GLB and tells how much of it has arrived, 0 to 1. The size comes from the file's own header,
 * because servers leave it out of the response when they compress.
 */
async function readGlb(response, onProgress) {
  const reader = response.body.getReader();
  const chunks = [];
  let received = 0;
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (chunks.length === 0 && value.length >= 12) {
      size = new DataView(value.buffer, value.byteOffset).getUint32(8, true);
    }
    chunks.push(value);
    received += value.length;
    if (size) onProgress(Math.min(1, received / size));
  }
  return new Blob(chunks).arrayBuffer();
}

/** The page downloads the model itself, so that does not wait for the engine to arrive. */
async function download(url, onProgress = () => {}) {
  try {
    const response = await fetch(url, { priority: 'low' });
    if (!response.ok) throw new Error(`${url}: ${response.status}`);
    return await readGlb(response, onProgress);
  } catch (error) {
    console.warn('Kitchen model unavailable.', error);
    return null; // the engine then loads the full one, or leaves the cabinets empty
  }
}

/** Downloads the 3D kitchen and brings it to life on the hero's canvas. */
export function startKitchen() {
  markers = new Markers($('#markers'), (index) => send('select', index));
  const { light, full } = isSmallScreen() ? MODELS.kitchen.mobile : MODELS.kitchen.desktop;
  const onFail = (error) => {
    console.error(error);
    emit('kitchen:failed');
  };
  send = runScene('kitchen', { canvas, getView, models: { full }, receive, onFail });
  const onProgress = (value) => emit('kitchen:progress', { part: 'model', value });
  download(light, onProgress).then((model) => send('model', model));
  on('kitchen:ready', async () => send('inside', await download(MODELS.kitchen.inside)));
  initInput();
}
