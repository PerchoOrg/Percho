/**
 * What a community's and a city's pages read from OpenStreetMap — the highway
 * on-ramps, the hospitals, the fire stations; for a city also the everyday
 * places and the schools' websites (phase1147) — kept in a file for Georgia
 * and a margin around it (phase1145), so no film asks a public server.
 *
 * 2026-12-22: the three Overpass servers the importers take turns with were
 * down at once (one full, one without its database, one silent), and every
 * board passed that day stopped at `explore` with "no Safety; no highway
 * minutes". An interchange or a hospital changes in years, not between films.
 *
 * `scripts/admin/build-osm-region.ts` writes the file;
 * `import-community-highway.ts` and `import-community-safety.ts` read it, and
 * ask Overpass only for a community outside it.
 *
 * Pure: the callers fetch and read files.
 */
export interface Box {
  s: number;
  w: number;
  n: number;
  e: number;
}

export interface Ramp {
  lat: number;
  lng: number;
  /** "I-85" */
  road: string;
}

export interface NamedPoint {
  name: string;
  lat: number;
  lng: number;
  /** The place's own website, where OpenStreetMap carries one. */
  site?: string;
}

export interface OsmRegion {
  asOf: string;
  area: Box;
  ramps: Ramp[];
  hospitals: NamedPoint[];
  fire: NamedPoint[];
  schools: NamedPoint[];
  /** The `EVERYDAY` kinds, in that order. */
  everyday: { kind: string; places: NamedPoint[] }[];
}

/** A thing on the map as OpenStreetMap describes it. */
export type Tags = Record<string, string | null | undefined>;

/** A named thing as a place, with its website when it is an https one. */
export function namedPoint(tags: Tags, lat: number, lng: number): NamedPoint | null {
  const name = tags.name?.trim();
  // "Abbotts Bridge Unit;CRNRA - Abbotts Bridge Unit": two names in one tag, not a name.
  if (!name || name.includes(';')) return null;
  const site = (tags.website ?? tags['contact:website'])?.trim();
  return { name, lat, lng, ...(site?.startsWith('https://') ? { site } : {}) };
}

/** A city page's everyday kinds, in its order, and the OSM tags each is read from. */
export const EVERYDAY: ReadonlyArray<{ kind: string; is: (t: Tags) => boolean }> = [
  // A chain's store (OSM's `brand`): the nearest "supermarket" to Cumming's
  // centre is a butcher's counter, which is not where the week's shopping is done.
  { kind: 'Groceries', is: (t) => t.shop === 'supermarket' && !!t.brand },
  // `shop=wholesale` is also restaurant suppliers; a household's are these three.
  {
    kind: 'Wholesale',
    is: (t) => t.shop === 'wholesale' && /costco|sam's club|bj's/i.test(t.name ?? ''),
  },
  { kind: 'Pharmacy', is: (t) => t.amenity === 'pharmacy' },
  { kind: 'Park', is: (t) => t.leisure === 'park' },
  { kind: 'Library', is: (t) => t.amenity === 'library' },
];

/** Whether everything asked for around a place is inside the file's area. */
export function covers(area: Box, box: Box): boolean {
  return box.s >= area.s && box.w >= area.w && box.n <= area.n && box.e <= area.e;
}

/** The points inside a box. */
export function within<T extends { lat: number; lng: number }>(points: readonly T[], b: Box): T[] {
  return points.filter((p) => p.lat >= b.s && p.lat <= b.n && p.lng >= b.w && p.lng <= b.e);
}

/** "I 985;US 23" → "I-985"; "US 19;GA 400" → "GA-400"; a road that is neither → null. */
export function roadName(ref: string): string | null {
  const interstate = /\bI (\d+)\b/.exec(ref);
  if (interstate) return `I-${interstate[1]}`;
  const state = /\bGA (400|316)\b/.exec(ref);
  return state ? `GA-${state[1]}` : null;
}

/**
 * A hospital an ambulance would go to. OSM marks an emergency room with
 * `emergency=yes`, but not on every hospital that has one — Northside Hospital
 * Duluth carries no such tag — so an untagged general hospital counts too, and
 * a rehabilitation, psychiatric or day-surgery place does not, nor a
 * long-term one ("Select Specialty Hospital - Midtown Atlanta" was
 * Virginia-Highland's nearest).
 */
export function takesEmergencies(tags: Tags): boolean {
  if (tags.emergency === 'yes') return true;
  if (tags.emergency) return false;
  return (
    tags.healthcare === 'hospital' &&
    !tags['healthcare:speciality'] &&
    !/surgery cent|specialty hosp|landmark hosp|rehab|behaviou?ral|psychiatr|treatment/i.test(
      tags.name ?? '',
    )
  );
}

/** A road as drawn: its points in the direction of travel, [lng, lat]. */
export interface DrawnRoad {
  ref: string | null;
  points: ReadonlyArray<readonly [number, number]>;
}

/**
 * Where an on-ramp joins a highway: the last point of a `motorway_link` that
 * is also a point of a named motorway. Two roads that share a node share its
 * coordinates to the digit.
 */
export function rampsOf(links: readonly DrawnRoad[], motorways: readonly DrawnRoad[]): Ramp[] {
  const roadAt = new Map<string, string>();
  for (const m of motorways) {
    const road = roadName(m.ref ?? '');
    if (road) for (const p of m.points) roadAt.set(p.join(), road);
  }
  const ramps = new Map<string, Ramp>();
  for (const l of links) {
    const end = l.points.at(-1);
    const road = end && roadAt.get(end.join());
    if (end && road) ramps.set(end.join(), { lat: end[1], lng: end[0], road });
  }
  return [...ramps.values()];
}
