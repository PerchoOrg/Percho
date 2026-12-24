/**
 * Which film targets a community batch takes next (phase1029).
 *
 * Owner 2026-12-13 on the growth plan: 「批量跑」 — the phase's communities
 * by rank, a batch at a time. A target is ready for the pipeline when it is
 * a form the community film can show (amenities, or a new community: a plain
 * neighbourhood or a building has no act of its own and fails the plan with
 * `no_community_footage`), its city has a film on show, and the Percho row
 * has is the same place. `film_targets.community_id` was set by name alone:
 * "Morningside" (Atlanta) points at Morningside in Alpharetta, 30 km off;
 * "St Ives" at a second row beside the filmed `st-ives`; "Polo Golf and
 * Country Club" at a county plat, "… Phase 6 Sheet 2". So the row is chosen
 * here (`pickRow`), among the rows of that name near the target's sales.
 *
 * Pure; `scripts/admin/film-target-queue.ts` reads the rows.
 */

import { normalizeSubdivision } from './build';
import type { TargetForm } from './targets';

/** A master-planned community's row can sit 2 km from its sales' middle (Windward 2.3). */
export const SAME_COMMUNITY_KM = 3;

export const FILMABLE_FORMS: ReadonlySet<TargetForm> = new Set(['amenity', 'new']);

export interface QueueRow {
  id: string;
  slug: string;
  name: string;
  lat: number | null;
  lng: number | null;
  /** `county_gis` rows are plats: one phase or pod of a community. */
  source: string | null;
  /** The row's postal city, where the reader asked for it. */
  city?: string | null;
}

export interface QueueTarget {
  /** The feed's normalised subdivision name. */
  fmlsKey: string;
  name: string;
  city: string;
  form: TargetForm | null;
  rank: number;
  lat: number | null;
  lng: number | null;
  /** The Percho row that is this community (`pickRow`), when there is one. */
  row: QueueRow | null;
}

export type Held = 'no_row' | 'form' | 'city_has_no_film' | 'started';

export interface QueueInput {
  targets: QueueTarget[];
  /** Lower-cased names of the cities with a film on show. */
  citiesOnShow: ReadonlySet<string>;
  /** Community ids with a tour run of any kind: filmed, on a board, or failed. */
  started: ReadonlySet<string>;
  /** Lower-cased city names to keep to; empty for every city. */
  onlyCities?: ReadonlySet<string>;
  /** Lower-cased city names left for a later wave. */
  exceptCities?: ReadonlySet<string>;
}

export function kmBetween(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const h =
    Math.sin(rad(bLat - aLat) / 2) ** 2 +
    Math.cos(rad(aLat)) * Math.cos(rad(bLat)) * Math.sin(rad(bLng - aLng) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

/** "Del Webb at Chateau Elan" is the feed's "Del Webb Chateau Elan". */
const plain = (name: string) =>
  name
    .split(' ')
    .filter((w) => !/^(at|of|on|in|the|and)$/.test(w))
    .join(' ');

/** Whether a row carries the target's own name, not a longer or shorter form of it. PURE. */
export function sameName(fmlsKey: string, rowName: string): boolean {
  return plain(normalizeSubdivision(rowName)) === plain(fmlsKey);
}

/**
 * The Percho row a target is: of its name (or the longer / shorter form of
 * it — "St Ives Country Club" for the feed's "St Ives") within
 * SAME_COMMUNITY_KM of its sales. Of several, the one already worked on, so
 * a filmed community is never filmed again under a second row; then the
 * exact name, a row that is not a plat, the shorter slug, the nearer.
 */
export function pickRow(
  target: Pick<QueueTarget, 'fmlsKey' | 'lat' | 'lng'>,
  rows: QueueRow[],
  started: ReadonlySet<string>,
): QueueRow | null {
  const { lat, lng } = target;
  const key = plain(target.fmlsKey);
  if (lat === null || lng === null || !key) return null;
  const near = rows.flatMap((row) => {
    if (row.lat === null || row.lng === null) return [];
    const name = plain(normalizeSubdivision(row.name));
    const exact = name === key;
    const akin =
      key.length >= 6 && name.length >= 6 && (name.startsWith(key) || key.startsWith(name));
    if (!exact && !akin) return [];
    const km = kmBetween(lat, lng, row.lat, row.lng);
    return km <= SAME_COMMUNITY_KM ? [{ row, exact, km }] : [];
  });
  const order = (c: (typeof near)[number]) => [
    started.has(c.row.id) ? 0 : 1,
    c.exact ? 0 : 1,
    c.row.source === 'county_gis' ? 1 : 0,
    c.row.slug.length,
    c.km,
  ];
  near.sort((a, b) => {
    const [x, y] = [order(a), order(b)];
    for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return (x[i] ?? 0) - (y[i] ?? 0);
    return 0;
  });
  return near[0]?.row ?? null;
}

/** Why a target is not taken, or null when it is ready. */
export function heldBecause(t: QueueTarget, input: QueueInput): Held | null {
  if (!t.form || !FILMABLE_FORMS.has(t.form)) return 'form';
  if (!input.citiesOnShow.has(t.city.toLowerCase())) return 'city_has_no_film';
  if (!t.row) return 'no_row';
  if (input.started.has(t.row.id)) return 'started';
  return null;
}

/** The targets in the asked cities, by rank: those ready, and those held with why. */
export function queueTargets(input: QueueInput): {
  ready: QueueTarget[];
  held: Array<{ target: QueueTarget; why: Held }>;
} {
  const ready: QueueTarget[] = [];
  const held: Array<{ target: QueueTarget; why: Held }> = [];
  for (const t of [...input.targets].sort((a, b) => a.rank - b.rank)) {
    const city = t.city.toLowerCase();
    if (input.onlyCities?.size && !input.onlyCities.has(city)) continue;
    if (input.exceptCities?.has(city)) continue;
    const why = heldBecause(t, input);
    if (why) held.push({ target: t, why });
    else ready.push(t);
  }
  return { ready, held };
}

/** How far a target's own name is looked for beyond `pickRow`'s reach. */
export const OWN_NAME_KM = 8;

/** What a county or a seed adds to a name without making it another place's. */
const NO_OTHER_PLACE = /^(master|subdivision|sub|community|phase|unit|section)$/;

/** One letter added, dropped or changed: "Hunters Glen" / "Hunters Glenn", "Farms" / "Farm". */
function oneLetterApart(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  return (
    a.slice(i + 1) === b.slice(i + 1) ||
    a.slice(i + 1) === b.slice(i) ||
    a.slice(i) === b.slice(i + 1)
  );
}

/**
 * Whether a row of a longer or shorter name is still the target: the names
 * differ only by the city's own name, a county's filing word, or a letter.
 * "Mirror Lake Villa Rica" is Mirror Lake in Villa Rica; "Chestatee Bend" is
 * not Chestatee. PURE.
 */
export function nearlySameName(fmlsKey: string, rowName: string, city: string): boolean {
  const cityWords = new Set(city.toLowerCase().split(/\s+/));
  const bare = (name: string) =>
    plain(name)
      .split(' ')
      .filter((w) => !cityWords.has(w) && !NO_OTHER_PLACE.test(w))
      .join(' ');
  const a = bare(fmlsKey);
  const b = bare(normalizeSubdivision(rowName));
  if (!a || !b) return false;
  return a === b || (Math.min(a.length, b.length) >= 8 && oneLetterApart(a, b));
}

/**
 * The row a target keeps, of the one `pickRow` found (phase1235 — the owner,
 * asked how the 242 targets with a like-named row should be settled: 「你来定」,
 * on my rule of a new row when in doubt). A row whose film has been started
 * stays the target's whatever its name: that is done. Otherwise the row must
 * carry the target's own name, or nearly; a plat's row, or one of another
 * name ("Vinings Run" for Vinings), is let go, and the target is given a row
 * of its own. PURE.
 */
export function settleRow(
  target: Pick<QueueTarget, 'fmlsKey' | 'city'>,
  picked: QueueRow | null,
  started: ReadonlySet<string>,
  nameIssue: (name: string) => string | null,
): QueueRow | null {
  if (!picked) return null;
  if (started.has(picked.id)) return picked;
  if (nameIssue(picked.name)) return null;
  return sameName(target.fmlsKey, picked.name) ||
    nearlySameName(target.fmlsKey, picked.name, target.city)
    ? picked
    : null;
}

/**
 * The target's own row farther off than `pickRow` reaches: of its exact name,
 * in its city, within OWN_NAME_KM (Inverness at Sugarloaf's row stands 5.3 km
 * from the middle of its sales). The nearest; null when there is none. PURE.
 */
export function ownRowFarther(
  target: Pick<QueueTarget, 'fmlsKey' | 'city' | 'lat' | 'lng'>,
  rows: readonly QueueRow[],
  nameIssue: (name: string) => string | null,
): QueueRow | null {
  const { lat, lng } = target;
  if (lat === null || lng === null) return null;
  let nearest: { row: QueueRow; km: number } | null = null;
  for (const row of rows) {
    if (row.lat === null || row.lng === null || !row.city) continue;
    if (row.city.toLowerCase() !== target.city.toLowerCase()) continue;
    if (!sameName(target.fmlsKey, row.name) || nameIssue(row.name)) continue;
    const km = kmBetween(lat, lng, row.lat, row.lng);
    if (km <= OWN_NAME_KM && (!nearest || km < nearest.km)) nearest = { row, km };
  }
  return nearest?.row ?? null;
}

/** "Cresswind At Twin Lakes" as a place is written: its small words small. PURE. */
export function tidyName(name: string): string {
  return name.trim().replace(/ (At|On|Of|The|In|And) /g, (word) => word.toLowerCase());
}
