/**
 * A photo cut to one of our sizes, and kept (phase1597).
 *
 * The CDN keeps `/api/photo`'s answers only until the next deploy, and there
 * are ten or twenty of those a day: a cover asked for after one was read whole
 * from Storage and cut again, 0.4–0.9 s of the phone waiting. The cut is kept
 * in Next's data cache, which a deploy does not empty.
 *
 * Kept under the ORIGINAL's own mark (`ETag`), asked for each time: a file
 * written again at its path (`photoSizedUrl`) is a new photo here at once. And
 * under the size as it is, so a size that changes is cut anew.
 */
import { PHOTO_SIZES, type PhotoSize } from '@/lib/photos/sizes';
import { unstable_cache } from 'next/cache';

const BUCKET = 'listing-photos';
const YEAR_S = 31_536_000;

/** Why there is no small photo: no such file, not an image, Storage did not answer. */
export class NoSmallPhoto extends Error {
  constructor(
    readonly status: 404 | 415 | 502,
    message: string,
  ) {
    super(message);
  }
}

function sourceOf(size: PhotoSize, path: string): string {
  const spec = PHOTO_SIZES[size];
  const bucket = 'bucket' in spec ? spec.bucket : BUCKET;
  const base = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').replace(/\/$/, '');
  return `${base}/storage/v1/object/public/${bucket}/${path.split('/').map(encodeURIComponent).join('/')}`;
}

/**
 * Storage's answer for the original; the bucket is public, so anyone could ask.
 * Asked a second time when it is not a good one: two of 2,800 asked for in a
 * row came back as if there were no such file, and there was (2026-12-31).
 */
async function ask(source: string, method: 'GET' | 'HEAD'): Promise<Response> {
  const once = () => fetch(source, { method, cache: 'no-store' }).catch((err: unknown) => err);
  let res = await once();
  if (!(res instanceof Response && res.ok)) res = await once();
  if (!(res instanceof Response)) {
    throw new NoSmallPhoto(502, res instanceof Error ? res.message : String(res));
  }
  // Storage says 400 for a file that is not there.
  if (!res.ok) {
    const gone = res.status === 400 || res.status === 404;
    throw new NoSmallPhoto(gone ? 404 : 502, `original answered ${res.status}`);
  }
  return res;
}

/** The cut itself, in base64: the data cache keeps JSON. */
export async function cutPhoto(size: PhotoSize, path: string): Promise<string> {
  const spec = PHOTO_SIZES[size];
  const original = await (await ask(sourceOf(size, path), 'GET')).arrayBuffer();
  // Loaded only to cut: a photo already kept is answered without it, sooner on
  // a function just started, and forty marks on the map start many at once.
  const { default: sharp } = await import('sharp');
  try {
    const out = await sharp(Buffer.from(original))
      .rotate()
      .resize({
        width: spec.width,
        ...(spec.height ? { height: spec.height } : {}),
        fit: spec.fit,
        withoutEnlargement: spec.fit === 'inside',
      })
      .jpeg({ quality: spec.quality, mozjpeg: true })
      .toBuffer();
    return out.toString('base64');
  } catch (err) {
    throw new NoSmallPhoto(415, err instanceof Error ? err.message : String(err));
  }
}

// The last two are only part of the key.
const cut = async (size: PhotoSize, path: string, _original: string, _spec: string) =>
  cutPhoto(size, path);
// Next puts the function's compiled text in the key as well: a change anywhere
// in this file lost every cut that was kept (seen 2026-12-31). Its name instead.
cut.toString = () => 'cutPhoto';
const keptCut = unstable_cache(cut, ['small-photo'], { revalidate: YEAR_S });

/**
 * The photo at a size. Throws `NoSmallPhoto`; a failure is not kept. `full` is
 * kept like the rest since phase1601: a community's page asks for thirty-two
 * of them, and each was cut again after every deploy (0.4–0.6 s; a kept one
 * answers in 0.2). Ten times the bytes of a small one, still a tenth of what
 * the cache takes in one entry.
 */
export async function smallPhoto(size: PhotoSize, path: string): Promise<Buffer> {
  const { headers } = await ask(sourceOf(size, path), 'HEAD');
  const original = headers.get('etag') ?? headers.get('last-modified') ?? '';
  const small = await keptCut(size, path, original, JSON.stringify(PHOTO_SIZES[size]));
  return Buffer.from(small, 'base64');
}
