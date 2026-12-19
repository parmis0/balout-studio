import { formatNumber } from '../../../shared/format.js';

/* Floor plan of the calculator. Metres become SVG units; the cabinets are drawn in a mirrored group,
   so the plan grows from right to left like the page. */

const WIDTH = 620;
const HEIGHT = 420;
const SCALE = 64; // units per metre
const ORIGIN = 60; // the corner of the first two walls
const DEPTH = 0.6 * SCALE; // of a base cabinet
const ISLAND_GAP = 1.15 * SCALE; // walkway between the walls and the island
const GRID = SCALE / 2; // half a metre

/** Shortest and longest length in metres, per handle. */
const LIMITS = [
  [1.2, 8],
  [1.2, 5.4],
  [1.2, 5.4],
];
const ISLAND_LIMITS = [1, 3.2];

const mirrorX = (x) => WIDTH - x;

function gridTemplate() {
  let lines = '';
  const lineTemplate = (i, coordinates) =>
    `<line class="grid${i % 2 ? '' : ' m'}" ${coordinates}/>`;
  for (let i = 0; i * GRID <= WIDTH; i++) {
    const x = WIDTH - i * GRID;
    lines += lineTemplate(i, `x1="${x}" y1="0" x2="${x}" y2="${HEIGHT}"`);
  }
  for (let i = 0; i * GRID <= HEIGHT; i++) {
    const y = i * GRID;
    lines += lineTemplate(i, `x1="0" y1="${y}" x2="${WIDTH}" y2="${y}"`);
  }
  return lines;
}

const cabinetTemplate = (x, y, width, height, className = 'cab') =>
  `<rect class="${className}" x="${x}" y="${y}" width="${width}" height="${height}"/>`;

const handleTemplate = (index, x, y) => `
  <circle class="hdl-ring" cx="${x}" cy="${y}" r="9"/>
  <circle class="hit" data-handle="${index}" cx="${x}" cy="${y}" r="24"/>
  <circle class="hdl" data-handle="${index}" cx="${x}" cy="${y}" r="10"/>`;

const metres = (length) => `${formatNumber(length, 1)} متر`;

/** A dimension line; the label is returned apart because text must not be mirrored. */
function horizontalDimension(x1, x2, y, length, labelOffset = -8) {
  return {
    line: `<path class="dim" d="M${x1} ${y}H${x2}M${x1} ${y - 6}V${y + 6}M${x2} ${y - 6}V${y + 6}"/>`,
    label: `<text class="dim-t" x="${mirrorX((x1 + x2) / 2)}" y="${y}" dy="${labelOffset}">${metres(length)}</text>`,
  };
}

function verticalDimension(x, y1, y2, length, labelOffset = -8) {
  const labelX = mirrorX(x);
  const labelY = (y1 + y2) / 2;
  return {
    line: `<path class="dim" d="M${x} ${y1}V${y2}M${x - 6} ${y1}H${x + 6}M${x - 6} ${y2}H${x + 6}"/>`,
    label: `<text class="dim-t" x="${labelX}" y="${labelY}" transform="rotate(90 ${labelX} ${labelY})" dy="${labelOffset}">${metres(length)}</text>`,
  };
}

/** Sizes in SVG units. A kitchen has one to three walls, or two walls and an island. */
function getGeometry({ layout, lengths }) {
  const [first, second, third] = lengths.map((length) => length * SCALE);
  return {
    top: first,
    side: second ?? 0,
    farSide: layout.hasIsland ? 0 : (third ?? 0),
    island: layout.hasIsland
      ? { x: ORIGIN + DEPTH + SCALE, y: ORIGIN + DEPTH + ISLAND_GAP, width: third }
      : null,
  };
}

function planTemplate(kitchen) {
  const { lengths, withUpper } = kitchen;
  const { top, side, farSide, island } = getGeometry(kitchen);
  const right = ORIGIN + top;
  const wall = ORIGIN - 4;

  const walls = [
    `<path class="wall" d="M${right + 3} ${wall}H${wall}V${ORIGIN + Math.max(side, 50)}"/>`,
  ];
  const cabinets = [cabinetTemplate(ORIGIN, ORIGIN, top, DEPTH)];
  const dimensions = [horizontalDimension(ORIGIN, right, ORIGIN - 22, lengths[0])];
  const handles = [handleTemplate(0, right, ORIGIN + DEPTH / 2)];
  let islandLabel = '';

  if (withUpper) {
    cabinets.push(cabinetTemplate(ORIGIN + 3, ORIGIN + 3, top - 6, DEPTH * 0.55, 'upper'));
  }
  if (side) {
    const end = ORIGIN + side;
    cabinets.push(cabinetTemplate(ORIGIN, ORIGIN + DEPTH, DEPTH, side - DEPTH));
    dimensions.push(verticalDimension(ORIGIN - 24, ORIGIN, end, lengths[1]));
    handles.push(handleTemplate(1, ORIGIN + DEPTH / 2, end));
  }
  if (farSide) {
    const end = ORIGIN + farSide;
    walls.push(`<path class="wall" d="M${right + 4} ${wall}V${end}"/>`);
    cabinets.push(cabinetTemplate(right - DEPTH, ORIGIN + DEPTH, DEPTH, farSide - DEPTH));
    dimensions.push(verticalDimension(right + 26, ORIGIN, end, lengths[2], 20));
    handles.push(handleTemplate(2, right - DEPTH / 2, end));
  }
  if (island) {
    const { x, y, width } = island;
    const depth = DEPTH * 1.4;
    cabinets.push(cabinetTemplate(x, y, width, depth, 'cab isl'));
    dimensions.push(horizontalDimension(x, x + width, y + depth + 18, lengths[2], 18));
    handles.push(handleTemplate(2, x + width, y + depth / 2));
    islandLabel = `<text class="lbl" x="${mirrorX(x + width / 2)}" y="${y + DEPTH * 0.8}">جزیره</text>`;
  }

  return `
    ${gridTemplate()}
    <g transform="matrix(-1 0 0 1 ${WIDTH} 0)">
      ${[...walls, ...cabinets, ...dimensions.map(({ line }) => line), ...handles].join('')}
    </g>
    ${dimensions.map(({ label }) => label).join('')}
    ${islandLabel}`;
}

/** Pointer position -> length of the wall that belongs to the dragged handle, in metres. */
function getDraggedLength(point, handle, kitchen) {
  const { island } = getGeometry(kitchen);
  const isIsland = handle === 2 && island;
  let length;
  if (handle === 0) length = (mirrorX(point.x) - ORIGIN) / SCALE;
  else if (isIsland) length = (mirrorX(point.x) - island.x) / SCALE;
  else length = (point.y - ORIGIN) / SCALE;

  const [min, max] = isIsland ? ISLAND_LIMITS : LIMITS[handle];
  return Math.round(Math.min(max, Math.max(min, length)) * 10) / 10;
}

export function createPlan(svg, { getKitchen, onResize, onResizeEnd }) {
  let activeHandle = null;

  const draw = () => {
    svg.innerHTML = planTemplate(getKitchen());
    svg.querySelector(`.hdl[data-handle="${activeHandle}"]`)?.classList.add('drag');
  };

  const toSvgPoint = ({ clientX, clientY }) =>
    new DOMPoint(clientX, clientY).matrixTransform(svg.getScreenCTM().inverse());

  const stopDragging = () => {
    if (activeHandle === null) return;
    activeHandle = null;
    draw();
    onResizeEnd();
  };

  svg.addEventListener('pointerdown', (event) => {
    const handle = event.target.closest('[data-handle]');
    if (!handle) return;
    event.preventDefault();
    activeHandle = Number(handle.dataset.handle);
    svg.setPointerCapture(event.pointerId);
  });
  svg.addEventListener('pointermove', (event) => {
    if (activeHandle === null) return;
    onResize(activeHandle, getDraggedLength(toSvgPoint(event), activeHandle, getKitchen()));
    draw();
  });
  svg.addEventListener('pointerup', stopDragging);
  svg.addEventListener('pointercancel', stopDragging);

  return { draw };
}
