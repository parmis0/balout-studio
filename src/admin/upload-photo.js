export const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

const MAX_SIDE = 2000;
const SMALL_ENOUGH = 1024 * 1024;

/** Photos of a phone are far larger than the site needs; a small one is sent in seconds. */
async function shrink(file) {
  if (file.size <= SMALL_ENOUGH) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    return await new Promise((resolve) => {
      canvas.toBlob((blob) => resolve(blob ?? file), 'image/jpeg', 0.9);
    });
  } catch {
    return file; // The server decides whether it can read it.
  }
}

/** Returns the id of the stored photo. `call` is the panel's way to the API. */
export async function uploadPhoto(call, file) {
  if (!PHOTO_TYPES.includes(file.type)) {
    throw new Error(`«${file.name}» عکس JPG، PNG یا WebP نیست.`);
  }
  return (await call('POST', '/images', await shrink(file))).data.id;
}
