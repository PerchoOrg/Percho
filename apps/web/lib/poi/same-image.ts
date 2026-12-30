/**
 * Is this the same picture at another size? PURE — shared by the site ingest
 * (`ingest-page-photos.ts`), which skips the copies, and the shot list
 * (`tour-steps/shots.ts`), which plays one copy of each picture whatever the
 * table holds.
 */

/**
 * Widths a CMS bakes into a FILENAME (`Pool_7_920.jpg` / `Pool_7_1920.jpg`).
 * Only these: an arbitrary trailing number is as likely a counter as a size,
 * and collapsing two different photos onto one key costs a photo.
 */
const FILENAME_WIDTHS = new Set([
  320, 375, 400, 480, 600, 640, 720, 750, 768, 800, 900, 920, 960, 1024, 1080, 1200, 1280, 1366,
  1440, 1536, 1600, 1920, 2048, 2560, 3840,
]);

/** Camera-style names (`IMG_1080.jpg`) carry a counter, not a width. */
const CAMERA_STEM = /^(img|dsc|dscn|dji|pxl|photo|image)$/i;

/**
 * A width baked into the filename, and the path without it — or null.
 *
 * Toll Brothers serves one picture as `…_Pool_7_920.jpg` and `…_Pool_7_1920.jpg`
 * with no `w` descriptor and no `width=` param, so the declared-width collapse
 * never saw them as one image and Northbrooke ingested both (2026-09-23,
 * phase313).
 */
export function filenameWidth(pathname: string): { width: number; key: string } | null {
  const m = pathname.match(/^(.*\/)?([^/]*?)_(\d{3,4})(\.[a-z0-9]+)$/i);
  if (!m) return null;
  const [, dir = '', stem = '', digits = '', ext = ''] = m;
  const width = Number(digits);
  if (!FILENAME_WIDTHS.has(width) || !stem || CAMERA_STEM.test(stem)) return null;
  return { width, key: `${dir}${stem}${ext}` };
}

/** A query parameter that says WHICH picture: "documentID", "url", "file". */
const NAMES_A_PICTURE = /(id|url|src|file|filename|path)$/i;

/**
 * Which picture an address without a file name asks for: "?documentid=4503",
 * or nothing where the path itself ends in one.
 *
 * Many a town's site keeps all its pictures behind one address,
 * `/ImageRepository/Document?documentID=4503`. Read without its query every one
 * was a copy of the first, and a page gave one picture of each shape
 * (phase1518). Only a parameter that names a picture counts: a signature or a
 * width beside it differs between two sizes of one.
 */
export function askedFor(url: string): string {
  const [path = '', query = ''] = url.split('?');
  if (/\.(jpe?g|png|webp|gif|avif)$/i.test(path)) return '';
  const which = [...new URLSearchParams(query)].filter(([k]) => NAMES_A_PICTURE.test(k));
  return which.length > 0 ? `?${which.map(([k, v]) => `${k.toLowerCase()}=${v}`).join('&')}` : '';
}

/**
 * One picture's address with every size marker taken off its file name —
 * `twinlakesgeorgia.com/wp-content/uploads/2020/09/twinlakes-001` for
 * `…/2020/09/twinlakes-001-900x600.png`, `…-768x512.png` and the 1400px
 * original `twinlakes-001.png`.
 *
 * WordPress stores each upload at five sizes and a builder's pages link
 * different ones, so neither the URL nor the bytes match. Twin Lakes' 89 site
 * photos were 38 pictures, and its sales house played three times in a row
 * (owner 2026-12-02: 「并且三次」).
 *
 * The folder stays in the key. Keyed on the file name alone (phase525), it
 * called different photos one: The Providence Group names every upload
 * `83dcefb7.jpeg` in a dated folder, and Toll Brothers' tours are all
 * `model/<id>/image` (phase529). A copy re-uploaded to another folder is
 * missed — a repeated picture costs less than a lost one. `sameImage` also
 * asks for the same shape.
 */
export function variantKey(url: string): string {
  const path = (url.split('?')[0] ?? '').replace(/^[a-z]+:\/\//i, '');
  const slash = path.lastIndexOf('/');
  const dir = slash >= 0 ? path.slice(0, slash + 1) : '';
  let name = path.slice(slash + 1).toLowerCase();
  name = name.replace(/\.[a-z0-9]+$/, '');
  name = name.replace(/-\d{2,5}x\d{2,5}$/, '');
  name = name.replace(/-(scaled|sm|small|md|medium|lg|large|thumb|thumbnail)$/, '');
  const named = filenameWidth(`/${name}.x`);
  return dir + (named ? named.key.slice(1, -2) : name) + askedFor(url);
}

/** Same folder, same name without size markers, and the same shape within 3%. */
export function sameImage(
  a: { url: string; width: number; height: number },
  b: { url: string; width: number; height: number },
): boolean {
  if (variantKey(a.url) !== variantKey(b.url)) return false;
  const ra = a.width / a.height;
  const rb = b.width / b.height;
  return Math.abs(ra - rb) / Math.max(ra, rb) < 0.03;
}
