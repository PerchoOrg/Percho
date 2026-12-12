/**
 * The address lookup's choices (phase977), apart from the reads so they can
 * be tested: which home on the feed is the one asked about, and which filmed
 * places are nearest. Pure.
 */

/** Street kinds, dropped so "Dr" and "Drive" read alike. */
export const STREET_KINDS = new Set([
  'dr',
  'drive',
  'rd',
  'road',
  'st',
  'street',
  'ln',
  'lane',
  'ct',
  'court',
  'way',
  'pl',
  'place',
  'cir',
  'circle',
  'trl',
  'trail',
  'pkwy',
  'parkway',
  'ave',
  'avenue',
  'blvd',
  'boulevard',
  'ter',
  'terrace',
  'pass',
  'xing',
  'crossing',
  'run',
  'pt',
  'point',
  'cv',
  'cove',
  'bnd',
  'bend',
  'trce',
  'trace',
  'walk',
  'loop',
  'sq',
  'square',
  'hwy',
  'highway',
  'aly',
  'row',
]);

/** "850 Lake Medlock Drive" and "850 Lake Medlock Dr" → "850 lake medlock". */
function houseKey(line: string): string | null {
  const m = line
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, ' ')
    .trim()
    .match(
      /^(\d+[a-z]?)\s+(?:(?:n|s|e|w|ne|nw|se|sw|north|south|east|west)\s+)?([a-z0-9]+)(?:\s+([a-z0-9]+))?/,
    );
  if (!m) return null;
  const [, number, first, second] = m;
  const words = [first, second].filter((w): w is string => !!w && !STREET_KINDS.has(w));
  return `${number} ${words.join(' ')}`.trim();
}

/** Whether a feed home's address is the street line the geocoder gave. */
export function sameHouse(homeAddress: string | null, line: string): boolean {
  if (!homeAddress) return false;
  const a = houseKey(homeAddress);
  const b = houseKey(line);
  return a !== null && a === b;
}

/** Straight-line miles between two points. */
export function milesBetween(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number {
  const toRad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * toRad;
  const dLng = (b.lng - a.lng) * toRad;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * toRad) * Math.cos(b.lat * toRad) * Math.sin(dLng / 2) ** 2;
  return 2 * 3958.8 * Math.asin(Math.sqrt(h));
}

/** The `count` places nearest the point, nearest first, each with its distance; one without a point is left out. */
export function nearest<T extends { id: string; lat?: number; lng?: number }>(
  places: readonly T[],
  at: { lat: number; lng: number },
  count: number,
  skip?: string,
): { place: T; miles: number }[] {
  return places
    .flatMap((p) =>
      p.id !== skip && typeof p.lat === 'number' && typeof p.lng === 'number'
        ? [{ place: p, miles: milesBetween(at, { lat: p.lat, lng: p.lng }) }]
        : [],
    )
    .sort((x, y) => x.miles - y.miles)
    .slice(0, count);
}
