import * as THREE from 'three';

/** Loads a texture without an <img>, so it also works in a worker. The picture is decoded there. */
export async function loadTexture(url, { flipY = false } = {}) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  const bitmap = await createImageBitmap(await response.blob(), {
    premultiplyAlpha: 'none',
    colorSpaceConversion: 'none',
    imageOrientation: flipY ? 'flipY' : 'from-image', // bitmaps ignore Texture.flipY
  });
  const texture = new THREE.Texture(bitmap);
  texture.flipY = false;
  texture.needsUpdate = true;
  return texture;
}
