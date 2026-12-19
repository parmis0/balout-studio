import * as THREE from 'three';
import { loadBitmap, loadPanorama } from '../shared/baked-light.js';
import { withGltfLoader } from '../shared/loaders.js';

/** `movers` lights the open doors and drawers, so it can come after the start. */
const LIGHTMAPS = ['room', 'floor', 'furniture', 'lower', 'tall', 'upper', 'movers_closed'];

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

/** The light model is a gzipped GLB, carried in the binary chunk of a tiny GLB. */
async function unpackGlb(packed) {
  const jsonLength = new DataView(packed).getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(packed, 20, jsonLength)));
  const binaryStart = 20 + jsonLength + 8;
  const gzipped = new Uint8Array(packed, binaryStart, json.buffers[0].byteLength);
  const stream = new Blob([gzipped]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).arrayBuffer();
}

/** @param {Promise<ArrayBuffer>} packed */
const parsePacked = (packed) => {
  const unpacked = packed.then(unpackGlb);
  return withGltfLoader(async (loader) => loader.parseAsync((await unpacked).slice(0), ''));
};

/**
 * @param {Promise<ArrayBuffer | null>} light the light model, downloaded by the page
 * @param {string} full address of the fallback
 */
export async function loadKitchenModel(light, full) {
  try {
    return await parsePacked(light);
  } catch (error) {
    console.warn('Light kitchen model unavailable, loading the full one.', error);
    return withGltfLoader((loader) => loader.loadAsync(full));
  }
}

/**
 * Puts what closed doors hide into the kitchen. Its meshes carry the names of their places, which the
 * kitchen already has, empty. They stay invisible until the returned function is called.
 *
 * @param {Promise<ArrayBuffer | null>} inside
 */
export async function addInside(inside, kitchen) {
  const { scene } = await parsePacked(inside);
  const places = new Map();
  kitchen.traverse((node) => places.set(node.name, node));
  const added = scene.children.filter(({ name }) => places.has(name) && !places.get(name).isMesh);
  added.forEach((node) => {
    node.visible = false;
    places.get(node.name).add(node);
  });
  return { added, show: () => added.forEach((node) => (node.visible = true)) };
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

/**
 * Every screen starts with tiny lightmaps, see completeLightmaps().
 * A missing picture is not fatal: its surfaces just stay unlit by the bake.
 */
export async function loadBakedLight(assets, isSmall) {
  const folder = `${assets}3d/lm/`;
  const [panorama, ...textures] = await Promise.all([
    loadPanorama(`${folder}env${isSmall ? '-m' : ''}`).catch(() => null),
    ...LIGHTMAPS.map((name) => loadLightmap(`${folder}lm_${name}-s`).catch(() => null)),
  ]);
  const lightmaps = Object.fromEntries(LIGHTMAPS.map((name, i) => [name, textures[i]]));
  lightmaps.movers = lightmaps.movers_closed?.clone() ?? null;
  return { panorama, lightmaps };
}

/** Swaps the tiny lightmaps for sharp ones, one by one, and adds the light of the open doors. */
export async function completeLightmaps(assets, lightmaps, isSmall, onChange) {
  const suffix = isSmall ? '-m' : '';
  for (const name of ['movers', ...LIGHTMAPS]) {
    const texture = lightmaps[name];
    if (!texture) continue;
    try {
      const image = await loadBitmap(`${assets}3d/lm/lm_${name}${suffix}`);
      texture.dispose(); // the graphics card keeps a fixed size per texture
      texture.source = new THREE.TextureSource(image); // a clone shares its source
      texture.needsUpdate = true;
      onChange(texture);
    } catch (error) {
      console.warn('The tiny lightmap stays.', error);
    }
  }
}
