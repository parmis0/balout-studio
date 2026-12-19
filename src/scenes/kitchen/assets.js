import * as THREE from 'three';
import { loadBitmap, loadPanorama } from '../shared/baked-light.js';
import { withGltfLoader } from '../shared/loaders.js';

const LIGHTMAPS = [
  'room',
  'floor',
  'furniture',
  'lower',
  'tall',
  'upper',
  'movers_closed',
  'movers',
];

const TYPICAL_SIZE = 1.2e6; // bytes, for servers that do not tell the size

const loadJson = async (url) => (await fetch(url)).json();

/** Cameras and openable parts, as exported from Blender. */
export async function loadSceneData(assets) {
  const [{ cameras }, { items }] = await Promise.all([
    loadJson(`${assets}3d/Kitchen_Cameras.json`),
    loadJson(`${assets}3d/Kitchen_Interactions.json`),
  ]);
  return { cameras: Object.fromEntries(cameras.map((camera) => [camera.name, camera])), items };
}

/* ---------- model ---------- */

async function download(url, onProgress) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  const total = Number(response.headers.get('content-length')) || 0;
  const chunks = [];
  let loaded = 0;
  const reader = response.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    loaded += value.length;
    onProgress({ loaded, total });
  }
  return new Blob(chunks).arrayBuffer();
}

/** The light model is a gzipped GLB, carried in the binary chunk of a tiny GLB. */
async function unpackGlb(packed) {
  const jsonLength = new DataView(packed).getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(packed, 20, jsonLength)));
  const binaryStart = 20 + jsonLength + 8;
  const gzipped = new Uint8Array(packed, binaryStart, json.buffers[0].byteLength);
  const stream = new Blob([gzipped]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).arrayBuffer();
}

/** `model`: { light, full } of config/models.js; `onProgress` gets the share that is downloaded, 0 to 1. */
export async function loadKitchenModel(model, onProgress) {
  const report = ({ loaded, total }) =>
    onProgress(total ? loaded / total : Math.min(0.95, loaded / TYPICAL_SIZE));
  try {
    const glb = await unpackGlb(await download(model.light, report));
    return await withGltfLoader((loader) => loader.parseAsync(glb.slice(0), ''));
  } catch (error) {
    console.warn('Light kitchen model unavailable, loading the full one.', error);
    return withGltfLoader((loader) => loader.loadAsync(model.full, report));
  }
}

/* ---------- baked light ---------- */

async function loadLightmap(path) {
  const texture = new THREE.Texture(await loadBitmap(path));
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.flipY = false;
  texture.channel = 1;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

/** A missing picture is not fatal: its surfaces just stay unlit by the bake. */
export async function loadBakedLight(assets, isSmall) {
  const folder = `${assets}3d/lm/`;
  const suffix = isSmall ? '-m' : '';
  const [panorama, ...textures] = await Promise.all([
    loadPanorama(`${folder}env${suffix}`).catch(() => null),
    ...LIGHTMAPS.map((name) => loadLightmap(`${folder}lm_${name}${suffix}`).catch(() => null)),
  ]);
  const lightmaps = Object.fromEntries(LIGHTMAPS.map((name, i) => [name, textures[i]]));
  return { panorama, lightmaps };
}
