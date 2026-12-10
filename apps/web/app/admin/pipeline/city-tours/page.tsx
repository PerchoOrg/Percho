/**
 * /admin/pipeline/city-tours — the City Tour index (phase318). Rows link to
 * /admin/pipeline/city-tours/[id].
 *
 * The same table as the Community Tour index (`CommunityNearbyTable`, owner:
 * "start with table following the pattern from others, dont show the title
 * again" — the tab already names the page). Its counters come from the city
 * tables, folded by the same `foldTourActivity`; the city id rides in the
 * `community_id` slot those row types name.
 *
 * Cities are few, so everything is read and searched in the browser.
 *
 * phase871.1: read with `createUncachedServiceClient`, as every /admin page
 * now is. With the cached client, a visit by the tab bar (a client navigation)
 * got the cities query out of Next's fetch cache — the owner saw 8 cities until
 * a reload showed 10; on the day of the fix it served 1, from mid-November.
 */

import { loadFilmSummaries, loadOpenMacSteps, pickFilms } from '@/lib/communities/tour-films';
import {
  foldTourActivity,
  newerTimestamp,
  sortByLastActivity,
  tourState,
} from '@/lib/communities/tour-index';
import { filmThumb } from '@/lib/communities/tour-watches';
import { createUncachedServiceClient } from '@/lib/supabase/server';
import { formatAge } from '@/lib/worker-hub/format';
import { AddPlace } from '../../_components/AddPlace';
import CommunityNearbyTable, {
  type CommunityNearbyRow,
} from '../community-nearby/CommunityNearbyTable';

export const dynamic = 'force-dynamic';

export default async function AdminCityToursPage() {
  const sb = createUncachedServiceClient();
  const [cities, runs, assemblies, pois, macSteps] = await Promise.all([
    sb.from('cities').select('id, name, state, updated_at').order('name'),
    sb.from('city_tour_runs').select('city_id, status, updated_at'),
    sb
      .from('city_tour_assemblies')
      .select('id, city_id, status, created_at, updated_at, error, cf_stream_uid'),
    sb.from('city_pois').select('city_id, status'),
    loadOpenMacSteps(sb),
  ]);
  for (const r of [cities, runs, assemblies, pois]) {
    if (r.error) throw new Error(`city tour index query failed: ${r.error.message}`);
  }

  const asCommunity = <T extends { city_id: string }>(rows: T[] | null) =>
    (rows ?? []).map(({ city_id, ...rest }) => ({ ...rest, community_id: city_id }));
  const activity = foldTourActivity({
    runs: asCommunity(runs.data),
    assemblies: asCommunity(assemblies.data),
    pois: asCommunity(pois.data),
  });
  const picks = pickFilms((assemblies.data ?? []).map((a) => ({ ...a, placeId: a.city_id })));
  const summaries = await loadFilmSummaries(
    sb,
    'city_tour_assemblies',
    [...picks.values()].map((p) => p.id),
  );

  const now = Date.now();
  const rows: CommunityNearbyRow[] = (cities.data ?? []).map((c) => {
    const a = activity.get(c.id);
    const pick = picks.get(c.id);
    const summary = pick ? summaries.get(pick.id) : undefined;
    const lastActivityAt = newerTimestamp(a?.lastActivityAt ?? null, c.updated_at);
    return {
      id: c.id,
      name: c.name,
      city: null,
      state: c.state,
      stage: a?.stage ?? null,
      runCount: a?.runCount ?? 0,
      cut: pick && summary ? { ...summary, offAir: pick.offAir } : null,
      review: pick?.review ?? false,
      macStep: macSteps.get(c.id) ?? null,
      lastActivityAt,
      lastActivityLabel: formatAge(lastActivityAt, now),
      film: tourState(a, now),
      thumb: filmThumb(pick?.uid),
    };
  });

  const withFilm = rows.filter((r) => r.cut && !r.cut.offAir).length;
  return (
    <div className="space-y-4">
      <p className="text-xs text-ink2">
        {`${rows.length} cit${rows.length === 1 ? 'y' : 'ies'} · ${withFilm} with a film on show.`}
      </p>
      <AddPlace />
      <CommunityNearbyTable rows={sortByLastActivity(rows)} kind="city" />
    </div>
  );
}
