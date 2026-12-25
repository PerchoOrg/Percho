/**
 * Which tracks the films already have (phase1276).
 *
 * Owner 2026-12-25: 「改规则尽量避免重复」. The plan spread the music over the
 * films that had been RENDERED, and a batch plans every film before one of
 * them is: 66 of 131 films waiting to go out had been handed the same two
 * tracks, the two the library had used least on the morning they were planned.
 * A film's music is taken from the moment it is planned, so a plan counts here
 * the same as a cut does.
 */

import { isOffAir } from '../poi/tour-steps/assemble';
import { tourScopeOf } from '../poi/tour-steps/scope';
import { readAllPages } from '../supabase/paginate';
import type { createServiceClient } from '../supabase/server';

type Db = ReturnType<typeof createServiceClient>;

/** One cut's or one plan's music. */
export interface FilmMusic {
  /** `community <id>` or `city <id>` — whose film it is. */
  entity: string;
  /** The film: the entity's own, or an agent's Spotlight on it. */
  film: string;
  /** `<city>|<state>` — films of one city play side by side. */
  place: string | null;
  at: string;
  /** Its track, and the second one a long city film changes to. */
  paths: string[];
  /** True for a cut that went out, false for a plan still to be rendered. */
  shipped: boolean;
}

/** The tracks a film's `bgm` names: the first, and the one it changes to. */
export function tracksOf(bgm: unknown): string[] {
  const b = (bgm ?? {}) as { path?: unknown; next?: { path?: unknown } | null };
  return [b.path, b.next?.path].filter((p): p is string => typeof p === 'string' && p !== '');
}

/**
 * How many OTHER films have each track: all of them, and those of the same
 * city. A film counts once, by its newest row — the cut it plays, or the plan
 * that is about to replace it. PURE.
 */
export function tracksInUse(
  rows: readonly FilmMusic[],
  self: { entity: string; place: string | null },
): { usage: Record<string, number>; near: Record<string, number> } {
  const newest = new Map<string, FilmMusic>();
  for (const r of rows) {
    if (r.entity === self.entity) continue;
    const cur = newest.get(r.film);
    if (!cur || Date.parse(r.at) > Date.parse(cur.at)) newest.set(r.film, r);
  }
  const usage: Record<string, number> = {};
  const near: Record<string, number> = {};
  for (const r of newest.values()) {
    for (const p of new Set(r.paths)) {
      usage[p] = (usage[p] ?? 0) + 1;
      if (self.place && r.place === self.place) near[p] = (near[p] ?? 0) + 1;
    }
  }
  return { usage, near };
}

/** The track the film last went out with. PURE. */
export function shippedTrack(rows: readonly FilmMusic[], entity: string): string | null {
  let last: FilmMusic | null = null;
  for (const r of rows) {
    if (r.entity !== entity || !r.shipped || r.paths.length === 0) continue;
    if (!last || Date.parse(r.at) > Date.parse(last.at)) last = r;
  }
  return last?.paths[0] ?? null;
}

export const placeKey = (city: string | null | undefined, state: string | null | undefined) =>
  city ? `${city}|${state ?? ''}`.toLowerCase() : null;

/** A plan with no board yet: a batch opens its boards after its last plan. */
const PLANNED_WITHIN_MS = 24 * 3600 * 1000;
const IDS = 100;

/** Every film's cuts, and the plans on their way to being one. */
export async function readFilmMusic(sb: Db): Promise<FilmMusic[]> {
  const out: FilmMusic[] = [];
  const since = new Date(Date.now() - PLANNED_WITHIN_MS).toISOString();
  type Cut = {
    owner: string;
    agent_film_id?: string | null;
    bgm: unknown;
    created_at: string;
    place: { city: string | null; state: string | null } | null;
  };
  type Plan = {
    id: string;
    owner: string;
    bgm: unknown;
    trial: unknown;
    updated_at: string;
  } & Pick<Cut, 'place'>;

  for (const kind of ['community', 'city', 'area'] as const) {
    // One reading for every kind: the city tables are the community ones with
    // `city_id`, a metro area's the city's with `metro_area_id` (phase1303),
    // and a city's or an area's own name is its place.
    // biome-ignore lint/suspicious/noExplicitAny: table and columns vary by kind; the rows are typed on the way out
    const db = sb as any;
    const scope = tourScopeOf(kind);
    const cuts = scope.assembliesTable;
    const runs = scope.runsTable;
    const place =
      kind === 'community'
        ? 'place:communities(city, state)'
        : `place:${scope.entityTable}(city:name, state)`;
    const owner = `owner:${scope.idColumn}`;

    const cutRows = await readAllPages<Cut>((from, to) =>
      db
        .from(cuts)
        .select(
          `${owner}, bgm, created_at${kind === 'community' ? ', agent_film_id' : ''}, ${place}`,
        )
        .not('bgm', 'is', null)
        .neq('status', 'failed')
        .order('id')
        .range(from, to),
    );
    for (const c of cutRows) {
      // An off-air cut plays nowhere; if it is waiting to be seen, its plan
      // is among the open boards below.
      if (isOffAir(c.created_at)) continue;
      const entity = `${kind} ${c.owner}`;
      out.push({
        entity,
        film: c.agent_film_id ? `spotlight ${c.agent_film_id}` : entity,
        place: placeKey(c.place?.city, c.place?.state),
        at: c.created_at,
        paths: tracksOf(c.bgm),
        shipped: true,
      });
    }

    const boards = await readAllPages<{ run_id: string }>((from, to) =>
      db
        .from('film_boards')
        .select('run_id')
        .eq('kind', kind)
        .not('state', 'in', '(closed,show)')
        .order('id')
        .range(from, to),
    );
    const plan = `id, ${owner}, updated_at, bgm:step_results->photos->bgm, trial:step_results->trial, ${place}`;
    const plans = new Map<string, Plan>();
    for (let i = 0; i < boards.length; i += IDS) {
      const { data, error } = await db
        .from(runs)
        .select(plan)
        .in(
          'id',
          boards.slice(i, i + IDS).map((b) => b.run_id),
        );
      if (error) throw new Error(`planned music read failed: ${error.message}`);
      for (const r of (data ?? []) as Plan[]) plans.set(r.id, r);
    }
    const fresh = await readAllPages<Plan>((from, to) =>
      db
        .from(runs)
        .select(plan)
        .eq('status', 'tagging')
        .gte('updated_at', since)
        .order('id')
        .range(from, to),
    );
    for (const r of fresh) plans.set(r.id, r);
    for (const r of plans.values()) {
      const paths = tracksOf(r.bgm);
      if (r.trial || paths.length === 0) continue;
      const entity = `${kind} ${r.owner}`;
      out.push({
        entity,
        film: entity,
        place: placeKey(r.place?.city, r.place?.state),
        at: r.updated_at,
        paths,
        shipped: false,
      });
    }
  }
  return out;
}
