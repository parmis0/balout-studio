import { $ } from '../lib/dom.js';
import { emit, on } from '../lib/events.js';
import { formatNumber } from '../../shared/format.js';
import { isSmallScreen, prefersReducedMotion } from '../lib/media.js';

/*
 * Loading screen: the growth rings of an oak. The rings follow the real download; when the kitchen is
 * ready the camera goes through the trunk and the rings open onto it. Phones do not wait for the 3D
 * version: there the rings open onto a picture of it. Nothing here delays the page.
 */
const COLORS = {
  background: '#15100c',
  ring: '#5f3d23',
  darkRing: '#a8683a',
  growing: '#f0cf8e',
  tip: '#fff3dc',
};
const FIRST_RADIUS = 74; // leaves room for the logo
const POINTS = 160; // per ring
const GROWING_RINGS = 3; // rings that grow at the same time
const DOWNLOAD_SHARE = 0.86; // the rest is unpacking and compiling shaders
const MAX_OPENING_TIME = 4000; // ms
const GROWING_TIME = 500; // ms the rings get on phones

const screen = $('#loader');
const content = $('#loaderIn');
const label = $('#loadPct');
const canvas = $('#rings');
const ctx = canvas.getContext('2d');

let width;
let height;
let maxRadius;
let rings = [];

let target = 0; // progress reported by the download
let shown = 0; // progress on screen, eased
let openTime = -1; // seconds since the kitchen was ready; -1 while loading
let shownAtOpen = 0;
let opening = 0; // 0 closed, 1 fully open
let lastFrame = 0;
let frameId = 0;
let finished = false;

const clamp01 = (value) => Math.min(1, Math.max(0, value));

/* ---------- geometry ---------- */

/** Neighbouring rings share the same knots, like real wood; each starts growing from another side. */
function createRing(radius, index) {
  const wobble = Math.min(1, 0.3 + radius / 420);
  const start = index * 2.4;
  const path = new Path2D();
  const points = [];
  const lengths = [0]; // path length up to each point
  for (let i = 0; i <= POINTS; i++) {
    const angle = start + (i / POINTS) * Math.PI * 2;
    const knots =
      0.034 * Math.sin(angle * 2 + 0.6) +
      0.022 * Math.sin(angle * 3 + 1 + index * 0.03) +
      0.011 * Math.sin(angle * 5 + index * 0.05) +
      0.0035 * Math.sin(angle * 9 + index * 0.2);
    const r = radius * (1 + wobble * knots);
    const x = Math.cos(angle) * r * 1.05;
    const y = Math.sin(angle) * r;
    if (i === 0) {
      path.moveTo(x, y);
    } else {
      path.lineTo(x, y);
      const [lastX, lastY] = points[i - 1];
      lengths.push(lengths[i - 1] + Math.hypot(x - lastX, y - lastY));
    }
    points.push([x, y]);
  }
  return { path, points, lengths, length: lengths[POINTS], radius, isDark: index % 5 === 2 };
}

function resize() {
  const pixelRatio = Math.min(devicePixelRatio || 1, 1.5);
  width = screen.clientWidth;
  height = screen.clientHeight;
  maxRadius = (Math.hypot(width, height) / 2) * 1.06;
  canvas.width = width * pixelRatio;
  canvas.height = height * pixelRatio;
  ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);

  // Good years and dry years: the gaps are never equal.
  rings = [];
  for (let radius = FIRST_RADIUS, i = 0; radius < maxRadius; i++) {
    rings.push(createRing(radius, i));
    radius += 6 + 5 * Math.abs(Math.sin(i * 1.7)) + (i % 5 === 3 ? 5 : 0) + radius * 0.014;
  }
}

function getPointAtLength({ points, lengths }, length) {
  const next = Math.max(
    1,
    lengths.findIndex((value) => value >= length),
  );
  const [x0, y0] = points[next - 1];
  const [x1, y1] = points[next];
  const t = (length - lengths[next - 1]) / (lengths[next] - lengths[next - 1]);
  return [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t];
}

/* ---------- drawing ---------- */

function drawRing(ring, growth) {
  const grown = 1 - (1 - growth) ** 2;
  ctx.lineWidth = ring.isDark ? 2.4 : 1.1;
  ctx.setLineDash(grown < 1 ? [ring.length * grown, ring.length] : []);
  ctx.globalAlpha = 1 - (0.45 * ring.radius) / maxRadius;
  ctx.strokeStyle = ring.isDark ? COLORS.darkRing : COLORS.ring;
  ctx.stroke(ring.path);
  if (growth === 1) return;

  // The living edge is still gold.
  ctx.globalAlpha = 1 - growth ** 2;
  ctx.strokeStyle = COLORS.growing;
  ctx.stroke(ring.path);

  const [x, y] = getPointAtLength(ring, ring.length * grown);
  ctx.globalAlpha = 1 - growth ** 3;
  ctx.fillStyle = COLORS.tip;
  ctx.beginPath();
  ctx.arc(x, y, 1.9, 0, Math.PI * 2);
  ctx.fill();
}

/** The heart of the trunk opens onto the kitchen behind the canvas. */
function drawHole() {
  const scale = (opening ** 1.7 * maxRadius * 1.25) / FIRST_RADIUS;
  const { path } = rings[0];
  ctx.save();
  ctx.translate(width / 2, height / 2);
  ctx.scale(scale, scale);
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fill(path);
  ctx.globalCompositeOperation = 'source-over';
  ctx.lineWidth = 2 / Math.max(scale, 0.01);
  ctx.globalAlpha = Math.max(0, 1 - opening * 1.15);
  ctx.strokeStyle = COLORS.growing;
  ctx.stroke(path);
  ctx.restore();
}

function draw() {
  ctx.fillStyle = COLORS.background;
  ctx.fillRect(0, 0, width, height);

  const zoom = 1 + opening ** 2 * 1.9;
  const grownRings = shown * (rings.length + GROWING_RINGS);
  ctx.save();
  ctx.translate(width / 2, height / 2);
  ctx.scale(zoom, zoom);
  ctx.lineCap = 'round';
  rings.forEach((ring, i) => {
    const growth = clamp01((grownRings - i) / GROWING_RINGS);
    if (growth > 0) drawRing(ring, growth);
  });
  ctx.restore();

  if (opening > 0) drawHole();
}

/* ---------- life cycle ---------- */

function finish() {
  finished = true;
  cancelAnimationFrame(frameId);
  removeEventListener('resize', resize);
  screen.style.display = 'none';
  canvas.width = canvas.height = 0; // free the memory
}

/** Its own clock, so a busy first frame of the 3D scene cannot skip the opening. */
function advanceOpening(deltaTime) {
  openTime += deltaTime;
  shown = shownAtOpen + (1 - shownAtOpen) * clamp01(openTime / 0.4);

  const t = clamp01((openTime - 0.25) / 1.45);
  opening = t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) ** 2;

  const fade = clamp01((openTime - 0.2) / 0.35);
  content.style.opacity = 1 - fade;
  content.style.transform = `scale(${1 + fade * 0.25})`;
}

function tick(now) {
  if (finished) return;
  const deltaTime = Math.min(0.1, (now - lastFrame) / 1000 || 0);
  lastFrame = now;

  if (openTime < 0) {
    shown += (target - shown) * Math.min(1, deltaTime * 5);
    if (target >= DOWNLOAD_SHARE && target < 0.97) target += deltaTime * 0.02;
  } else {
    advanceOpening(deltaTime);
    if (opening === 1) {
      finish();
      return;
    }
  }
  label.textContent = `${formatNumber(Math.round(shown * 100))}٪`;
  draw();
  frameId = requestAnimationFrame(tick);
}

function open() {
  emit('hero:open');
  if (prefersReducedMotion) {
    finish();
    return;
  }
  screen.style.background = 'none';
  screen.style.pointerEvents = 'none';
  shownAtOpen = shown;
  openTime = 0;
  setTimeout(finish, MAX_OPENING_TIME); // whatever happens, the kitchen is never left covered
}

function showError() {
  finished = true;
  screen.classList.add('err');
  label.textContent = 'مرورگر شما نمایش سه‌بعدی را پشتیبانی نمی‌کند.';
}

export function initLoader() {
  resize();
  addEventListener('resize', resize);
  frameId = requestAnimationFrame(tick);

  if (isSmallScreen()) {
    target = 1;
    const picture = $('#heroPicture');
    const grown = new Promise((resolve) => setTimeout(resolve, GROWING_TIME));
    Promise.all([picture.decode().catch(() => {}), grown]).then(open);
    return;
  }
  on('kitchen:progress', (progress) => {
    target = Math.max(target, Math.min(1, progress) * DOWNLOAD_SHARE);
  });
  on('kitchen:ready', open);
  on('kitchen:error', showError);
}
