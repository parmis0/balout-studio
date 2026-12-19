import { photoUrl as sharedPhotoUrl } from '../../shared/page/templates.js';

export const ASSETS = `${import.meta.env.BASE_URL}assets/`;

/** URL of a file in public/assets. */
export const assetUrl = (path) => ASSETS + path;

export const photoUrl = (image, size) => sharedPhotoUrl(image, size, ASSETS);
