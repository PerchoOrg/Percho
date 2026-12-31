/**
 * GET /api/photo/<size>/<path> — a photo from the `listing-photos` bucket (or
 * the bucket its size names: `cover` reads `community-covers`) at one of our
 * own sizes (phase895, `lib/photos/sizes.ts`), resized here with sharp
 * instead of by Supabase's paid transformations.
 *
 * Reads the original as anyone could (the bucket is public) and writes
 * nothing to it. The answer is cached a year by the browser and by Vercel's
 * CDN until the next deploy; the cut itself outlives deploys
 * (`lib/photos/small.ts`, phase1597), so the resize runs once per photo and
 * size.
 *
 * Timed a size (phase1601) — `/api/photo/full`, `/api/photo/cover` — so the
 * dashboard's Site health shows what a photo the CDN did not have costs.
 *
 *   → 200 image/jpeg | 400 (size or path not ours) | 404 (no such photo)
 */
import { PHOTO_SIZES, type PhotoSize, isPhotoPath, isPhotoSize } from '@/lib/photos/sizes';
import { NoSmallPhoto, smallPhoto } from '@/lib/photos/small';
import { timed } from '@/lib/site-health/timed';

export const runtime = 'nodejs';
export const maxDuration = 20;

const YEAR = 'public, max-age=31536000, s-maxage=31536000, immutable';
const SHORT = 'public, max-age=60, s-maxage=60';

type Asked = { params: Promise<{ size: string; path: string[] }> };

async function photo(_req: Request, { params }: Asked): Promise<Response> {
  const { size, path: parts } = await params;
  const path = parts.map((p) => decodeURIComponent(p)).join('/');
  if (!isPhotoSize(size) || !isPhotoPath(path)) {
    return new Response('Not a photo size or path', {
      status: 400,
      headers: { 'Cache-Control': SHORT },
    });
  }
  try {
    return new Response(new Uint8Array(await smallPhoto(size, path)), {
      headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': YEAR },
    });
  } catch (err) {
    const status = err instanceof NoSmallPhoto ? err.status : 502;
    if (status === 404) {
      return new Response('No such photo', {
        status,
        headers: { 'Cache-Control': SHORT },
      });
    }
    console.error('[photo]', status, path, err instanceof Error ? err.message : err);
    return status === 415
      ? new Response('Not an image', {
          status,
          headers: { 'Cache-Control': SHORT },
        })
      : new Response('Photo unavailable', {
          status,
          headers: { 'Cache-Control': 'no-store' },
        });
  }
}

const bySize = Object.fromEntries(
  Object.keys(PHOTO_SIZES).map((size) => [size, timed(`/api/photo/${size}`, 'GET', photo)]),
) as Record<PhotoSize, typeof photo>;

export async function GET(req: Request, asked: Asked): Promise<Response> {
  const { size } = await asked.params;
  return isPhotoSize(size) ? bySize[size](req, asked) : photo(req, asked);
}
