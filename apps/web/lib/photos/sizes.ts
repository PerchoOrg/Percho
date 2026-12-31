/**
 * Our own photo sizes (phase895), in place of Supabase's image
 * transformations.
 *
 * 2026-12-10/11: the organisation passed its included transformations (100
 * origin images a month on Pro; 2,017 used) and, with the spend cap on,
 * Supabase stopped the project — database and sign-in answered 522 for over
 * an hour and the app's feed came back empty. Owner: 「做了第一步」 (cap off),
 * 「你现在做第二步」 — stop paying per photo resized.
 *
 * A photo is resized once by `/api/photo/<size>/<path>` (sharp) and the
 * answer is kept by Vercel's CDN for a year; Supabase serves only the
 * original, as a plain public file. The sizes are the four the pages asked
 * Supabase for, fixed here so the route cannot be asked for anything else.
 */
import { siteOrigin } from '@/lib/share/app-links';

export const PHOTO_SIZES = {
  /** A community's Photos wall, the photo opened: 1600 wide at most, whole. */
  full: { width: 1600, height: null, fit: 'inside', quality: 80 },
  /** The Photos wall's grid: a 480 square. */
  square: { width: 480, height: 480, fit: 'cover', quality: 70 },
  /**
   * A trade-off card's plate (`lib/feed/dim-photos.ts`): ~152pt wide at rest,
   * ~210pt with its door open, so 640 covers a 3x screen. Against the full
   * enhanced file (owner 2026-08-29: 「the page with multiple photos are slower
   * than others when swiping」) it is ~7x fewer bytes.
   */
  plate: { width: 640, height: 427, fit: 'cover', quality: 75 },
  /** A shot on a storyboard's row on /review (phase1264): the film's own 9:16, small. */
  frame: { width: 300, height: 533, fit: 'cover', quality: 72 },
  /** A community's "around" tiles (`lib/communities/around.ts`), and a photo under review. */
  around: { width: 480, height: 360, fit: 'cover', quality: 75 },
  /**
   * A community cover as a small portrait card: half a row of the phone, on
   * Saved and on Search's finder (~194×259pt, so 600 covers a 3x screen; 420
   * until phase1597, and soft beside the original). Read from
   * `community-covers`, whose originals run to 2.6 MB.
   */
  cover: { width: 600, height: 800, fit: 'cover', quality: 72, bucket: 'community-covers' },
  /**
   * A community in the row under a place on the map (phase1338), 126×94pt, and
   * every small square of one: a list's row, a mark on the map (phase1597).
   */
  coverWide: { width: 420, height: 315, fit: 'cover', quality: 72, bucket: 'community-covers' },
  /** One of the three across under "You may also like" (phase1597), ~119×137pt. */
  coverThird: { width: 360, height: 414, fit: 'cover', quality: 72, bucket: 'community-covers' },
} as const;

export type PhotoSize = keyof typeof PHOTO_SIZES;

export const isPhotoSize = (s: string): s is PhotoSize => s in PHOTO_SIZES;

/** A path in the `listing-photos` bucket that the route will read. */
export function isPhotoPath(path: string): boolean {
  return (
    path.length > 0 &&
    path.length <= 512 &&
    !path.startsWith('/') &&
    !path.split('/').some((part) => part === '' || part === '.' || part === '..') &&
    /^[\w\-./ ()%,+@=]+$/.test(path)
  );
}

/**
 * The photo at a size. The site's own host, `www` — the bare domain answers
 * every request with a redirect first. A photo not in Storage (an FMLS home's,
 * a whole URL) is returned as it is.
 *
 * `writtenAt` is for a file that is written again at the same path — an
 * enhanced photo whose map pin was painted out later (phase1063.17). The
 * route's answer is kept a year by the browser, so without a new address the
 * reviewer who had seen the pin went on seeing it.
 */
export function photoSizedUrl(
  storagePath: string,
  size: PhotoSize,
  writtenAt?: string | null,
): string {
  if (storagePath.startsWith('https://')) return storagePath;
  const origin = siteOrigin().replace('://percho.co', '://www.percho.co');
  const path = storagePath.split('/').map(encodeURIComponent).join('/');
  const at = writtenAt ? Date.parse(writtenAt) : Number.NaN;
  return `${origin}/api/photo/${size}/${path}${Number.isNaN(at) ? '' : `?v=${Math.floor(at / 1000)}`}`;
}
