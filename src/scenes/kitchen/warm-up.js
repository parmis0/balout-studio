import * as THREE from 'three';

const pause = () => new Promise((resolve) => setTimeout(resolve));

/** Every texture of the materials, once. */
function findTextures(scene) {
  const textures = new Set();
  scene.traverse(({ material }) => {
    if (!material) return;
    for (const value of Object.values(material)) if (value?.isTexture) textures.add(value);
  });
  return textures;
}

/**
 * Does the slow first-time work behind the picture of the kitchen, in small steps, so the opening of the
 * kitchen does not stutter: shaders, textures, and one whole frame.
 */
export async function warmUp(renderer, scene, camera) {
  // Glass makes three.js draw the kitchen into a buffer first; that needs shaders of its own.
  const buffer = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
  renderer.setRenderTarget(buffer);
  const bufferShaders = renderer.compileAsync(scene, camera);
  renderer.setRenderTarget(null);
  await bufferShaders;
  buffer.dispose();
  await renderer.compileAsync(scene, camera);

  for (const texture of findTextures(scene)) {
    renderer.initTexture(texture);
    await pause();
  }
  renderer.render(scene, camera);
  await pause();
}
