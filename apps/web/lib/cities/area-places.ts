/**
 * Which metro area a review or a message from the app is about (phase1467),
 * for the admin's lists of them.
 *
 * Both tables name a community or a city by a join in the list's own read. An
 * area's is read here, apart, because the column is newer than the pages that
 * list them: a read that named `metro_area_id` before its migration is in the
 * database would fail whole, and the admin would have no list at all. This one
 * failing leaves the rows without a place named, which is what they had.
 *
 * Service role, from an admin page that has checked who is asking.
 */
import type { TypedClient } from '@/lib/supabase/server';

export interface AreaPlace {
  name: string;
  slug: string;
}

/** Row id → the area it is about, for the rows of the table that are about one. Never throws. */
export async function areaPlaces(
  sb: TypedClient,
  table: 'community_reviews' | 'app_feedback',
): Promise<Map<string, AreaPlace>> {
  const read = sb.from(table).select('id, metro_areas ( name, slug )');
  const { data, error } = await read.not('metro_area_id', 'is', null).limit(1000);
  if (error) {
    console.warn(`[admin] ${table}: areas unavailable`, error.message);
    return new Map();
  }
  return new Map(
    (data ?? []).flatMap((r) => {
      const area = r.metro_areas as AreaPlace | null;
      return area ? [[r.id, { name: area.name, slug: area.slug }] as const] : [];
    }),
  );
}

/** An area as the admin's lists name a place: where its film is watched. PURE. */
export const areaPlaceLink = (area: AreaPlace) => ({
  name: area.name,
  detail: 'metro area page',
  href: `/watch/area/${area.slug}`,
});
