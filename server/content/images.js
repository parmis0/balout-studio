import sharp from 'sharp';
import { ApiError } from '../lib/errors.js';

const FORMATS = ['jpeg', 'png', 'webp'];
const MAX_PIXELS = 50_000_000;
const SIZES = { large: 1600, small: 800 };

// One picture at a time is enough here, and it keeps the memory low on a small server.
sharp.cache(false);

/**
 * Makes the two WebP versions the site uses. The picture is decoded and written again, so only pixels
 * are stored: no hidden data and not the place where a phone took it.
 */
export async function convertImage(file) {
  try {
    const picture = sharp(file, { limitInputPixels: MAX_PIXELS, autoOrient: true });
    const { format } = await picture.metadata();
    if (!FORMATS.includes(format)) throw new Error(`Unexpected format: ${format}`);

    const resize = (size) =>
      picture
        .clone()
        .resize(size, size, { fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 80 })
        .toBuffer();
    return { large: await resize(SIZES.large), small: await resize(SIZES.small) };
  } catch {
    throw new ApiError(
      422,
      'bad_image',
      'این فایل خوانده نشد. یک عکس JPG، PNG یا WebP انتخاب کنید.',
    );
  }
}
