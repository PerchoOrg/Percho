/** The reviews on the Requests page; kept for the request, as the tab counts them too. */
import { areaPlaceLink, areaPlaces } from '@/lib/cities/area-places';
import { createUncachedServiceClient } from '@/lib/supabase/server';
import { cache } from 'react';
import type { ReviewListRow } from '../_components/ReviewList';
import { day } from '../_components/words';

const COLUMNS =
  'id, rating, dimensions, body, status, updated_at, communities ( name, city, slug ), cities ( name, slug )';

/** Every review still waiting, however old, then the newest 50 of the rest: one nobody has read must not scroll out. */
export const readReviews = cache(async (): Promise<ReviewListRow[]> => {
  const sb = createUncachedServiceClient();
  const [waiting, read, areas] = await Promise.all([
    sb
      .from('community_reviews')
      .select(COLUMNS)
      .eq('status', 'pending')
      .order('updated_at', { ascending: true })
      .limit(100),
    sb
      .from('community_reviews')
      .select(COLUMNS)
      .neq('status', 'pending')
      .order('updated_at', { ascending: false })
      .limit(50),
    // A review of a metro area (phase1467) names its area.
    areaPlaces(sb, 'community_reviews'),
  ]);
  const error = waiting.error ?? read.error;
  if (error) throw new Error(`reviews read failed: ${error.message}`);
  return [...(waiting.data ?? []), ...(read.data ?? [])].map((r) => {
    const c = r.communities as { name: string; city: string | null; slug: string } | null;
    const city = r.cities as { name: string; slug: string } | null;
    const area = areas.get(r.id);
    return {
      id: r.id,
      rating: r.rating,
      dimensions:
        r.dimensions && typeof r.dimensions === 'object' && !Array.isArray(r.dimensions)
          ? (r.dimensions as Record<string, unknown>)
          : {},
      body: r.body,
      hidden: r.status === 'rejected',
      waiting: r.status === 'pending',
      dateLabel: day(r.updated_at),
      // A review is about one place: a community, a city (phase372) or a metro area (phase1467).
      place: c
        ? { name: c.name, detail: c.city ?? '', href: `/c/${c.slug}` }
        : city
          ? { name: city.name, detail: 'city page', href: `/watch/city/${city.slug}` }
          : area
            ? areaPlaceLink(area)
            : null,
    };
  });
});
