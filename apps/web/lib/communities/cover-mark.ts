/**
 * A cover as a mark on the app's map (phase1597): a small square, kept as a
 * file of its own beside the cover, `community-covers/marks/<the cover's path>`.
 *
 * Not `/api/photo`: the map draws seventy at once and an iPhone asks for four
 * at a time, so what counts there is how long each answer takes. Storage's CDN
 * keeps this file through our deploys; ours starts empty after each, and every
 * mark was then a function's work.
 *
 * Made with the cover (`coverFromPhoto`), and by `pnpm community:marks` for
 * the covers that have none. A mark that is missing costs the phone one
 * request: it draws `/api/photo`'s copy.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import sharp from 'sharp';

/** The largest mark is 40 pt across (`map-looks.ts`), on a 3x screen. */
const SIDE_PX = 120;

export const markPath = (cover: string): string => `marks/${cover}`;

export async function cutMark(photo: ArrayBuffer): Promise<Buffer> {
  return sharp(Buffer.from(photo))
    .rotate()
    .resize({ width: SIDE_PX, height: SIDE_PX, fit: 'cover' })
    .jpeg({ quality: 78, mozjpeg: true })
    .toBuffer();
}

/** Cut and store the mark of the cover at `cover`; what went wrong, or null. */
export async function storeMark(
  sb: SupabaseClient,
  cover: string,
  photo: ArrayBuffer,
): Promise<string | null> {
  try {
    const { error } = await sb.storage
      .from('community-covers')
      .upload(markPath(cover), await cutMark(photo), {
        contentType: 'image/jpeg',
        cacheControl: '31536000',
        upsert: true,
      });
    return error?.message ?? null;
  } catch (err) {
    return err instanceof Error ? err.message : String(err);
  }
}
