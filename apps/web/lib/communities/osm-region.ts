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
import { haversineMiles } from '../geo/distance';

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

/** A branch on the federal list of public libraries (IMLS, Public Libraries Survey). */
export interface LibraryBranch {
  name: string;
  /** "PEACHTREE CITY", where it stands. */
  town?: string;
  lat: number;
  lng: number;
}

/** The map still has some of their stores; the chains are gone. */
const CLOSED_CHAIN = /^(rite aid|fred's|bi-lo)\b/i;
/** Drawn as a park on the map, and nowhere a buyer would go for one. `HOA` as written: Hoa Mai Park is a park. */
const NO_PARK =
  /restroom|parking|private|residents|abandoned|clubhouse|cemetery|historic district|amenity center|water department|\bdogs?\b|\bquad\b/i;
/** "ICC Pool", "Arlington Boat Ramp"; "Dinsmore Park and Boat Ramp" is a park. */
const ONE_THING = /^(?!.*\bpark (?:&|and)\b).*(?:\bpool|\bboat ramp)$/i;
/** A building, by the last of its name: "Rome City Hall", "Engel Stadium", "Fire Station 11". */
const A_BUILDING =
  /(?:city hall|court ?house|chamber of commerce|stadium|high school|museum|depot|post office site|park office|building|(?:city|county|municipal|government) complex|armory|rec(?:reation)? department|\bclub|fire station(?: no\.?| number)? ?\d*)$/i;
/** A stone by the road: "Jefferson Davis Monument" stood among Social Circle's parks. A national one is a place to go. */
const A_MARKER = /(?<!\bnational )(?:monument|memorial)$/i;
/** Libraries for members, students or lawyers. College Park's branch is a public one. */
const NO_LIBRARY =
  /law library|tool library|reading room|media center|high school|historical society|genealog|\bcollege\b(?! park)/i;
const firstWord = (name: string) =>
  name
    .trim()
    .split(/[\s-]+/)[0]
    ?.toLowerCase();

/**
 * Whether an everyday place is what its kind says (phase1682). The map's
 * "library" is also a law school's, a hospital's and a botanical garden's, a
 * fifth of them: only one that stands at a public branch counts, or close by
 * one of the same first word (the list's point is the street address, the
 * map's the building), or one that says it is public — Smyrna's own is on no
 * state's list. PURE.
 */
export function isOfItsKind(
  kind: string,
  p: NamedPoint,
  branches: readonly LibraryBranch[],
): boolean {
  if (CLOSED_CHAIN.test(p.name)) return false;
  if (kind === 'Park')
    return ![NO_PARK, ONE_THING, A_BUILDING, A_MARKER, /\bHOA\b/].some((no) => no.test(p.name));
  if (kind !== 'Library' || /\bpublic library\b/i.test(p.name)) return true;
  if (NO_LIBRARY.test(p.name)) return false;
  return branches.some((b) => {
    if (Math.abs(b.lat - p.lat) > 0.05) return false;
    const miles = haversineMiles(p, b);
    return miles <= 0.2 || (miles <= 3 && firstWord(b.name) === firstWord(p.name));
  });
}

/** What half the libraries are called: no sign that two names are one library's. */
const LIBRARY_WORDS =
  /^(?:library|branch|public|memorial|county|regional|headquarters|central|the|of|and|at)$/;
const ownWords = (name: string) =>
  (name.toLowerCase().match(/[a-z]{2,}/g) ?? []).filter((w) => !LIBRARY_WORDS.test(w));
/** "PEACHTREE CITY LIBRARY" → "Peachtree City Library". */
const inCapitals = (name: string) =>
  name
    .toLowerCase()
    .replace(/(^|[\s./(-])([a-z])/g, (_, before, letter) => before + letter.toUpperCase());
/** A page prints no name longer than this. */
const NAME_MOST = 30;

/**
 * A library by the name the federal list has for the branch it stands on,
 * where that one is named for its town and the map's has nothing of it: the
 * map's is then an old one, or its system's. Peachtree City Library was "M.T.
 * Allen Memorial Library" there, Pooler's "West Chatham Branch Library"
 * (phase1686). PURE.
 */
export function libraryName(p: NamedPoint, branches: readonly LibraryBranch[]): string {
  const near = branches
    .filter((b) => Math.abs(b.lat - p.lat) < 0.01 && haversineMiles(p, b) <= 0.2)
    .sort((a, b) => haversineMiles(p, a) - haversineMiles(p, b))[0];
  const theirs = near?.name.trim() ?? '';
  const town = near?.town?.trim().toLowerCase();
  if (!town || !theirs.toLowerCase().startsWith(town) || !/\blibrary$/i.test(theirs)) return p.name;
  const own = ownWords(p.name);
  if (theirs.length > NAME_MOST || ownWords(theirs).some((w) => own.includes(w))) return p.name;
  return inCapitals(theirs);
}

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
