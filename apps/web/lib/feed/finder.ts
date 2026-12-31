/**
 * The Search finder, answered on the server (phase780).
 *
 * Owner, 2026-12-07: 「要把fmls计算的数据做成community层面的property并存储在
 * 数据库的表里 ！ 不然filtering用啥来做呢？」 — the figures are stored per
 * community (`community_home_facts`, carried into `communities.profile`), and
 * a search is answered here from what the database holds rather than from the
 * copy a phone happens to have.
 *
 * The rules are `@percho/shared/finder`'s, the ones the phone keeps for when
 * it cannot reach this; a place is read as the score reads it, as on the
 * phone (`communityItem`). So the two cannot give different answers to the
 * same rows.
 */
import type { PoolCommunityDTO } from '@/lib/feed/community-pool';
import { type FinderFilters, type FinderKind, findPlaces } from '@percho/shared/finder';
import { communityItem } from '@percho/shared/recommend';

/** The ids of the communities that pass, in the order given. */
export function findCommunities(
  communities: readonly PoolCommunityDTO[],
  filters: FinderFilters,
  kind: FinderKind,
): string[] {
  const places = communities.map((c) => ({
    id: c.id,
    city: c.city,
    state: c.state,
    features: communityItem(c),
    ...(c.priceRange ? { priceRange: c.priceRange } : {}),
  }));
  return findPlaces(places, filters, kind).map((p) => p.id);
}
