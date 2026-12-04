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

  const highlights = await researchHighlights(sb, run);
  const result = {
    candidates: candidates.length,
    picked: picks.length,
    added,
    photos,
    tagged,
    highlights,
  };
  await saveStep(sb, run, 'around', result);
  return result;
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
 * Research's one-line notes for the places the page may show, by poi id
 * (phase678). Owner 2026-12-04, on paying Google for a description of each
 * place: 「一个视频2美刀太贵 … 不行就从research阶段拿到这个信息然后用」. So the
 * notes come from the research call that already runs: its `pois` carry a
 * `why`, and its `around` list (`community-tour-prompt.ts`) a `highlight` for
 * places beyond the film. Matched to linked places by Google place id when
 * resolve recorded one, else by name — one name holding the other, so
 * "Publix" finds "Publix Super Market at Bethany Village".
 */
async function researchHighlights(sb: TourDb, run: RunRow): Promise<Record<string, string>> {
  const agents = (
    run.step_results.agent_research as
      | { agents?: Record<string, { parsed?: { pois?: unknown; around?: unknown } }> }
      | undefined
  )?.agents;
  const byName = new Map<string, string>();
  for (const agent of Object.values(agents ?? {})) {
    for (const list of [agent?.parsed?.around, agent?.parsed?.pois]) {
      if (!Array.isArray(list)) continue;
      for (const item of list as Array<{ name?: unknown; highlight?: unknown; why?: unknown }>) {
        const text = typeof item.highlight === 'string' ? item.highlight : item.why;
        if (typeof item.name === 'string' && typeof text === 'string' && text.trim()) {
          const key = nameKey(item.name);
          if (key && !byName.has(key)) byName.set(key, text.trim());
        }
      }
    }
  }
  const byPlaceId = new Map<string, string>();
  const resolved = (run.step_results.resolve as { resolved?: unknown } | undefined)?.resolved;
  for (const r of (Array.isArray(resolved) ? resolved : []) as Array<{
    place_id?: string;
    why?: string;
  }>) {
    if (r.place_id && r.why?.trim()) byPlaceId.set(r.place_id, r.why.trim());
  }
  if (byName.size === 0 && byPlaceId.size === 0) return {};

  const { data: links } = (await sb
    .from(poisTableOf(run.scope))
    .select('poi_id, intent_bucket, pois!inner(google_place_id, display_name)')
    .eq(idColumnOf(run.scope), run.entity_id)
    .neq('status', 'rejected')
    .lte('distance_m', RADIUS_M)) as {
    data: Array<{
      poi_id: string;
      intent_bucket: string | null;
      pois: { google_place_id: string | null; display_name: string } | null;
    }> | null;
  };
  const names = [...byName.keys()];
  const out: Record<string, string> = {};
  for (const l of links ?? []) {
    if (!l.pois || l.intent_bucket === 'amenities') continue;
    const fromId = l.pois.google_place_id ? byPlaceId.get(l.pois.google_place_id) : undefined;
    const key = nameKey(l.pois.display_name);
    const exact = byName.get(key);
    const partial = exact
      ? undefined
      : names.find((n) => n.length >= 4 && (key.startsWith(n) || n.startsWith(key)));
    const text = fromId ?? exact ?? (partial ? byName.get(partial) : undefined);
    if (text) out[l.poi_id] = text;
  }
  return out;
}
