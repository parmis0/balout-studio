import * as THREE from 'three';

/*
 * Baked Cycles lighting.
 *
 * The lightmaps hold Cycles' diffuse light pass (direct + indirect, without colour). HDR values are
 * packed as e = v / (1 + v) per channel and sRGB-encoded; the shader unpacks v = e / (1 - e).
 * Three.js multiplies lightmap irradiance by albedo / PI, so the intensity must be PI.
 * The bake already contains the diffuse light of the environment, so that part is removed from the
 * material, and reflections are dimmed where the bake is dark.
 */

const UNPACK =
  'vec3 lightMapIrradiance = lightMapTexel.rgb / max( vec3( 1.0 ) - lightMapTexel.rgb, vec3( 0.004 ) ) * lightMapIntensity;';

function createChunk({ reflectionGain, blend }) {
  let chunk = THREE.ShaderChunk.lights_fragment_maps
    .replace('vec3 lightMapIrradiance = lightMapTexel.rgb * lightMapIntensity;', UNPACK)
    .replace(
      'irradiance += lightMapIrradiance;',
      `irradiance += lightMapIrradiance;
      float lmOcc = clamp( dot( lightMapIrradiance, vec3( 0.2126, 0.7152, 0.0722 ) ) * ${reflectionGain}, 0.0, 1.0 );`,
    )
    .replace('iblIrradiance += getIBLIrradiance( geometryNormal );', '')
    .replace('radiance += iblRadiance;', 'radiance += iblRadiance * lmOcc;');
  if (blend) {
    chunk = chunk.replace(
      'vec4 lightMapTexel = texture2D( lightMap, vLightMapUv );',
      'vec4 lightMapTexel = mix( texture2D( lightMapClosed, vLightMapUv ), texture2D( lightMap, vLightMapUv ), lmMix );',
    );
  }
  return chunk;
}

/**
 * Lights `material` with a baked lightmap.
 *
 * Moving parts carry two bakes. `closedMap` is the one for the closed pose and `mix`, a { value }
 * uniform from 0 to 1, says how far the part has opened, so a closed door never shows the shadows
 * of an open one.
 *
 * @param {number} reflectionGain how quickly reflections reach full strength as the bake gets brighter
 * @param {(shader: object) => void} [extend] further changes to the shader
 */
export function applyBakedLight(material, { map, closedMap, mix, reflectionGain, extend }) {
  const blend = Boolean(closedMap);
  const chunk = createChunk({ reflectionGain: reflectionGain.toFixed(2), blend });
  material.lightMap = map;
  material.lightMapIntensity = Math.PI;
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_maps>', chunk);
    if (blend) {
      shader.uniforms.lightMapClosed = { value: closedMap };
      shader.uniforms.lmMix = mix;
      shader.fragmentShader = `uniform sampler2D lightMapClosed;\nuniform float lmMix;\n${shader.fragmentShader}`;
    }
    extend?.(shader);
  };
  material.customProgramCacheKey = () =>
    `baked-light-${reflectionGain}-${blend}-${Boolean(extend)}`;
  return material;
}

/* ---------- panorama ---------- */

const srgbToLinear = (value) =>
  value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;

/** Packed 8-bit value -> HDR value. */
const UNPACKED = Float32Array.from({ length: 256 }, (_, i) => {
  const packed = srgbToLinear(i / 255);
  return packed / Math.max(1 - packed, 0.004);
});

/** Picture without its extension. AVIF is half the size of WebP, which stays for older browsers. */
export async function loadBitmap(path) {
  const load = async (type) => {
    const response = await fetch(`${path}.${type}`);
    if (!response.ok) throw new Error(`${path}.${type}: ${response.status}`);
    return createImageBitmap(await response.blob(), {
      premultiplyAlpha: 'none',
      colorSpaceConversion: 'none',
    });
  };
  return load('avif').catch(() => load('webp'));
}

/** Also works in a worker, where there is no document. */
function createCanvas(width, height) {
  if (typeof OffscreenCanvas === 'function') return new OffscreenCanvas(width, height);
  return Object.assign(document.createElement('canvas'), { width, height });
}

/**
 * Loads the kitchen panorama, which is packed like the lightmaps, as an HDR texture for PMREM.
 * Half floats: many phones cannot smooth full ones, and every reflection would be black there.
 * `mapColor` may change the colour of every pixel: ([r, g, b]) => [r, g, b].
 */
export async function loadPanorama(path, mapColor = (color) => color) {
  const image = await loadBitmap(path);
  const { width, height } = image;
  const ctx = createCanvas(width, height).getContext('2d');
  ctx.drawImage(image, 0, 0);
  const { data } = ctx.getImageData(0, 0, width, height);

  const { toHalfFloat } = THREE.DataUtils;
  const opaque = toHalfFloat(1);
  const pixels = new Uint16Array(data.length);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const from = (y * width + x) * 4;
      const to = ((height - 1 - y) * width + x) * 4; // WebGL wants the bottom row first
      const color = [UNPACKED[data[from]], UNPACKED[data[from + 1]], UNPACKED[data[from + 2]]];
      pixels.set(mapColor(color).map(toHalfFloat), to);
      pixels[to + 3] = opaque;
    }
  }

  const texture = new THREE.DataTexture(
    pixels,
    width,
    height,
    THREE.RGBAFormat,
    THREE.HalfFloatType,
    THREE.EquirectangularReflectionMapping,
  );
  texture.colorSpace = THREE.LinearSRGBColorSpace;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}
