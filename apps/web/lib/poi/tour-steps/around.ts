import { aroundKind } from '@/lib/communities/around';
/**
 * `around` step (phase673) — the places for the page after a community's
 * film, beyond the ones research found for the film itself.
 *
 * Owner 2026-12-04: the film tells its story with a few places and the rest
 * go on one page at the end (`lib/communities/around.ts`); that page came out
 * thin — Avensong's research left 12 places outside the film, Sterling on the
 * Lake's one — 「内容不够多」, and 「再一开始的agent research以及resolve merge
 * 等步骤里也需要考虑到这一点」.
 *
 * So this asks Google for well-regarded places of each kind within five miles,
 * links the new ones to the community as `candidate` rows and gives each ONE
 * photo, tagged. They are not the film's: the plan reads only what `resolve`
 * picked and what a person approved (`tourPoiSet`), and these are neither.
 *
 * Cost per community: five Nearby searches, then for each new place one Place
 * photo and one tag call — at most `AROUND_NEW_MAX` of each.
 */
import { haversineMeters } from '@/lib/geo/distance';
import { fetchPhotosForPoi } from '@/lib/poi/poi-actions-core';
import { mapLimit } from '@/lib/utils/map-limit';
import { ADMINISTRATIVE_TYPES, bucketFromPlace } from '../community-tour';
import { type PlaceResult, searchNearby } from '../google-places';
import { isReligiousPlace } from '../religious-content';
import { idColumnOf, ownerOf, poisTableOf } from './scope';
import { type RunRow, type TourDb, asJson, saveStep } from './shared';

/** Five miles — the page's own reach (`AROUND_MAX_M`). */
const RADIUS_M = 8047;
/** A place few people have rated is not one a buyer would be shown. */
const MIN_RATING = 4.2;
const MIN_REVIEWS = 40;
/**
 * New places a kind may gain. The page shows the nearest six a kind of
 * everything linked, so this is a supply, not the page's count.
 */
const PER_KIND = 6;
/** New places a community may gain in one run. */
export const AROUND_NEW_MAX = 30;

/** One Nearby search per kind of place (Places allows a type list per call). */
const SEARCHES: readonly (readonly string[])[] = [
  ['supermarket', 'grocery_store', 'asian_grocery_store', 'farmers_market'],
  ['restaurant', 'cafe', 'bakery', 'ice_cream_shop'],
  ['shopping_mall', 'department_store', 'book_store', 'market'],
  ['park', 'playground', 'hiking_area', 'dog_park'],
  ['gym', 'movie_theater', 'bowling_alley', 'library', 'museum', 'golf_course'],
];

export interface AroundPick {
  place: PlaceResult;
  kind: string;
  bucket: string;
  distanceM: number;
}

/** Which nearby results to add, best first, a few of each kind. PURE. */
export function pickAround(
  candidates: readonly PlaceResult[],
  opts: {
    center: { lat: number; lng: number };
    /** Google place ids the community already links. */
    have: ReadonlySet<string>;
    /** Places the community already shows on the page, by kind. */
    haveByKind: ReadonlyMap<string, number>;
  },
): AroundPick[] {
  const seen = new Set(opts.have);
  const scored: Array<AroundPick & { rank: number }> = [];
  for (const p of candidates) {
    if (!p.id || seen.has(p.id) || !p.location || !p.photos?.length) continue;
    if ((p.rating ?? 0) < MIN_RATING || (p.userRatingCount ?? 0) < MIN_REVIEWS) continue;
    if (p.businessStatus && p.businessStatus !== 'OPERATIONAL') continue;
    if ((p.types ?? []).some((t) => ADMINISTRATIVE_TYPES.has(t))) continue;
    const name = p.displayName?.text ?? '';
    if (isReligiousPlace({ name, primaryType: p.primaryType ?? null, types: p.types ?? null })) {
      continue;
    }
    const d = haversineMeters(opts.center, { lat: p.location.latitude, lng: p.location.longitude });
    if (d > RADIUS_M) continue;
    const bucket = bucketFromPlace(p);
    const kind = aroundKind(p.primaryType ?? null, p.types ?? [], bucket, name);
    if (!kind || kind === 'schools') continue;
    seen.add(p.id);
    // Well regarded by many, and near — the same as `fill-places`.
    const rank = (p.rating ?? 0) * Math.log10(p.userRatingCount ?? 1) * (1 - d / (RADIUS_M * 2));
    scored.push({ place: p, kind, bucket, distanceM: d, rank });
  }
  scored.sort((a, b) => b.rank - a.rank || a.place.id.localeCompare(b.place.id));

  const count = new Map(opts.haveByKind);
  const out: AroundPick[] = [];
  for (const s of scored) {
    if (out.length >= AROUND_NEW_MAX) break;
    if ((count.get(s.kind) ?? 0) >= PER_KIND) continue;
    count.set(s.kind, (count.get(s.kind) ?? 0) + 1);
    out.push({ place: s.place, kind: s.kind, bucket: s.bucket, distanceM: s.distanceM });
  }
  return out;
}

export async function runAround(sb: TourDb, run: RunRow) {
  if (run.scope.kind !== 'community') return { skipped: 'city film' };
  const { data: community } = (await sb
    .from('communities')
    .select('lat, lng')
    .eq('id', run.entity_id)
    .single()) as { data: { lat: number | null; lng: number | null } | null };
  if (community?.lat == null || community.lng == null) {
    return { error: 'no_community_center', message: 'Community has no lat/lng.' };
  }
  const center = { lat: community.lat, lng: community.lng };

  // What the community links already: those are not added twice.
  const { data: links } = (await sb
    .from(poisTableOf(run.scope))
    .select('poi_id, pois!inner(google_place_id)')
    .eq(idColumnOf(run.scope), run.entity_id)) as {
    data: Array<{ poi_id: string; pois: { google_place_id: string | null } | null }> | null;
  };
  const have = new Set(
    (links ?? []).flatMap((l) => (l.pois?.google_place_id ? [l.pois.google_place_id] : [])),
  );

  const candidates: PlaceResult[] = [];
  for (const includedTypes of SEARCHES) {
    try {
      candidates.push(
        ...(await searchNearby({ center, radius: RADIUS_M, maxResultCount: 20, includedTypes })),
      );
    } catch (err) {
      console.warn('[around] nearby search failed', {
        includedTypes,
        error: (err as Error).message,
      });
    }
  }
  const picks = pickAround(candidates, { center, have, haveByKind: new Map() });

  let added = 0;
  let photos = 0;
  let tagged = 0;
  const { tagPoiPhoto } = await import('@/lib/poi/vision-tagger');
  await mapLimit(picks, 4, async (pick) => {
    const p = pick.place;
    const loc = p.location as { latitude: number; longitude: number };
    const { data: poi, error } = await sb
      .from('pois')
      .upsert(
        {
          google_place_id: p.id,
          display_name: p.displayName?.text || '(unnamed)',
          formatted_address: p.formattedAddress ?? null,
          primary_type: p.primaryType ?? null,
          types: p.types ?? null,
          rating: p.rating ?? null,
          user_ratings_total: p.userRatingCount ?? null,
          raw_place: asJson(p),
          location: `(${loc.longitude},${loc.latitude})`,
          refreshed_at: new Date().toISOString(),
        },
        { onConflict: 'google_place_id' },
      )
      .select('id')
      .single();
    if (error || !poi) return;
    const { error: linkErr } = await sb.from(poisTableOf(run.scope)).insert({
      ...ownerOf(run.scope, run.entity_id),
      poi_id: poi.id,
      intent_bucket: pick.bucket,
      status: 'candidate',
      distance_m: Math.round(pick.distanceM),
    });
    if (linkErr) return;
    added += 1;
    const r = await fetchPhotosForPoi(run.scope.poiScope, run.entity_id, poi.id, {
      max: 1,
      actor: 'service',
    });
    photos += r.fetched + r.reused;
    const { data: untagged } = await sb
      .from('poi_photos')
      .select('id')
      .eq('poi_id', poi.id)
      .is('tagged_at', null);
    for (const ph of untagged ?? []) {
      if ((await tagPoiPhoto(ph.id)).ok) tagged += 1;
    }
  });

  const summaries = await fillSummaries(sb, run);
  const result = {
    candidates: candidates.length,
    picked: picks.length,
    added,
    photos,
    tagged,
    summaries,
  };
  await saveStep(sb, run, 'around', result);
  return result;
}

/** Summaries one run may ask Google for. */
const SUMMARY_MAX = 60;

/**
 * Google's one-line description for the places the page may show (phase676:
 * the highlight under a place picked on the map). Asked once per place: the
 * answer — text, or `null` for none — is kept in `raw_place.editorialSummary`,
 * and a place that has the key is not asked again.
 */
async function fillSummaries(sb: TourDb, run: RunRow): Promise<number> {
  const { getEditorialSummary } = await import('../google-places');
  const { data: links } = (await sb
    .from(poisTableOf(run.scope))
    .select('poi_id, intent_bucket, distance_m')
    .eq(idColumnOf(run.scope), run.entity_id)
    .neq('status', 'rejected')
    .lte('distance_m', RADIUS_M)) as {
    data: Array<{ poi_id: string; intent_bucket: string | null; distance_m: number | null }> | null;
  };
  const ids = (links ?? []).filter((l) => l.intent_bucket !== 'amenities').map((l) => l.poi_id);
  const todo: Array<{ id: string; placeId: string; raw: Record<string, unknown> }> = [];
  for (let i = 0; i < ids.length && todo.length < SUMMARY_MAX; i += 100) {
    const { data } = (await sb
      .from('pois')
      .select('id, google_place_id, raw_place')
      .in('id', ids.slice(i, i + 100))) as {
      data: Array<{ id: string; google_place_id: string | null; raw_place: unknown }> | null;
    };
    for (const p of data ?? []) {
      const raw = (p.raw_place ?? null) as Record<string, unknown> | null;
      if (!raw || !p.google_place_id || 'editorialSummary' in raw) continue;
      if (p.google_place_id.startsWith('percho:')) continue;
      todo.push({ id: p.id, placeId: p.google_place_id, raw });
      if (todo.length >= SUMMARY_MAX) break;
    }
  }
  let done = 0;
  await mapLimit(todo, 6, async (t) => {
    try {
      const text = await getEditorialSummary(t.placeId);
      await sb
        .from('pois')
        .update({ raw_place: asJson({ ...t.raw, editorialSummary: { text } }) })
        .eq('id', t.id);
      done += 1;
    } catch (err) {
      console.warn('[around] summary failed', { poi: t.id, error: (err as Error).message });
    }
  });
  return done;
}
