import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

async function runWithDraco(load, draco, workers) {
  draco.setWorkerLimit(workers).preload(); // the decoder comes along with the model, not after it
  try {
    return await load(new GLTFLoader().setDRACOLoader(draco));
  } finally {
    draco.dispose();
  }
}

/**
 * Runs `load(gltfLoader)` with Draco support. Some hosts block WebAssembly, so a failed attempt is
 * repeated once with the plain JavaScript decoder.
 */
export async function withGltfLoader(load, { workers = 4 } = {}) {
  try {
    return await runWithDraco(load, new DRACOLoader(), workers);
  } catch (error) {
    console.warn('Model failed with the WebAssembly decoder, trying the JavaScript one.', error);
    return runWithDraco(load, new DRACOLoader().setDecoderConfig({ type: 'js' }), workers);
  }
}
