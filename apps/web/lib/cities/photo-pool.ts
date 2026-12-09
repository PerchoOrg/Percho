/**
 * The photos a city film may be cut from (phase849): every photo behind a
 * place linked to the city, each marked usable or not by the rules a
 * community film's photos pass — and one copy of each picture.
 *
 * Read by the `script` step, which chooses from the usable ones, and by the
 * admin page, which shows each highlight against the photos it has.
 */
import type { TourDb } from '@/lib/poi/tour-steps/shared';
import { isEditorialReject, sameScene, showsPeople } from '@/lib/poi/tour-steps/shots';
import type { Json } from '@/lib/supabase/database.types';
import { readAllPages } from '@/lib/supabase/paginate';
import { cityVerdict } from './photo-verdict';
import { readCityVerdictRows } from './photo-verdict-store';

export interface PoolPhoto {
  id: string;
  poiId: string;
  /** `pois.google_place_id` — Google's, or a synthetic `percho:` one. */
  placeId: string;
  place: string;
  bucket: string;
  /** `pois.primary_type`: 'city_view' and 'community_amenity' are the pipeline's own. */
  placeType: string | null;
  width: number | null;
  height: number | null;
  score: number;
  description: string;
  source: string;
  usable: boolean;
  /** Why not, when it is not. */
  why?: string;
  /** Rejected for this city, or everywhere — the plan refuses it by name. */
  rejected?: string;
}

/**
 * A photo whose own description has people in it. `showsPeople` leans on the
 * Curator's reading, and a city's photos are not read by the Curator until
 * `plan` — after the script has chosen them: Roswell's second cut put a
 * five-a-side game at the recreation centre under a line. A city film shows
 * places (owner 2026-11-15: no people as the subject; look at every frame),
 * so what the tagger saw is enough to keep the photo out. PURE.
 */
export function describesPeople(description: string): boolean {
  return /\b(people|person|players?|child(ren)?|kids?|crowds?|students?|spectators|pedestrians|shoppers|diners|audience|families|couple|cyclists?|runners?|golfers?|swimmers?|kayakers?|rowers?|performers?)\b/i.test(
    description,
  );
}

type Row = {
  id: string;
  poi_id: string;
  width_px: number | null;
  height_px: number | null;
  status: string | null;
  rejection_reason: string | null;
  ai_score: number | null;
  ai_tags: Json;
  curator_tags: Json;
  source: string;
  content_hash: string | null;
};

/**
 * Which of a place's photos stand, best first: one copy of each picture, and
 * one of each scene — a place photographed from the same spot by Google, its
 * own site and Commons is one shot, not three. PURE.
 */
export function oneOfEach<T extends { id: string; hash: string | null; description: string }>(
  best: readonly T[],
  placeName: string,
  seenHashes: Set<string>,
): Map<string, string> {
  const dropped = new Map<string, string>();
  const kept: T[] = [];
  for (const photo of best) {
    if (photo.hash && seenHashes.has(photo.hash)) {
      dropped.set(photo.id, 'another copy of a picture already held');
      continue;
    }
    if (kept.some((k) => sameScene(k.description, photo.description, placeName))) {
      dropped.set(photo.id, 'the same scene as a better photo of this place');
      continue;
    }
    if (photo.hash) seenHashes.add(photo.hash);
    kept.push(photo);
  }
  return dropped;
}

export async function readCityPhotoPool(
  sb: TourDb,
  cityId: string,
  cityName: string,
): Promise<PoolPhoto[]> {
  const { data: links } = (await sb
    .from('city_pois')
    .select('poi_id, intent_bucket, pois!inner(display_name, google_place_id, primary_type)')
    .eq('city_id', cityId)
    .neq('status', 'rejected')) as {
    data: Array<{
      poi_id: string;
      intent_bucket: string | null;
      pois: {
        display_name: string | null;
        google_place_id: string | null;
        primary_type: string | null;
      } | null;
    }> | null;
  };
  const placeById = new Map((links ?? []).map((l) => [l.poi_id, l]));
  const poiIds = [...placeById.keys()];
  const rows: Row[] = [];
  // Chunked for the URL, paged for PostgREST's 1,000-row cap.
  for (let i = 0; i < poiIds.length; i += 100) {
    const chunk = poiIds.slice(i, i + 100);
    rows.push(
      ...(await readAllPages<Row>((from, to) =>
        sb
          .from('poi_photos')
          .select(
            'id, poi_id, width_px, height_px, status, rejection_reason, ai_score, ai_tags, curator_tags, source, content_hash',
          )
          .in('poi_id', chunk)
          .order('id')
          .range(from, to),
      )),
    );
  }
  const verdictRows = await readCityVerdictRows(sb, cityId);

  type Tags = { description?: string; usable?: boolean; primary_category?: string };
  const photos = rows.map((r): PoolPhoto & { hash: string | null } => {
    const tags = (r.ai_tags ?? {}) as Tags;
    const link = placeById.get(r.poi_id);
    const verdict = cityVerdict(r, verdictRows.get(r.id));
    const rejected =
      verdict.status === 'rejected'
        ? `${verdict.everywhere ? 'rejected everywhere' : 'rejected for this city'}${verdict.reason ? ` (${verdict.reason})` : ''}`
        : undefined;
    const why = rejected
      ? rejected
      : !tags.description
        ? 'not tagged yet'
        : tags.usable === false
          ? 'the tagger found it unusable'
          : isEditorialReject(tags)
            ? 'food, an interior or a close-up — not a place'
            : showsPeople(r.curator_tags, tags) || describesPeople(tags.description)
              ? 'people in the picture'
              : undefined;
    return {
      id: r.id,
      poiId: r.poi_id,
      placeId: link?.pois?.google_place_id ?? '',
      place: link?.pois?.display_name ?? cityName,
      bucket: link?.intent_bucket ?? 'other',
      placeType: link?.pois?.primary_type ?? null,
      width: r.width_px,
      height: r.height_px,
      score: r.ai_score ?? 0,
      description: tags.description ?? '',
      source: r.source,
      usable: !why,
      ...(why ? { why } : {}),
      ...(rejected ? { rejected } : {}),
      hash: r.content_hash,
    };
  });

  // One copy of a picture across the city, one of each scene within a place.
  const seen = new Set<string>();
  const byPlace = new Map<string, Array<PoolPhoto & { hash: string | null }>>();
  for (const p of photos.filter((x) => x.usable).sort((a, b) => b.score - a.score)) {
    byPlace.set(p.poiId, [...(byPlace.get(p.poiId) ?? []), p]);
  }
  const dropped = new Map<string, string>();
  for (const [, own] of byPlace) {
    for (const [id, why] of oneOfEach(own, own[0]?.place ?? '', seen)) dropped.set(id, why);
  }
  return photos.map(({ hash: _hash, ...p }) => {
    const why = dropped.get(p.id);
    return why ? { ...p, usable: false, why } : p;
  });
}
