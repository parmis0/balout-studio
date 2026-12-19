import * as THREE from 'three';
import { loadTexture } from '../shared/load-texture.js';

/* Surfaces of the sample door. Every finish says which door body it needs and what covers its front,
   back and edge (the edge is covered like the front unless stated otherwise). */

const PLAIN_BACK = '#f1eee8'; // white melamine

/** Photos of real veneer are tinted to the swatch: w1 has a strong grain, w5 a calmer one. */
const WOOD_PHOTOS = {
  '#d2b48f': 'w5',
  '#7a5a40': 'w5',
  '#c9a57a': 'w1',
  '#a7713f': 'w1',
  '#6e4a30': 'w5',
  '#3f2c20': 'w1',
};
const PHOTO_AVERAGE = { w1: '#a3805a', w5: '#a88974' };
/** Size of the door area a photo covers, in metres. */
const PHOTO_SIZE = { width: 0.42, height: 0.74 };

/* ---------- textures ---------- */

const textures = new Map();
let folder;

/** Must be called before any finish is made. */
export const setTextureFolder = (url) => {
  folder = url;
};

function loadOnce(file, prepare) {
  if (!textures.has(file)) {
    const job = loadTexture(`${folder}${file}.webp`).then((texture) => {
      texture.anisotropy = 8;
      prepare(texture);
      return texture;
    });
    textures.set(file, job);
  }
  return textures.get(file);
}

/** UVs of the door are in metres; the photo is centred on it. */
function fitPhoto(texture) {
  const { width, height } = PHOTO_SIZE;
  texture.wrapS = texture.wrapT = THREE.MirroredRepeatWrapping;
  texture.repeat.set(1 / width, 1 / height);
  texture.offset.set(0.5 - 0.5 / width, 0.5 - 0.5 / height);
}

/** Baked ambient occlusion of a door body. */
export const loadOcclusion = (body) =>
  loadOnce(`ao_${body}`, (texture) => {
    texture.channel = 1;
    // Smaller mip levels would bleed the black gaps of the atlas onto the edges.
    texture.generateMipmaps = false;
    texture.minFilter = THREE.LinearFilter;
  });

/* ---------- materials ---------- */

export const createPaint = (color, options) =>
  new THREE.MeshPhysicalMaterial({ color, roughness: 0.55, ...options });

async function createWood(tone, options) {
  const photo = WOOD_PHOTOS[tone] ?? 'w1';
  const [map, normalMap] = await Promise.all([
    loadOnce(photo, (texture) => {
      texture.colorSpace = THREE.SRGBColorSpace;
      fitPhoto(texture);
    }),
    loadOnce(`${photo}_n`, fitPhoto),
  ]);
  const goal = new THREE.Color(tone);
  const average = new THREE.Color(PHOTO_AVERAGE[photo]);
  const tint = new THREE.Color(goal.r / average.r, goal.g / average.g, goal.b / average.b);
  return new THREE.MeshPhysicalMaterial({ map, normalMap, color: tint, ...options });
}

const createPrintedWood = (tone) =>
  createWood(tone, { normalScale: new THREE.Vector2(0.25, -0.25), roughness: 0.55 });

const createVeneer = (tone) =>
  createWood(tone, {
    normalScale: new THREE.Vector2(1.1, -1.1),
    roughness: 0.46,
    clearcoat: 0.22,
    clearcoatRoughness: 0.38,
  });

/* ---------- finishes, by material id of data/materials.js ---------- */

/** Bodies in the GLB: A has sharp edges, B rounded ones, C is routed like a frame. */
export const FINISHES = {
  /** The same paper on both sides and a separate PVC edge band. */
  async melamine({ color, wood }) {
    const face = wood ? await createPrintedWood(wood) : createPaint(color, { roughness: 0.6 });
    const bandColor = new THREE.Color(wood ?? color).multiplyScalar(0.9);
    return {
      body: 'A',
      front: face,
      back: face,
      edge: createPaint(bandColor, { roughness: 0.42 }),
    };
  },

  /** Only the face is glossy. */
  async acrylic({ color }) {
    return {
      body: 'A',
      front: createPaint(color, { roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.015 }),
      back: createPaint(PLAIN_BACK),
      edge: createPaint(color, { roughness: 0.14, clearcoat: 0.6 }),
    };
  },

  /** Foil pulled over a routed board. */
  async membrane({ color }) {
    return {
      body: 'C',
      front: createPaint(color, { roughness: 0.4, clearcoat: 0.12, clearcoatRoughness: 0.5 }),
      back: createPaint(PLAIN_BACK),
    };
  },

  /** Paint on every face. */
  async lacquer({ color, glossy, shaker }) {
    const paint = createPaint(
      color,
      glossy ? { roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.04 } : { roughness: 0.5 },
    );
    return { body: shaker ? 'C' : 'B', front: paint, back: paint };
  },

  async veneer({ wood }) {
    const face = await createVeneer(wood);
    return { body: 'A', front: face, back: face };
  },
};
