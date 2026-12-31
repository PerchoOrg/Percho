/**
 * Where Directions takes a buyer who drives to a community (phase1605).
 *
 * Not `communities.lat` / `lng`. That point is the middle of a boundary, and
 * the ground in the middle need not be where anyone lives: Windward's is an
 * office building's car park beside Equifax. This one is a street its homes
 * stand on — the home nearest the middle of all that sold there in two years
 * or are for sale today. The rows are a community's own by the rules of
 * `lib/fmls-stats/facts.ts`; one whose figures are a larger place's has none
 * here, and its page has no Directions.
 *
 * A name is not a place, though: half the homes filed under Piedmont Heights
 * stand a mile and a half north of it. So where the middle comes out far from the
 * community's own point, the boundary is asked too (phase1605.1), and a home
 * both agree on is taken. A boundary may be one small plat of the place with no
 * such home in it (West End's is 200 metres across); then it is the home of
 * that name nearest to it.
 *
 * Kept in `community_page_data`, kind `visit`, written weekly by
 * `scripts/admin/build-community-facts.ts`.
 */
import { type GeoJsonPolygonLike, pointInPolygon } from '@/lib/geo/point-in-polygon';
import { createUncachedServiceClient } from '@/lib/supabase/server';
import { z } from 'zod';

const visitSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  /** How many homes there were to choose from. */
  homes: z.number().int().positive(),
});
export type Visit = z.infer<typeof visitSchema>;

interface Located {
  Latitude: number | null;
  Longitude: number | null;
}

function middle(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const at = s.length >> 1;
  const hi = s[at] ?? 0;
  return s.length % 2 ? hi : ((s[at - 1] ?? hi) + hi) / 2;
}

/** To about ten metres: the street, not the door of whoever lives there. */
const street = (degrees: number) => Math.round(degrees * 1e4) / 1e4;

/** A community's own point and the ground its boundary holds. */
interface Place {
  lat: number;
  lng: number;
  boundary: GeoJsonPolygonLike;
}

/**
 * The home nearest the middle of them all, or null where none has a point.
 * With `place`: of those its boundary holds, or where it holds none, the home
 * nearest to it. PURE.
 */
export function visitPoint(homes: readonly Located[], place?: Place): Visit | null {
  const at = homes.flatMap((h) =>
    typeof h.Latitude === 'number' && typeof h.Longitude === 'number'
      ? [{ lat: h.Latitude, lng: h.Longitude }]
      : [],
  );
  const held = place ? at.filter((p) => pointInPolygon(p.lng, p.lat, place.boundary)) : at;
  const from = held.length > 0 ? held : at;
  const { lat, lng } =
    place && held.length === 0
      ? place
      : { lat: middle(held.map((p) => p.lat)), lng: middle(held.map((p) => p.lng)) };
  // A degree of longitude is about five sixths of one of latitude here.
  const away = (p: { lat: number; lng: number }) => Math.hypot(p.lat - lat, (p.lng - lng) * 0.83);
  const nearest = from.reduce<{ lat: number; lng: number } | null>(
    (best, p) => (best === null || away(p) < away(best) ? p : best),
    null,
  );
  return nearest && { lat: street(nearest.lat), lng: street(nearest.lng), homes: at.length };
}

/** The point kept for a community. Never throws: a page without it has no Directions. */
export async function fetchVisit(
  communityId: string,
): Promise<{ lat: number; lng: number } | null> {
  const { data, error } = await createUncachedServiceClient()
    .from('community_page_data')
    .select('data')
    .eq('community_id', communityId)
    .eq('kind', 'visit')
    .maybeSingle();
  if (error) console.warn('[community] visit unavailable', error);
  const parsed = visitSchema.safeParse(data?.data);
  return parsed.success ? { lat: parsed.data.lat, lng: parsed.data.lng } : null;
}
