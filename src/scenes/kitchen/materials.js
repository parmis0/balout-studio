import * as THREE from 'three';
import { applyBakedLight } from '../shared/baked-light.js';

const REFLECTION_GAIN = 0.9;

/** Opacity of the glass that is swapped, by material name. */
const GLASS_OPACITY = { M_Glass_Display_Light_Bronze: 0.14, M_Glass_Shelf: 0.22 };

/** Returns the cached value of `key`, creating it on first use. */
function cached(cache, key, create) {
  if (!cache.has(key)) cache.set(key, create());
  return cache.get(key);
}

/**
 * Door panes and glass shelves: plain alpha-blended glass instead of transmission, so the glassware
 * behind them (itself transmissive, and so missing from the transmission buffer) shows through.
 */
const createGlass = (source) =>
  new THREE.MeshPhysicalMaterial({
    name: `${source.name}_alpha`,
    color: source.color.clone(),
    roughness: 0.03,
    metalness: 0,
    ior: 1.5,
    transparent: true,
    opacity: GLASS_OPACITY[source.name],
    depthWrite: false,
    side: THREE.DoubleSide,
    specularIntensity: 1,
    envMapIntensity: 1.4,
  });

/**
 * Mugs inside a wall cabinet: the glossy clear-coat mirrored the whole kitchen, which no closed
 * cabinet would show. A satin glaze reads as ceramic instead.
 */
function createMugGlaze(source) {
  const glaze = source.clone();
  glaze.roughness = 0.38;
  glaze.clearcoat = 0.25;
  glaze.clearcoatRoughness = 0.35;
  glaze.envMapIntensity = 0.45;
  return glaze;
}

function findMover(mesh, moverNames) {
  for (let node = mesh; node; node = node.parent) if (moverNames.has(node.name)) return node.name;
  return null;
}

/**
 * Gives the meshes of the kitchen their final materials, part by part: call `prepare(root)` for each.
 * Collects the blend uniforms per moving part, the invisible click boxes and the solid meshes.
 */
export function createKitchenMaterials({ lightmaps, moverNames }) {
  const sources = new Map(); // a later part names the materials it shares with an earlier one
  const glass = new Map();
  const baked = new Map();
  const blendByMover = new Map(); // moving part -> { value } between its closed and open bake
  const hitboxes = [];
  const solids = [];
  let mugGlaze = null;

  const bake = (material, atlas, mover) =>
    cached(baked, `${material.uuid}/${atlas}/${mover}`, () =>
      applyBakedLight(material.clone(), {
        map: lightmaps[atlas],
        closedMap: mover && lightmaps.movers_closed,
        mix: mover && cached(blendByMover, mover, () => ({ value: 0 })),
        reflectionGain: REFLECTION_GAIN,
      }),
    );

  function prepareMesh(node) {
    const { name } = node.material;
    const material = cached(sources, name, () => node.material);
    node.material = material;

    if (material.name === 'M_Hitbox_Invisible') {
      material.visible = false;
      hitboxes.push(node);
      return;
    }
    if (GLASS_OPACITY[material.name]) {
      node.material = cached(glass, material.name, () => createGlass(material));
      return;
    }

    const atlas = node.userData.lm;
    if (lightmaps[atlas]) {
      const canBlend = atlas === 'movers' && lightmaps.movers_closed;
      const mover = canBlend ? findMover(node, moverNames) : null;
      node.material = bake(material, atlas, mover);
    }
    if (node.name.startsWith('U04_Mug')) {
      mugGlaze ??= createMugGlaze(node.material);
      node.material = mugGlaze;
    }

    const isSeeThrough = node.material.transparent || node.material.transmission > 0;
    if (!isSeeThrough && !/Glass|Light|LED|Pendant/i.test(node.name)) solids.push(node);
  }

  function prepare(root) {
    const lights = [];
    root.traverse((node) => {
      if (node.isLight) lights.push(node);
      if (node.isMesh) prepareMesh(node);
    });
    lights.forEach((light) => light.removeFromParent()); // all light comes from the bake
  }

  return { prepare, blendByMover, hitboxes, solids };
}
