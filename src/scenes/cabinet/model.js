import * as THREE from 'three';
import { applyBakedLight } from '../shared/baked-light.js';
import { loadTexture } from '../shared/load-texture.js';
import { withGltfLoader } from '../shared/loaders.js';
import { DOOR_SWINGS, EXPLODED_OFFSETS } from './layout.js';

const REFLECTION_GAIN = 0.45;

/* ---------- textures ---------- */

async function loadTextures(assets, isSmall) {
  const suffix = isSmall ? '-m' : '';
  const load = async (file, colorSpace = THREE.SRGBColorSpace, options) => {
    const texture = await loadTexture(`${assets}3d/cab/${file}.webp`, options);
    texture.anisotropy = 8;
    texture.colorSpace = colorSpace;
    return texture;
  };
  const [oak, oakNormal, stone, lightOpen, lightClosed, shadowOpen, shadowClosed] =
    await Promise.all([
      load(`oak${suffix}`),
      load(`oak_n${suffix}`, THREE.NoColorSpace),
      load(`stone${suffix}`),
      load(`lm_open${suffix}`),
      load(`lm_closed${suffix}`),
      load('gs_open', THREE.NoColorSpace, { flipY: true }),
      load('gs_closed', THREE.NoColorSpace, { flipY: true }),
    ]);

  for (const texture of [oak, oakNormal]) {
    texture.wrapS = texture.wrapT = THREE.MirroredRepeatWrapping;
  }
  stone.wrapS = stone.wrapT = THREE.RepeatWrapping;
  for (const texture of [lightOpen, lightClosed]) {
    texture.channel = 1;
    texture.generateMipmaps = false;
    texture.minFilter = THREE.LinearFilter;
  }
  return { oak, oakNormal, stone, lightOpen, lightClosed, shadowOpen, shadowClosed };
}

/* ---------- materials ---------- */

/** AgX alone is flat: add the contrast and warmth of the Blender renders. */
function addColorGrade(shader) {
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <tonemapping_fragment>',
    `#include <tonemapping_fragment>
    vec3 graded = gl_FragColor.rgb * vec3( 1.015, 1.0, 0.965 );
    graded = mix( vec3( dot( graded, vec3( 0.2126, 0.7152, 0.0722 ) ) ), graded, 1.28 );
    gl_FragColor.rgb = clamp( pow( max( graded, 0.0 ), vec3( 1.22 ) ) * 1.1, 0.0, 1.0 );`,
  );
}

/** Returns a function that creates a material by its name in the GLB. */
function createMaterialFactory({ oak, oakNormal, stone, lightOpen, lightClosed }, exploded) {
  const looks = {
    W_oak: {
      map: oak,
      normalMap: oakNormal,
      normalScale: new THREE.Vector2(0.7, -0.7),
      color: new THREE.Color(1.15, 1.15, 1.15),
      roughness: 0.5,
      envMapIntensity: 0.5,
    },
    W_stone: {
      map: stone,
      color: new THREE.Color(0.42, 0.4, 0.385),
      roughness: 0.3,
      envMapIntensity: 0.6,
    },
    W_mel: { roughness: 0.42, envMapIntensity: 0.45 },
    W_matte: { roughness: 0.7, envMapIntensity: 0.4 },
    W_metal: { roughness: 0.27, metalness: 1, envMapIntensity: 1.6 },
  };
  return (name) =>
    applyBakedLight(
      new THREE.MeshStandardMaterial({ ...looks[name], vertexColors: true, transparent: true }),
      {
        map: lightOpen,
        closedMap: lightClosed,
        mix: exploded,
        reflectionGain: REFLECTION_GAIN,
        extend: addColorGrade,
      },
    );
}

/** Contact shadow on the floor, baked for both poses. */
function createGroundShadow({ shadowOpen, shadowClosed }, exploded) {
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      closedShadow: { value: shadowClosed },
      openShadow: { value: shadowOpen },
      exploded,
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
      }`,
    fragmentShader: `
      varying vec2 vUv;
      uniform sampler2D closedShadow, openShadow;
      uniform float exploded;
      void main() {
        float shadow = mix( texture2D( closedShadow, vUv ).r, texture2D( openShadow, vUv ).r, exploded );
        float edge = smoothstep( 0.31, 0.13, distance( vUv, vec2( 0.5 ) ) );
        gl_FragColor = vec4( 0.24, 0.18, 0.12, shadow * 0.5 * edge );
      }`,
  });
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 4.4), material);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.001;
  ground.renderOrder = -2;
  return ground;
}

/* ---------- layers ---------- */

/** One layer of the cabinet: its nodes, and materials of its own so it can be faded alone. */
function createLayer(root, offsets, createMaterial) {
  const bounds = new THREE.Box3();
  const materials = new Map();
  const layer = { parts: [], meshes: [], materials: [] };

  for (const [name, offset] of Object.entries(offsets)) {
    const node = root.getObjectByName(`G_${name}`);
    layer.parts.push({ node, offset, swing: DOOR_SWINGS[name] });
    node.traverse((mesh) => {
      if (!mesh.isMesh) return;
      const { name: look } = mesh.material;
      if (!materials.has(look)) materials.set(look, createMaterial(look));
      mesh.material = materials.get(look);
      layer.meshes.push(mesh);
    });
    bounds.expandByObject(node);
  }
  layer.materials = [...materials.values()];
  layer.center = root.worldToLocal(bounds.getCenter(new THREE.Vector3()));
  layer.offset = layer.parts
    .reduce((sum, part) => sum.add(part.offset), new THREE.Vector3())
    .divideScalar(layer.parts.length);
  return layer;
}

/**
 * Loads the cabinet. `exploded` is a { value } uniform, 0 closed and 1 pulled apart, that blends
 * between the light baked for the two poses.
 */
export async function loadCabinet(files, view, exploded) {
  const [gltf, textures] = await Promise.all([
    withGltfLoader((loader) => loader.loadAsync(files.model), { workers: 1 }),
    loadTextures(files.assets, view.isSmall),
  ]);

  const root = new THREE.Group();
  root.position.y = -0.5;
  root.add(gltf.scene);
  root.updateMatrixWorld(true);

  const createMaterial = createMaterialFactory(textures, exploded);
  const layers = Object.fromEntries(
    Object.entries(EXPLODED_OFFSETS).map(([id, offsets]) => [
      id,
      createLayer(root, offsets, createMaterial),
    ]),
  );
  root.add(createGroundShadow(textures, exploded));
  return { root, layers, textures: Object.values(textures) };
}
