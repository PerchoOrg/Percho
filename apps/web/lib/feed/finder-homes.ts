/**
 * The body of `/api/mobile/finder/homes` (phase1653): every home for sale and
 * under contract in the filmed communities, and what each community is found
 * by, for the phone to answer its filters from.
 */
import { loadCatalogue } from '@/lib/feed/ranked/catalogue';
import { highSchools, liveHomeOf } from '@/lib/listings/live-homes';
import { readByIds } from '@/lib/supabase/paginate';
import { createUncachedServiceClient } from '@/lib/supabase/server';
import { SEARCH_AMENITIES } from '@percho/shared/community-profile';
import { type LiveHomesDTO, toRow } from '@percho/shared/finder-homes';

/** The widest: every filmed community, which is what Search and the agent's Picks find among. */
const STAGE = 4;

/** `ids`: with which listing each home is, for the agent's Homes for sale (phase1668). */
export async function readLiveHomes({ ids: named = false } = {}): Promise<LiveHomesDTO> {
  const at = new Date().toISOString();
  const { communities } = await loadCatalogue({ stage: STAGE, homes: false });
  const ids = communities.map((c) => c.id);
  const county = new Map(communities.map((c) => [c.id, c.county]));
  const db = createUncachedServiceClient();
  const [rows, facts] = await Promise.all([
    readByIds(ids, (batch, from, to) =>
      db
        .from('listings')
        .select(
          'id, community_id, status, price, beds, baths, sqft, lot_size, year_built, kind:home_details->kind, main_beds:home_details->levels->main->beds, stories:home_details->features->stories, basement:home_details->features->basement, garage:home_details->garageSpaces, private_pool:home_details->privatePool, pool:home_details->features->pool, shared:home_details->communityFeatures, condition:home_details->features->condition, hoa:home_details->hoa, high:home_details->schools->>high',
        )
        .in('community_id', batch)
        .in('status', ['active', 'pending'])
        .order('id')
        .range(from, to),
    ),
    readByIds(ids, (batch, from, to) =>
      db
        .from('community_home_facts')
        .select('community_id, search_amenities')
        .in('community_id', batch)
        .order('community_id')
        .range(from, to),
    ),
  ]);

  const countyOf = (r: { community_id: string | null }) => county.get(r.community_id ?? '');
  const keyOf = highSchools(rows.map((r) => ({ high: r.high, county: countyOf(r) })));
  const has = new Map(facts.map((f) => [f.community_id, f.search_amenities]));
  const places: LiveHomesDTO['places'] = Object.fromEntries(
    ids.map((id) => [
      id,
      {
        has: SEARCH_AMENITIES.filter((a) => has.get(id)?.includes(a)),
        homes: [],
      },
    ]),
  );
  const schoolAt = new Map<string, number>();
  for (const r of rows) {
    const home = liveHomeOf(r);
    const high = keyOf(r.high, countyOf(r));
    if (!home || !r.community_id) continue;
    if (high && !schoolAt.has(high)) schoolAt.set(high, schoolAt.size);
    const row = toRow({ ...home, high }, schoolAt);
    places[r.community_id]?.homes.push(named ? [...row, r.id] : row);
  }
  return { at, schools: [...schoolAt.keys()], places };
}
