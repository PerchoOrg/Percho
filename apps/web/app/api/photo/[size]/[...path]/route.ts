/**
 * GET /api/photo/<size>/<path> — a photo from the `listing-photos` bucket (or
 * the bucket its size names: `cover` reads `community-covers`) at one of our
 * own sizes (phase895, `lib/photos/sizes.ts`), resized here with sharp
 * instead of by Supabase's paid transformations.
 *
 * Reads the original as anyone could (the bucket is public) and writes
 * nothing. The answer is cached a year by the browser and Vercel's CDN: a
 * photo at a path never changes (a replaced photo gets a new path), so the
 * resize runs about once per photo, size and CDN region.
 *
 *   → 200 image/jpeg | 400 (size or path not ours) | 404 (no such photo)
 */
import { PHOTO_SIZES, isPhotoPath, isPhotoSize } from '@/lib/photos/sizes';
import sharp from 'sharp';

export const runtime = 'nodejs';

const BUCKET = 'listing-photos';
const YEAR = 'public, max-age=31536000, s-maxage=31536000, immutable';
const SHORT = 'public, max-age=60, s-maxage=60';

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ size: string; path: string[] }> },
) {
  const { size, path: parts } = await params;
  const path = parts.map((p) => decodeURIComponent(p)).join('/');
  if (!isPhotoSize(size) || !isPhotoPath(path)) {
    return new Response('Not a photo size or path', {
      status: 400,
      headers: { 'Cache-Control': SHORT },
    });
  }
  const spec = PHOTO_SIZES[size];
  const bucket = 'bucket' in spec ? spec.bucket : BUCKET;
  const base = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').replace(/\/$/, '');
  const source = `${base}/storage/v1/object/public/${bucket}/${path.split('/').map(encodeURIComponent).join('/')}`;
  let original: ArrayBuffer;
  try {
    const res = await fetch(source, { cache: 'no-store' });
    if (!res.ok) {
      return new Response('No such photo', { status: 404, headers: { 'Cache-Control': SHORT } });
    }
    original = await res.arrayBuffer();
  } catch (err) {
    console.error('[photo] original unreachable', err instanceof Error ? err.message : err);
    return new Response('Photo unavailable', {
      status: 502,
      headers: { 'Cache-Control': 'no-store' },
    });
  }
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
    return new Response(new Uint8Array(out), {
      headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': YEAR },
    });
  } catch (err) {
    console.error('[photo] resize failed', path, err instanceof Error ? err.message : err);
    return new Response('Not an image', { status: 415, headers: { 'Cache-Control': SHORT } });
  }
}
