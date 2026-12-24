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

/** How far a row of a like name is looked for before a target is given a row of its own. */
export const LIKE_NAME_KM = 8;

/** Words too common in a community's name to tell two of them apart. */
const COMMON_WORD =
  /^(park|place|club|village|estates?|heights|station|towers?|pointe?|farms?|creek|ridge|lake|hills?|city|north|south|east|west|the|at|of|on|and|homes?|townhomes?|condos?|condominiums?)$/;

/**
 * The row that stands in the way of making a new one for a target (phase1233):
 * a row within LIKE_NAME_KM whose name is the target's, or holds every telling
 * word of it — "The Realm Master Condo" for Realm, "Village at Brooks" for
 * Brooks Village, the target's own row five kilometres from its sales. It may
 * be the same place under another name; a person says. Null when nothing is.
 * PURE.
 */
export function rowConflict(
  target: Pick<QueueTarget, 'fmlsKey' | 'lat' | 'lng'>,
  rows: readonly QueueRow[],
): QueueRow | null {
  const { lat, lng } = target;
  if (lat === null || lng === null) return null;
  const words = target.fmlsKey.split(' ').filter((w) => w.length >= 4 && !COMMON_WORD.test(w));
  let nearest: { row: QueueRow; km: number } | null = null;
  for (const row of rows) {
    if (row.lat === null || row.lng === null) continue;
    const km = kmBetween(lat, lng, row.lat, row.lng);
    if (km > LIKE_NAME_KM) continue;
    const name = normalizeSubdivision(row.name);
    const like =
      name === target.fmlsKey || (words.length > 0 && words.every((w) => name.includes(w)));
    if (like && (!nearest || km < nearest.km)) nearest = { row, km };
  }
  return nearest?.row ?? null;
}

/** "Cresswind At Twin Lakes" as a place is written: its small words small. PURE. */
export function tidyName(name: string): string {
  return name.trim().replace(/ (At|On|Of|The|In|And) /g, (word) => word.toLowerCase());
}
