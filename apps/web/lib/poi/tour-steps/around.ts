import { aroundKind } from '@/lib/communities/around';
import { namedPlaces } from '@/lib/communities/named';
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
 * The places research named for this page come first (phase1355). Its answer
 * has a list of them (`around`, `community-tour-prompt.ts`) that nothing looked
 * up: of 1,835 names in 96 communities, 481 were a place the community linked,
 * and only where the map search happened on the same one. Owner 2026-12-27:
 * 「没人用我们还要他在第一步干啥 这难道不是浪费吗」. So each name is found by its
 * number (`findPlaces`), and the map search fills the kinds still short.
 *
 * Cost per community: a lookup for each name not yet linked, the Nearby
 * searches of the kinds still short, then for each new place one Place photo
 * and one tag call — at most `AROUND_NEW_MAX` of each.
 */
import { FIVE_MILES_M, haversineMeters } from '@/lib/geo/distance';
import { fetchPhotosForPoi } from '@/lib/poi/poi-actions-core';
import { mapLimit } from '@/lib/utils/map-limit';
import { ADMINISTRATIVE_TYPES, bucketFromPlace } from '../community-tour';
import { findPlaces } from '../find-places';
import { type PlaceResult, searchNearby } from '../google-places';
import { knownLines, writePlaceLines } from '../place-lines';
import { isReligiousPlace } from '../religious-content';
import { matchStoredPlace, nameKey, storedPlacesNear } from '../stored-places';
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
  /** Research named it for the page (phase1355). */
  named?: true;
}

/**
 * Which places to add: the ones research named, all of them, then the nearby
 * results, best first, a few of each kind. PURE.
 */
export function pickAround(
  candidates: readonly PlaceResult[],
  opts: {
    center: { lat: number; lng: number };
    /** Google place ids the community already links. */
    have: ReadonlySet<string>;
    /** Places the community already shows on the page, by kind. */
    haveByKind: ReadonlyMap<string, number>;
    /**
     * What research named for the page, found on the map, in its order. Held
     * to no rating: research chose them, the chains residents use among them.
     */
    named?: readonly PlaceResult[];
  },
): AroundPick[] {
  const seen = new Set(opts.have);
  const usable = (p: PlaceResult): (AroundPick & { rank: number }) | null => {
    if (!p.id || seen.has(p.id) || !p.location || !p.photos?.length) return null;
    if (p.businessStatus && p.businessStatus !== 'OPERATIONAL') return null;
    if ((p.types ?? []).some((t) => ADMINISTRATIVE_TYPES.has(t))) return null;
    const name = p.displayName?.text ?? '';
    if (isReligiousPlace({ name, primaryType: p.primaryType ?? null, types: p.types ?? null })) {
      return null;
    }
    const d = haversineMeters(opts.center, { lat: p.location.latitude, lng: p.location.longitude });
    if (d > RADIUS_M) return null;
    const bucket = bucketFromPlace(p);
    const kind = aroundKind(p.primaryType ?? null, p.types ?? [], bucket, name);
    if (!kind || kind === 'schools') return null;
    seen.add(p.id);
    // Well regarded by many, and near — the same as `fill-places`.
    const rank = (p.rating ?? 0) * Math.log10(p.userRatingCount ?? 1) * (1 - d / (RADIUS_M * 2));
    return { place: p, kind, bucket, distanceM: d, rank };
  };

  const count = new Map(opts.haveByKind);
  const out: AroundPick[] = [];
  for (const p of opts.named ?? []) {
    if (out.length >= AROUND_NEW_MAX) break;
    const s = usable(p);
    if (!s) continue;
    count.set(s.kind, (count.get(s.kind) ?? 0) + 1);
    out.push({
      place: s.place,
      kind: s.kind,
      bucket: s.bucket,
      distanceM: s.distanceM,
      named: true,
    });
  }

  const scored: Array<AroundPick & { rank: number }> = [];
  for (const p of candidates) {
    if ((p.rating ?? 0) < MIN_RATING || (p.userRatingCount ?? 0) < MIN_REVIEWS) continue;
    const s = usable(p);
    if (s) scored.push(s);
  }
  scored.sort((a, b) => b.rank - a.rank || a.place.id.localeCompare(b.place.id));

  for (const s of scored) {
    if (out.length >= AROUND_NEW_MAX) break;
    if ((count.get(s.kind) ?? 0) >= PER_KIND) continue;
    count.set(s.kind, (count.get(s.kind) ?? 0) + 1);
    out.push({ place: s.place, kind: s.kind, bucket: s.bucket, distanceM: s.distanceM });
  }
  return out;
}

/** The names of research's list for the page, as written, in its order. PURE. */
export function aroundNames(agents: unknown): string[] {
  const out = new Map<string, string>();
  for (const agent of Object.values((agents ?? {}) as Record<string, { parsed?: unknown }>)) {
    const list = (agent?.parsed as { around?: unknown } | null | undefined)?.around;
    if (!Array.isArray(list)) continue;
    for (const item of list as Array<{ name?: unknown } | null>) {
      const key = typeof item?.name === 'string' ? nameKey(item.name) : '';
      if (key && !out.has(key)) out.set(key, (item?.name as string).trim());
    }
  }
  return [...out.values()];
}

/**
 * The names the community links no place for, by the page's own reading of a
 * name (`namedPlaces`): "Publix" is linked where "Publix Super Market at
 * Bethany Village" is. PURE.
 */
export function namesToFind(
  names: readonly string[],
  linked: ReadonlyArray<{ poiId: string; name: string }>,
): string[] {
  const found = new Set(namedPlaces(names.map(nameKey), linked).values());
  return names.filter((_, at) => !found.has(at));
}

/** Each name on the map: the library's place of that name, else looked up by its number. */
async function findNamed(
  sb: TourDb,
  names: readonly string[],
  of: { center: { lat: number; lng: number }; locality: string; stored: readonly PlaceResult[] },
): Promise<PlaceResult[]> {
  const seen = new Map<string, PlaceResult>();
  const found = await mapLimit(names, 4, async (name) => {
    const known = matchStoredPlace(name, of.stored, of.center);
    if (known) return known;
    try {
      const query = [name, of.locality].filter(Boolean).join(', ');
      const bias = { center: of.center, radiusMeters: RADIUS_M };
      return (await findPlaces(sb, query, bias, { seen }))[0] ?? null;
    } catch (err) {
      console.warn('[around] named place not found', { name, error: (err as Error).message });
      return null;
    }
  });
  return found.flatMap((p) => (p ? [p] : []));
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
    /**
     * Say which places would be added and write nothing (`--dry`): no place, no
     * photo, no note, nothing on the run. The lookups are still paid for.
     */
    dry?: boolean;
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
    .select('lat, lng, city, state')
    .eq('id', run.entity_id)
    .single()) as {
    data: { lat: number | null; lng: number | null; city: string | null; state: string } | null;
  };
  if (community?.lat == null || community.lng == null) {
    return { error: 'no_community_center', message: 'Community has no lat/lng.' };
  }
  const center = { lat: community.lat, lng: community.lng };

  // What the community links already: those are not added twice.
  const { data: links } = (await sb
    .from(poisTableOf(run.scope))
    .select('poi_id, pois!inner(google_place_id, display_name)')
    .eq(idColumnOf(run.scope), run.entity_id)) as {
    data: Array<{
      poi_id: string;
      pois: { google_place_id: string | null; display_name: string } | null;
    }> | null;
  };
  const have = new Set(
    (links ?? []).flatMap((l) => (l.pois?.google_place_id ? [l.pois.google_place_id] : [])),
  );

  // The library first: what neighbouring communities' runs stored costs
  // nothing to link. Google is asked only for the kinds it leaves short.
  const candidates: PlaceResult[] = await storedPlacesNear(sb, center, RADIUS_M);
  // What research named for the page, first (phase1355).
  const agents = (run.step_results.agent_research as { agents?: unknown } | undefined)?.agents;
  const asked = aroundNames(agents);
  const wanted = namesToFind(
    asked,
    (links ?? []).flatMap((l) => (l.pois ? [{ poiId: l.poi_id, name: l.pois.display_name }] : [])),
  );
  const named = await findNamed(sb, wanted, {
    center,
    locality: [community.city, community.state].filter(Boolean).join(', '),
    stored: candidates,
  });
  const searches = searchesNeeded(
    pickAround(candidates, { center, have, haveByKind: new Map(), named }),
  );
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
  const picks = pickAround(candidates, { center, have, haveByKind: new Map(), named });
  const names = {
    named: asked.length,
    named_linked: asked.length - wanted.length,
    named_found: named.length,
    named_added: picks.filter((p) => p.named).length,
  };
  if (opts.dry) {
    return {
      dry: true,
      candidates: candidates.length,
      searches: searches.length,
      picked: picks.length,
      ...names,
      would_add: picks.map((p) => ({
        name: p.place.displayName?.text ?? '',
        kind: p.kind,
        from: p.named ? 'research' : 'map',
      })),
      not_found: wanted.length - named.length,
    };
  }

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
    ...names,
    added,
    photos,
    tagged,
    ...(await placeNotes(sb, run)),
  };
  await saveStep(sb, run, 'around', result);
  return result;
}

/**
 * Every place's one sentence: what a buyer could do there (`lib/poi/place-lines.ts`,
 * phase1344), written from what this run's research says of it and kept on the
 * place (`pois.note`, phase707): the next community that links it does not ask
 * again. What research said stays on the run as `highlights` — what the next
 * writing is made from, and a school's line on the page.
 *
 * A place not answered is left as it is — said, not thrown.
 */
async function placeNotes(
  sb: TourDb,
  run: RunRow,
): Promise<{ highlights: Record<string, string>; written: number; notes_error?: string }> {
  const highlights = await researchHighlights(sb, run);
  const [{ data: links }, { data: community }] = (await Promise.all([
    sb
      .from(poisTableOf(run.scope))
      .select('poi_id, intent_bucket, pois!inner(display_name, primary_type, types, note)')
      .eq(idColumnOf(run.scope), run.entity_id)
      .neq('status', 'rejected')
      .lte('distance_m', RADIUS_M),
    sb.from('communities').select('name').eq('id', run.entity_id).single(),
  ])) as [
    {
      data: Array<{
        poi_id: string;
        intent_bucket: string | null;
        pois: {
          display_name: string;
          primary_type: string | null;
          types: string[] | null;
          note: string | null;
        } | null;
      }> | null;
    },
    { data: { name: string } | null },
  ];
  const wanting = (links ?? []).flatMap((l) => {
    const p = l.pois;
    if (!p || p.note !== null || l.intent_bucket === 'amenities') return [];
    const kind = aroundKind(
      p.primary_type,
      p.types ?? [],
      l.intent_bucket ?? 'other',
      p.display_name,
    );
    if (!kind || kind === 'schools') return [];
    return [
      {
        id: l.poi_id,
        name: p.display_name,
        type: p.primary_type?.replace(/_/g, ' ') ?? null,
        known: knownLines([highlights[l.poi_id]]),
      },
    ];
  });
  if (wanting.length === 0 || !community) return { highlights, written: 0 };
  const { lines } = await writePlaceLines(wanting, community.name);
  for (const [id, note] of lines) {
    await sb.from('pois').update({ note }).eq('id', id).is('note', null);
  }
  return {
    highlights,
    written: lines.size,
    ...(lines.size < wanting.length
      ? { notes_error: `${wanting.length - lines.size} not answered` }
      : {}),
  };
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
