import { buildPlaceNotesPrompt } from '@/lib/ai/community-tour-prompt';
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
import { FIVE_MILES_M, haversineMeters } from '@/lib/geo/distance';
import { fetchPhotosForPoi } from '@/lib/poi/poi-actions-core';
import { extractJsonObject } from '@/lib/utils/extract-json';
import { mapLimit } from '@/lib/utils/map-limit';
import { ADMINISTRATIVE_TYPES, bucketFromPlace } from '../community-tour';
import { type PlaceResult, searchNearby } from '../google-places';
import { isReligiousPlace } from '../religious-content';
import { nameKey, storedPlacesNear } from '../stored-places';
import { idColumnOf, ownerOf, poisTableOf } from './scope';
import { type RunRow, type TourDb, asJson, saveStep } from './shared';

/** Five miles — the page's own reach (`AROUND_MAX_M`). */
const RADIUS_M = FIVE_MILES_M;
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

/**
 * One Nearby search per kind of place (Places allows a type list per call),
 * under the page's own word for the kind (`aroundKind`).
 */
const SEARCHES: readonly { kind: string; types: readonly string[] }[] = [
  {
    kind: 'errands',
    types: ['supermarket', 'grocery_store', 'asian_grocery_store', 'farmers_market'],
  },
  { kind: 'eat', types: ['restaurant', 'cafe', 'bakery', 'ice_cream_shop'] },
  { kind: 'shop', types: ['shopping_mall', 'department_store', 'book_store', 'market'] },
  { kind: 'outdoors', types: ['park', 'playground', 'hiking_area', 'dog_park'] },
  {
    kind: 'do',
    types: ['gym', 'movie_theater', 'bowling_alley', 'library', 'museum', 'golf_course'],
  },
];

/**
 * The searches still worth paying for once the library has been read
 * (phase707): a kind the stored places fill to `PER_KIND` is not searched. PURE.
 */
export function searchesNeeded(
  fromLibrary: readonly AroundPick[],
): readonly { kind: string; types: readonly string[] }[] {
  const count = new Map<string, number>();
  for (const p of fromLibrary) count.set(p.kind, (count.get(p.kind) ?? 0) + 1);
  return SEARCHES.filter((s) => (count.get(s.kind) ?? 0) < PER_KIND);
}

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

export async function runAround(
  sb: TourDb,
  run: RunRow,
  opts: {
    /**
     * Write the places' notes and nothing else — no map search, no new place
     * (`pnpm tour <slug> --steps around --notes-only`). For a community whose
     * places are already in.
     */
    notesOnly?: boolean;
  } = {},
) {
  if (run.scope.kind !== 'community') return { skipped: 'city film' };
  if (opts.notesOnly) {
    const before = (run.step_results.around ?? {}) as Record<string, unknown>;
    const notes = await placeNotes(sb, run);
    const result = { ...before, ...notes };
    await saveStep(sb, run, 'around', result);
    return result;
  }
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

  // The library first: what neighbouring communities' runs stored costs
  // nothing to link. Google is asked only for the kinds it leaves short.
  const candidates: PlaceResult[] = await storedPlacesNear(sb, center, RADIUS_M);
  const searches = searchesNeeded(pickAround(candidates, { center, have, haveByKind: new Map() }));
  for (const { types } of searches) {
    try {
      candidates.push(
        ...(await searchNearby({
          center,
          radius: RADIUS_M,
          maxResultCount: 20,
          includedTypes: types,
        })),
      );
    } catch (err) {
      console.warn('[around] nearby search failed', {
        includedTypes: types,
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

  const result = {
    candidates: candidates.length,
    searches: searches.length,
    picked: picks.length,
    added,
    photos,
    tagged,
    ...(await placeNotes(sb, run)),
  };
  await saveStep(sb, run, 'around', result);
  return result;
}

/**
 * Every place's one sentence (phase698): research's where it wrote one, then
 * the place's own stored note, and for the rest one call that is handed the
 * places by name and type. A failed call leaves the notes as they are — said,
 * not thrown.
 *
 * What the call writes is about the place alone, so it is kept on the place
 * (`pois.note`, phase707): the next run, and the next community that links
 * the place, does not ask again.
 */
async function placeNotes(
  sb: TourDb,
  run: RunRow,
): Promise<{ highlights: Record<string, string>; written: number; notes_error?: string }> {
  const highlights = await researchHighlights(sb, run);
  const [{ data: links }, { data: community }] = (await Promise.all([
    sb
      .from(poisTableOf(run.scope))
      .select('poi_id, intent_bucket, distance_m, pois!inner(display_name, primary_type, note)')
      .eq(idColumnOf(run.scope), run.entity_id)
      .neq('status', 'rejected')
      .lte('distance_m', RADIUS_M),
    sb.from('communities').select('name, city').eq('id', run.entity_id).single(),
  ])) as [
    {
      data: Array<{
        poi_id: string;
        intent_bucket: string | null;
        distance_m: number | null;
        pois: { display_name: string; primary_type: string | null; note: string | null } | null;
      }> | null;
    },
    { data: { name: string; city: string | null } | null },
  ];
  for (const l of links ?? []) {
    if (l.pois?.note && l.intent_bucket !== 'amenities' && !highlights[l.poi_id]) {
      highlights[l.poi_id] = l.pois.note;
    }
  }
  const missing = (links ?? [])
    .filter((l) => l.pois && l.intent_bucket !== 'amenities' && !highlights[l.poi_id])
    .slice(0, NOTES_MAX);
  if (missing.length === 0 || !community) return { highlights, written: 0 };

  // Short ids in the prompt: a uuid a line is a third of its tokens.
  const byShort = new Map(missing.map((l, i) => [`p${i + 1}`, l.poi_id]));
  const { askFromMemory } = await import('./research');
  const answer = await askFromMemory(
    buildPlaceNotesPrompt({
      community: community.name,
      city: community.city,
      places: missing.map((l, i) => ({
        id: `p${i + 1}`,
        name: l.pois?.display_name ?? '',
        type: l.pois?.primary_type?.replace(/_/g, ' ') ?? null,
        miles: (l.distance_m ?? 0) / 1609.344,
      })),
    }),
    NOTES_MAX_TOKENS,
  );
  if (!answer.ok) return { highlights, written: 0, notes_error: answer.error ?? 'no answer' };
  const parsed = parsePlaceNotes(answer.text);
  let written = 0;
  for (const [short, text] of Object.entries(parsed)) {
    const id = byShort.get(short);
    if (id) {
      highlights[id] = text;
      written += 1;
      await sb.from('pois').update({ note: text }).eq('id', id).is('note', null);
    }
  }
  return { highlights, written };
}

/** How many places one notes call is asked about, and what it may answer with. */
const NOTES_MAX = 60;
const NOTES_MAX_TOKENS = 4000;
/** A sentence, not a paragraph: longer answers are not kept. */
const NOTE_MAX_CHARS = 160;

/** The notes call's answer as id → sentence; anything else in it is dropped. PURE. */
export function parsePlaceNotes(raw: string): Record<string, string> {
  const json = extractJsonObject(raw);
  if (!json) return {};
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    return {};
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
  const out: Record<string, string> = {};
  for (const [id, text] of Object.entries(parsed as Record<string, unknown>)) {
    if (typeof text !== 'string') continue;
    const line = text.trim().replace(/\s+/g, ' ');
    if (line && line.length <= NOTE_MAX_CHARS) out[id] = line;
  }
  return out;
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
