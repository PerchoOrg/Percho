/**
 * The place library, read before Google is asked (phase707).
 *
 * Every place a film or an after-film page has used is a `pois` row holding
 * Google's whole answer (`raw_place`), and neighbouring communities share most
 * of theirs: 82 places with photos sat within five miles of Windward, stored
 * by Avensong's, Echelon's and Westside Commons' runs, when its own re-cut was
 * priced at a fresh round of searches. Owner 2026-12-05: 「为啥需要0.4刀？？
 * 东西不都在」. So `resolve`, the fill and the `around` step look here first
 * and search only for what the library does not answer.
 *
 * Only a place we hold a photo of counts. Google's photo references inside a
 * stored answer expire (Windward's first run on this got "The photo resource
 * in the request is invalid" for seven), so a stored place without a stored
 * photo could never be shown; it is left to the search, which brings fresh
 * references.
 *
 * A stored answer is as old as its row: a shop that has closed since still
 * reads OPERATIONAL here. Searching was never a guard against that for places
 * already linked, and is not made one.
 */
import { haversineMeters } from '@/lib/geo/distance';
import type { PlaceResult } from './google-places';
import type { TourDb } from './tour-steps/shared';

/** Stored places within `radiusM` of a point, as Google returned them. */
export async function storedPlacesNear(
  sb: TourDb,
  center: { lat: number; lng: number },
  radiusM: number,
): Promise<PlaceResult[]> {
  const { data, error } = await sb.rpc('pois_near', {
    p_lat: center.lat,
    p_lng: center.lng,
    p_radius_m: radiusM,
  });
  if (error) {
    console.warn('[stored-places] read failed', { error: error.message });
    return [];
  }
  const rows = data ?? [];
  const pictured = new Set<string>();
  // Fifty places a read: a place holds up to ten photos, and a read stops at
  // a thousand rows.
  for (let i = 0; i < rows.length; i += 50) {
    const { data: photos } = await sb
      .from('poi_photos')
      .select('poi_id')
      .in(
        'poi_id',
        rows.slice(i, i + 50).map((r) => r.id),
      )
      .neq('status', 'rejected');
    for (const ph of photos ?? []) pictured.add(ph.poi_id);
  }
  const out: PlaceResult[] = [];
  for (const row of rows) {
    if (!pictured.has(row.id)) continue;
    const place = row.raw_place as unknown as PlaceResult | null;
    if (!place?.id || !place.location) continue;
    const d = haversineMeters(center, {
      lat: place.location.latitude,
      lng: place.location.longitude,
    });
    if (d <= radiusM) out.push(place);
  }
  return out;
}

/**
 * Stored places by Google's number for them (phase1348), as Google returned
 * them. One that `uses` says would be used counts only with a photo of ours, for
 * the reason at the top; the rest are read for what they are called. Where the
 * caller fetches up to `photos` of a place (a city's film: five), it counts only
 * with that many of Google's already here, or as many as Google has: the others
 * could not be fetched by its old references. A row from before the whole answer
 * was kept (no types) is not held. Throws on a failed read.
 */
export async function storedPlacesById(
  sb: TourDb,
  ids: readonly string[],
  uses: (place: PlaceResult) => boolean,
  photos = 1,
): Promise<PlaceResult[]> {
  if (ids.length === 0) return [];
  const { data, error } = await sb
    .from('pois')
    .select('id, google_place_id, raw_place')
    .in('google_place_id', [...ids]);
  if (error) throw new Error(`stored places by id: ${error.message}`);
  const rows = (data ?? []).flatMap((row) => {
    const place = row.raw_place as unknown as PlaceResult | null;
    if (place?.id !== row.google_place_id || !place.location || !place.types) return [];
    return [{ id: row.id, place }];
  });
  const out: PlaceResult[] = [];
  for (const { id, place } of rows) {
    if (uses(place)) {
      const { data: ours, error: photoError } = await sb
        .from('poi_photos')
        .select('source, status')
        .eq('poi_id', id)
        .limit(100);
      if (photoError) throw new Error(`stored places by id: ${photoError.message}`);
      const fromGoogle = (ours ?? []).filter((p) => p.source === 'google_places').length;
      const enough = photos === 1 || fromGoogle >= Math.min(photos, place.photos?.length ?? 0);
      if (!enough || !ours?.some((p) => p.status !== 'rejected')) continue;
    }
    out.push(place);
  }
  return out;
}

/** "Publix Super Market at Bethany Village" → "publix super market at bethany village". PURE. */
export function nameKey(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * The stored place a researched name means, or null to search for it. PURE.
 *
 * The whole name, nothing looser: "Publix" is five stores here and a text
 * search knows which one the community's side of town uses; "Cambridge High
 * School" is one place. Of two with the same name, the nearer.
 */
export function matchStoredPlace(
  name: string,
  stored: readonly PlaceResult[],
  center: { lat: number; lng: number },
): PlaceResult | null {
  const key = nameKey(name);
  if (!key) return null;
  let best: { place: PlaceResult; d: number } | null = null;
  for (const place of stored) {
    if (!place.location || nameKey(place.displayName?.text ?? '') !== key) continue;
    const d = haversineMeters(center, {
      lat: place.location.latitude,
      lng: place.location.longitude,
    });
    if (!best || d < best.d) best = { place, d };
  }
  return best?.place ?? null;
}
