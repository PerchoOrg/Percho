/**
 * The communities near each place on the page after a film (phase1338): what a
 * tap on a place's card on the map opens.
 *
 * Owner 2026-12-26, on a card with more photographs, the address and the
 * reviews: 「这跟google有什么区别 我们可以给入口但是不要copy 所有的google的内容来」,
 * and on `/demos/last-page-v2`: 「附近别的社区+google的入口 都要」. Which other
 * communities are also near a place somebody likes, and what each costs, is
 * what Google cannot say; the rest is one line that goes there.
 *
 * Only communities on show (the set Search and the map hold), nearest first,
 * within three miles, six a place. The distance is from the place to the
 * community's point, as a place's own is.
 */
import { type CommunityListCard, fetchCommunityListCards } from '@/lib/communities/list';
import { communityPriceCell } from '@/lib/feed/glance';
import { photoSizedUrl } from '@/lib/photos/sizes';
import { formatDistance } from '@/lib/poi/tour-orchestrator/clip-label';
import { readByIds } from '@/lib/supabase/paginate';
import { createAnonClient } from '@/lib/supabase/server';
import { communityProfileResearchSchema } from '@/lib/zod/community-profile';

/** Farther than this a community is not "near" a shop or a park. */
export const NEAR_PLACE_M = 3 * 1609.344;
export const NEAR_PLACE_MAX = 6;

type At = { lat: number; lng: number };

export interface NearCommunityDTO {
  slug: string;
  name: string;
  lat: number;
  lng: number;
  photoUrl: string;
  /** Its card's own figure: "$725K", the median price. */
  price?: string;
}

/** Metres between two points; short distances, so a flat approximation. */
export function metres(a: At, b: At): number {
  const dy = (a.lat - b.lat) * 111_320;
  const dx = (a.lng - b.lng) * 111_320 * Math.cos((a.lat * Math.PI) / 180);
  return Math.hypot(dx, dy);
}

/** The nearest of `communities` to a place, each with how far it is. PURE. */
export function nearestCommunities<T extends At & { slug: string }>(
  place: At,
  communities: readonly T[],
): { slug: string; distance: string }[] {
  return communities
    .map((c) => ({ slug: c.slug, m: metres(place, c) }))
    .filter((c) => c.m <= NEAR_PLACE_M)
    .sort((a, b) => a.m - b.m)
    .slice(0, NEAR_PLACE_MAX)
    .map((c) => ({
      slug: c.slug,
      // A community the place stands in is not "0.0 mi" from it.
      distance: formatDistance(Math.max(c.m, 0.1 * 1609.344)),
    }));
}

type Shown = CommunityListCard & At & { coverPath: string };

/** `here`: the community whose page it is, which is not near itself. */
export async function communitiesNearPlaces(
  places: readonly (At & { id: string })[],
  here?: string,
): Promise<{
  near: Map<string, { slug: string; distance: string }[]>;
  communities: NearCommunityDTO[];
}> {
  const shown = (await fetchCommunityListCards()).filter(
    (c): c is Shown => c.id !== here && c.lat !== null && c.lng !== null && c.coverPath !== null,
  );
  const near = new Map(places.map((p) => [p.id, nearestCommunities(p, shown)]));
  const named = new Set([...near.values()].flatMap((l) => l.map((c) => c.slug)));
  const chosen = shown.filter((c) => named.has(c.slug));
  if (chosen.length === 0) return { near, communities: [] };

  const sb = createAnonClient();
  const rows = await readByIds(
    chosen.map((c) => c.id),
    (batch, from, to) =>
      sb
        .from('communities')
        .select(
          'id, priceRange:profile->priceRange, cityPrice:profile->cityPrice, estimate:profile->estimate, homeValue:profile->homeValue',
        )
        .in('id', batch)
        .order('id')
        .range(from, to),
  );
  const price = new Map<string, string>();
  for (const { id, ...parts } of rows) {
    // A part the profile does not have comes back null.
    const has = Object.fromEntries(Object.entries(parts).filter(([, v]) => v !== null));
    const profile = communityProfileResearchSchema.safeParse(has);
    const cell = profile.success ? communityPriceCell(profile.data) : null;
    if (cell) price.set(id, cell.value);
  }
  return {
    near,
    communities: chosen.map((c) => {
      const p = price.get(c.id);
      return {
        slug: c.slug,
        name: c.name,
        lat: c.lat,
        lng: c.lng,
        photoUrl: photoSizedUrl(c.coverPath, 'coverWide'),
        ...(p ? { price: p } : {}),
      };
    }),
  };
}
