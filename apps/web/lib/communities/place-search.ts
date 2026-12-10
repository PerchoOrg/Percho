/**
 * The admin's place box (phase871 — owner: 「加一个输入框输入后自动匹配库里的
 * 城市和社区 然后通过管线开始添加」): the cities and communities in Percho's
 * library whose names match what was typed, each with whether the film
 * pipeline has started on it.
 *
 * Cities come from `city_geo_units` (every city the communities sit in) and
 * `cities` (the ones the pipeline has a row for, by slug); communities from
 * `communities`. A city the pipeline has no row for is added by `addCity`
 * when its film is started.
 */

import { citySlug } from '@/lib/cities/add-city';
import type { createServiceClient } from '@/lib/supabase/server';

export type PlaceMatch = {
  kind: 'city' | 'community';
  /** `cities.id` / `communities.id`; null for a city the pipeline has no row for. */
  id: string | null;
  name: string;
  /** A community's city. */
  city: string | null;
  state: string | null;
  /** A city's communities in the library. */
  communities: number | null;
  /** The pipeline has run on it at least once. */
  started: boolean;
};

const CITIES = 5;
const COMMUNITIES = 8;

type Sb = ReturnType<typeof createServiceClient>;

/** Names starting with what was typed first, then by `rank`, then by name. */
function rankMatches<T extends { name: string }>(rows: T[], q: string, rank: (r: T) => number) {
  const lq = q.toLowerCase();
  return [...rows].sort((a, b) => {
    const pa = a.name.toLowerCase().startsWith(lq) ? 0 : 1;
    const pb = b.name.toLowerCase().startsWith(lq) ? 0 : 1;
    return pa - pb || rank(b) - rank(a) || a.name.localeCompare(b.name);
  });
}

export async function searchPlaces(sb: Sb, q: string): Promise<PlaceMatch[]> {
  const like = `%${q}%`;
  const [units, cities, communities] = await Promise.all([
    sb
      .from('city_geo_units')
      .select('name, state, community_count')
      .eq('level', 'city')
      .ilike('name', like)
      .limit(40),
    sb.from('cities').select('id, name, state').ilike('name', like).limit(40),
    sb.from('communities').select('id, name, city, state').ilike('name', like).limit(60),
  ]);
  for (const r of [units, cities, communities]) {
    if (r.error) throw new Error(`place search failed: ${r.error.message}`);
  }

  // One entry per city, keyed by the slug a `cities` row carries.
  const byCity = new Map<string, PlaceMatch>();
  for (const u of units.data ?? []) {
    byCity.set(citySlug(u.name, u.state), {
      kind: 'city',
      id: null,
      name: u.name,
      city: null,
      state: u.state,
      communities: u.community_count,
      started: false,
    });
  }
  for (const c of cities.data ?? []) {
    const key = citySlug(c.name, c.state);
    const unit = byCity.get(key);
    byCity.set(key, {
      kind: 'city',
      id: c.id,
      name: c.name,
      city: null,
      state: c.state,
      communities: unit?.communities ?? null,
      started: false,
    });
  }

  const cityIds = [...byCity.values()].flatMap((c) => c.id ?? []);
  const communityRows = communities.data ?? [];
  const [cityRuns, communityRuns] = await Promise.all([
    cityIds.length
      ? sb.from('city_tour_runs').select('city_id').in('city_id', cityIds)
      : Promise.resolve({ data: [], error: null }),
    communityRows.length
      ? sb
          .from('community_tour_runs')
          .select('community_id')
          .in(
            'community_id',
            communityRows.map((c) => c.id),
          )
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (cityRuns.error) throw new Error(`place search failed: ${cityRuns.error.message}`);
  if (communityRuns.error) throw new Error(`place search failed: ${communityRuns.error.message}`);
  const ran = new Set([
    ...(cityRuns.data ?? []).map((r) => r.city_id),
    ...(communityRuns.data ?? []).map((r) => r.community_id),
  ]);

  const cityMatches = rankMatches(
    [...byCity.values()].map((c) => ({ ...c, started: !!c.id && ran.has(c.id) })),
    q,
    (c) => c.communities ?? 0,
  ).slice(0, CITIES);
  const communityMatches = rankMatches(
    communityRows.map(
      (c): PlaceMatch => ({
        kind: 'community',
        id: c.id,
        name: c.name,
        city: c.city,
        state: c.state,
        communities: null,
        started: ran.has(c.id),
      }),
    ),
    q,
    (c) => (c.started ? 1 : 0),
  ).slice(0, COMMUNITIES);
  return [...cityMatches, ...communityMatches];
}
