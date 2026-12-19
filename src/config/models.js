import { assetUrl } from '../lib/assets.js';

const env = import.meta.env;

/**
 * URLs of the 3D models. Each one can be overridden by an environment variable (see .env.example).
 * `light` is the gzipped kitchen model; `full` is the fallback for browsers without DecompressionStream.
 */
export const MODELS = {
  kitchen: {
    desktop: {
      light: env.VITE_MODEL_KITCHEN || assetUrl('3d/Kitchen_LM.gz.glb'),
      full: env.VITE_MODEL_KITCHEN_FULL || assetUrl('3d/Kitchen_LM.glb'),
    },
    mobile: {
      light: env.VITE_MODEL_KITCHEN_MOBILE || assetUrl('3d/Kitchen_LM_mobile.gz.glb'),
      full: env.VITE_MODEL_KITCHEN_FULL_MOBILE || assetUrl('3d/Kitchen_LM_mobile.glb'),
    },
  },
  cabinet: env.VITE_MODEL_CABINET || assetUrl('3d/cab/cabinet.glb'),
  door: env.VITE_MODEL_DOOR || assetUrl('3d/door/door.glb'),
};
