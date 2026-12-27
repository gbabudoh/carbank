import sharp from 'sharp';

const SIZE = 512;
// Leaves room for the corners of a logo inside the round frame
const LOGO_SIZE = 372;
const FORMATS = ['jpeg', 'png', 'webp', 'gif'];
const WHITE = '#ffffff';

/** `cover` fills the circle and may trim the edges; `contain` shows all of it on white. */
export type Fit = 'cover' | 'contain';

/**
 * Redraws an upload as a small square JPEG, or returns null if it is not a
 * picture. Redrawing also drops hidden details such as where a photo was taken.
 */
export async function avatarPicture(upload: Buffer, fit: Fit): Promise<Buffer | null> {
  try {
    const options = { limitInputPixels: 50_000_000 };
    const { format } = await sharp(upload, options).metadata();
    if (!format || !FORMATS.includes(format)) return null;

    // rotate() stands phone photos upright before the turn mark is dropped
    const picture = sharp(upload, options).rotate();
    if (fit === 'cover') picture.resize(SIZE, SIZE, { fit });
    else {
      const edge = (SIZE - LOGO_SIZE) / 2;
      picture
        .resize(LOGO_SIZE, LOGO_SIZE, { fit, background: WHITE })
        .extend({ top: edge, bottom: edge, left: edge, right: edge, background: WHITE });
    }
    return await picture.flatten({ background: WHITE }).jpeg({ quality: 85 }).toBuffer();
  } catch {
    return null;
  }
}
