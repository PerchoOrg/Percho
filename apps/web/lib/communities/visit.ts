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
 * Kept in `community_page_data`, kind `visit`, written weekly by
 * `scripts/admin/build-community-facts.ts`.
 */
import { createUncachedServiceClient } from '@/lib/supabase/server';
import { z } from 'zod';

const visitSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  /** How many homes the middle is of. */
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

/** The home nearest the middle of them all, or null where none has a point. PURE. */
export function visitPoint(homes: readonly Located[]): Visit | null {
  const at = homes.flatMap((h) =>
    typeof h.Latitude === 'number' && typeof h.Longitude === 'number'
      ? [{ lat: h.Latitude, lng: h.Longitude }]
      : [],
  );
  const lat = middle(at.map((p) => p.lat));
  const lng = middle(at.map((p) => p.lng));
  // A degree of longitude is about five sixths of one of latitude here.
  const away = (p: { lat: number; lng: number }) => Math.hypot(p.lat - lat, (p.lng - lng) * 0.83);
  const nearest = at.reduce<{ lat: number; lng: number } | null>(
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
