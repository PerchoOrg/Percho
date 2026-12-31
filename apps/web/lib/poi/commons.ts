/**
 * Wikimedia Commons as a photo source for city films (phase325). PURE: URLs
 * out, API JSON in. The I/O is `scripts/admin/city-photos.ts`.
 *
 * Why Commons: a city film is about the city as a whole, and Google Places
 * only photographs listed places. An 1897 survey map, a residential street or
 * the caboose by the tracks is not a business.
 */

import { type LatLng, haversineMiles } from '../geo/distance';

export const COMMONS_API = 'https://commons.wikimedia.org/w/api.php';

/**
 * Commons serves thumbnails only at its standard widths; any other width is
 * refused (a hand-built 1600px URL fails, 2026-11-15). 1920 covers the film
 * canvas with room for a pan.
 */
const THUMB_WIDTH = 1920;
/** The next standard width up, for a photograph too wide for the first. */
const WIDE_WIDTH = 3840;
/**
 * A film cuts a photograph to 9:16, so its height is what counts: under this,
 * fewer than 700 of its own pixels are left across (`isSoft`,
 * `tour-steps/area-script.ts`). A phone's 4080×1884 view of Bothell's Main
 * Street came down 1920×887 and opened the film with 499 (phase1454).
 */
const LEAST_HEIGHT = 1244;

/** The rendition to download: a wide photograph's larger one, where it has one. PURE. */
function renditionOf(info: { url: string; thumburl?: string; width?: number; height?: number }) {
  const thumb = info.thumburl ?? info.url;
  const { width = 0, height = 0 } = info;
  if (width < WIDE_WIDTH || (height * THUMB_WIDTH) / width >= LEAST_HEIGHT) return thumb;
  return thumb.replace(`/${THUMB_WIDTH}px-`, `/${WIDE_WIDTH}px-`);
}

export interface CommonsFile {
  /** "File:Suwanee Caboose, Suwanee GA.jpg" */
  title: string;
  /** The file to download: the 1920px rendition (a wide one's 3840px), or the original when smaller. */
  downloadUrl: string;
  /** The file's page on Commons — where a credit links. */
  pageUrl: string;
  width: number;
  height: number;
  licence: string;
  author: string;
  /** What its page says of it: the categories it is filed in, and its description. */
  about: string;
  /** Where it was taken, when its page says. */
  at: LatLng | null;
}

/**
 * Whether a film may use a file under this licence.
 *
 * Public domain, CC0 and CC BY: yes — CC BY asks only for a credit, which
 * `attribution` carries. Share-alike: NO. A film cut from a photo is an
 * adaptation of it, and share-alike would put the whole film under the same
 * licence. Non-commercial and no-derivatives fail for the obvious reasons, and
 * anything unrecognised fails closed.
 */
export function commonsLicenceOk(licence: string | null | undefined): boolean {
  const l = (licence ?? '').trim().toLowerCase();
  if (!l) return false;
  if (/\b(sa|nc|nd)\b/.test(l.replace(/[-_]/g, ' '))) return false;
  if (l === 'cc0' || l.startsWith('cc0 ') || l.startsWith('public domain') || l === 'pd') {
    return true;
  }
  return /^cc by( \d(\.\d)?)?( [a-z]{2,})?$/.test(l.replace(/-/g, ' '));
}

/**
 * Farther from the city than this, and it is not the city. Of 437 general views
 * with coordinates, none taken farther off was of the town it was filed under;
 * at 60, Monroe held the courthouse of Monroe County, 54 miles away (phase1572).
 */
const NEAR_MILES = 10;
/** Taken within this of a place, and it is the place. */
const AT_PLACE_MILES = 1;
/** A trail or a river is photographed all along it. */
const LONG_PLACE = /\b(trail|greenway|beltline|river|creek|lake|road|highway)\b/i;

/** The city a file is looked for: `state` in full ("Georgia"), `code` as a title may have it ("GA"). */
export interface CommonsCity {
  name: string;
  state: string;
  code: string;
  lat: number | null;
  lng: number | null;
}

/** A place a file may be filed under, as the map has it. */
export interface CommonsPlace {
  name: string;
  /** "11595 King Rd, Roswell, GA 30075, USA" */
  address: string | null;
  at: LatLng | null;
}

const lettersOf = (s: string) =>
  s
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);

/** What may stand before a state and is no town: "Pickens County, Georgia", "Lake Lanier, GA", "… GA HABS GA,61-ROSW,1-". */
const NO_TOWN = /\b(county|lake|river|state|university|airport|from|habs|haer)\b/;
/** Words before a town's name that are not of it. */
const BESIDE = new Set('the downtown historic old north south east west near'.split(' '));

/**
 * Whether a title puts its picture in another town: what stands right before
 * the state — "Woodland High School (Cartersville, Georgia)", "Dahlonega
 * Highway, Cumming GA" — is not of the city, nor in `known`, the place's name
 * and its address. PURE.
 */
export function namesOtherTown(title: string, city: CommonsCity, known = ''): boolean {
  const before = new RegExp(`^(.*)\\b(?:${city.state}|${city.code})\\b`, 'i').exec(
    title.replace(/^File:/, ''),
  )?.[1];
  const last = before
    ?.replace(/[\s,(]+$/, '')
    .split(/[,()–-]| (?:in|at|near|of) /i)
    .at(-1);
  const town = lettersOf(last ?? '').filter((w) => !BESIDE.has(w));
  if (town.length === 0 || NO_TOWN.test(town.join(' '))) return false;
  if (` ${town.join(' ')} `.includes(` ${lettersOf(city.name).join(' ')} `)) return false;
  const words = new Set(lettersOf(known));
  return !town.every((w) => words.has(w));
}

/**
 * Whether a file is of the city, by its own page: its title names no other
 * town, and it was taken near the city or, where the page has no coordinates,
 * is filed or described under the city's state.
 *
 * A search for "Loganville, Georgia" answers with "Loganville, Wisconsin.jpg", and
 * a file was taken when its title held the name: that village opened Loganville's
 * film, McDonough's played the Henry County courthouses of Missouri and
 * Tennessee, and Rome's a bridge in Italy (phase1485). A page that says neither
 * is not enough: of 142 good files in the films on show, three said neither. PURE.
 */
export function isOfCity(
  file: Pick<CommonsFile, 'title' | 'about' | 'at'>,
  city: CommonsCity,
  known = '',
): boolean {
  if (namesOtherTown(file.title, city, known)) return false;
  if (file.at && city.lat !== null && city.lng !== null) {
    return haversineMiles(file.at, { lat: city.lat, lng: city.lng }) <= NEAR_MILES;
  }
  return (
    new RegExp(`\\b${city.state}\\b`).test(`${file.title} | ${file.about}`) ||
    new RegExp(`\\b${city.code}\\b`).test(file.title)
  );
}

/**
 * Whether a file whose title names a place (`namesPlace`) is of that place and
 * not of another of its name: taken there, where both have coordinates — or
 * somewhere along it, for a trail or a river — and else of the city (`isOfCity`).
 *
 * Stockbridge's Woodland High School was shown by Cartersville's, 55 miles
 * off, and Marietta's square by a street in Powder Springs (phase1572). PURE.
 */
export function isOfPlace(
  file: Pick<CommonsFile, 'title' | 'about' | 'at'>,
  place: CommonsPlace,
  city: CommonsCity,
): boolean {
  if (file.at && place.at) {
    const off = haversineMiles(file.at, place.at);
    return off <= AT_PLACE_MILES || (off <= NEAR_MILES && LONG_PLACE.test(place.name));
  }
  return isOfCity(file, city, `${place.name} ${place.address ?? ''}`);
}

const stripTags = (html: string) =>
  html
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();

const INFO = `prop=imageinfo&iiprop=url|size|extmetadata&iiextmetadatafilter=LicenseShortName|Artist|Categories|ImageDescription|GPSLatitude|GPSLongitude&iiurlwidth=${THUMB_WIDTH}`;

/** Search the File namespace. */
export function commonsSearchUrl(query: string, limit = 40): string {
  return `${COMMONS_API}?action=query&format=json&generator=search&gsrnamespace=6&gsrlimit=${limit}&gsrsearch=${encodeURIComponent(query)}&${INFO}`;
}

/** Look files up by title ("File:…"). */
export function commonsTitlesUrl(titles: readonly string[]): string {
  return `${COMMONS_API}?action=query&format=json&titles=${encodeURIComponent(titles.join('|'))}&${INFO}`;
}

/** The photographs in an API response, in search order. Non-photos are dropped. */
export function parseCommonsPages(json: unknown): CommonsFile[] {
  const pages = (json as { query?: { pages?: Record<string, unknown> } } | null)?.query?.pages;
  if (!pages) return [];
  type Page = {
    title?: string;
    index?: number;
    imageinfo?: Array<{
      url?: string;
      thumburl?: string;
      descriptionurl?: string;
      width?: number;
      height?: number;
      extmetadata?: Record<string, { value?: string }>;
    }>;
  };
  const out: Array<CommonsFile & { index: number }> = [];
  for (const raw of Object.values(pages)) {
    const page = raw as Page;
    const info = page.imageinfo?.[0];
    if (!page.title || !info?.url || !/\.(jpe?g|png|webp)$/i.test(page.title)) continue;
    const meta = info.extmetadata ?? {};
    const lat = Number.parseFloat(meta.GPSLatitude?.value ?? '');
    const lng = Number.parseFloat(meta.GPSLongitude?.value ?? '');
    out.push({
      title: page.title,
      downloadUrl: renditionOf({ ...info, url: info.url }),
      pageUrl: info.descriptionurl ?? '',
      width: info.width ?? 0,
      height: info.height ?? 0,
      licence: stripTags(meta.LicenseShortName?.value ?? ''),
      author: stripTags(meta.Artist?.value ?? '').slice(0, 120),
      about: stripTags(
        `${meta.Categories?.value ?? ''} | ${meta.ImageDescription?.value ?? ''}`,
      ).slice(0, 1200),
      at: Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null,
      index: page.index ?? 0,
    });
  }
  return out.sort((a, b) => a.index - b.index).map(({ index: _index, ...file }) => file);
}
