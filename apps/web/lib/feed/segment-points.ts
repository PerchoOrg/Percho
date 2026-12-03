/**
 * Where each place in a film is, so the card's place label can open the map
 * on it (phase596; owner: 「0.6 mi | Town Center Park 点了跳到地图上那个公园」).
 *
 * A film's clips name a place by `poi_id` and carry no coordinates; `pois`
 * has them. A place with none on file — a community's own amenities are often
 * entered by hand — is left as it was, and the card falls back to its own
 * place.
 */
import type { TourSegment } from '@/lib/feed/tour-segments';
import type { TypedClient } from '@/lib/supabase/server';

/** `"(lng,lat)"` → `{ lat, lng }`. Returns null on anything unparseable. */
export function parsePoint(raw: unknown): { lat: number; lng: number } | null {
  if (typeof raw !== 'string') return null;
  const m = raw.match(/^\(?\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*\)?$/);
  if (!m) return null;
  const lng = Number(m[1]);
  const lat = Number(m[2]);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return { lat, lng };
}

/** `in.(...)` is a URL query string; a few hundred uuids is past what PostgREST takes. */
const CHUNK = 200;

/**
 * Attach `lat` / `lng` to every segment whose place has a point. Mutates in
 * place; a failed read leaves the segments as they were — never throws.
 */
export async function fillSegmentPoints(
  supabase: TypedClient,
  segments: readonly TourSegment[],
): Promise<void> {
  const ids = [...new Set(segments.flatMap((s) => (s.poiId ? [s.poiId] : [])))];
  if (ids.length === 0) return;
  const chunks: string[][] = [];
  for (let i = 0; i < ids.length; i += CHUNK) chunks.push(ids.slice(i, i + CHUNK));
  const reads = await Promise.all(
    chunks.map(
      (chunk) =>
        supabase.from('pois').select('id, location').in('id', chunk) as unknown as Promise<{
          data: { id: string; location: unknown }[] | null;
          error: unknown;
        }>,
    ),
  );
  const at = new Map<string, { lat: number; lng: number }>();
  for (const { data, error } of reads) {
    if (error || !data) continue;
    for (const row of data) {
      const point = parsePoint(row.location);
      if (point) at.set(row.id, point);
    }
  }
  for (const seg of segments) {
    const point = seg.poiId ? at.get(seg.poiId) : undefined;
    if (point) {
      seg.lat = point.lat;
      seg.lng = point.lng;
    }
  }
}
