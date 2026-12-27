import { aroundKind, isHotel } from '@/lib/communities/around';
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
 * Until phase1355 it asked Google for well-regarded places of each kind
 * within five miles and linked a few of each. Research's own list for this
 * page (`around`, `community-tour-prompt.ts`) was looked up by nothing: of
 * 1,835 names in 96 communities, 481 were a place the community linked, and
 * only where the map search happened on the same one.
 *
 * Owner 2026-12-27: 「没人用我们还要他在第一步干啥 这难道不是浪费吗」, then of
 * the map search: 「干脆就都别补，research 里如果没有拿到，那说明它就没有价值 …
 * 单独去补，反而觉得大家都一样」. So the page's places are the film's and the
 * ones research named, and nothing fills a kind research left short: each
 * name is found by its number (`findPlaces`), linked as a `candidate` row and
 * given ONE photo, tagged. They are not the film's: the plan reads only what
 * `resolve` picked and what a person approved (`tourPoiSet`), and these are
 * neither.
 *
 * Cost per community: a lookup for each name not yet linked, then for each new
 * place one Place photo and one tag call — twenty-five at most, research's own
 * count.
 */
import { FIVE_MILES_M, haversineMeters } from '@/lib/geo/distance';
import { fetchPhotosForPoi } from '@/lib/poi/poi-actions-core';
import { mapLimit } from '@/lib/utils/map-limit';
import { ADMINISTRATIVE_TYPES, bucketFromPlace } from '../community-tour';
import { findPlaces } from '../find-places';
import type { PlaceResult } from '../google-places';
import { knownLines, writePlaceLines } from '../place-lines';
import { isReligiousPlace } from '../religious-content';
import { matchStoredPlace, nameKey, storedPlacesNear } from '../stored-places';
import { idColumnOf, ownerOf, poisTableOf } from './scope';
import { type RunRow, type TourDb, asJson, saveStep } from './shared';

/** Five miles — the page's own reach (`AROUND_MAX_M`). */
const RADIUS_M = FIVE_MILES_M;
export interface AroundPick {
  place: PlaceResult;
  kind: string;
  bucket: string;
  distanceM: number;
}

/**
 * Which of the places research named are added, in its order: open, pictured,
 * within the page's reach, of a kind the page shows, and not linked already.
 * Held to no rating: research chose them, the chains residents use among them.
 * PURE.
 */
export function pickAround(
  named: readonly PlaceResult[],
  opts: {
    center: { lat: number; lng: number };
    /** Google place ids the community already links. */
    have: ReadonlySet<string>;
  },
): AroundPick[] {
  const seen = new Set(opts.have);
  const out: AroundPick[] = [];
  for (const p of named) {
    if (!p.id || seen.has(p.id) || !p.location || !p.photos?.length) continue;
    if (p.businessStatus && p.businessStatus !== 'OPERATIONAL') continue;
    if ((p.types ?? []).some((t) => ADMINISTRATIVE_TYPES.has(t))) continue;
    if (isHotel(p.primaryType)) continue;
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
    out.push({ place: p, kind, bucket, distanceM: d });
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
     * Write the places' notes and nothing else — no lookup, no new place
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

  // What research named for the page: the library's place of that name costs
  // nothing to link, and only a name it does not hold is looked up.
  const agents = (run.step_results.agent_research as { agents?: unknown } | undefined)?.agents;
  const asked = aroundNames(agents);
  const wanted = namesToFind(
    asked,
    (links ?? []).flatMap((l) => (l.pois ? [{ poiId: l.poi_id, name: l.pois.display_name }] : [])),
  );
  const named = await findNamed(sb, wanted, {
    center,
    locality: [community.city, community.state].filter(Boolean).join(', '),
    stored: await storedPlacesNear(sb, center, RADIUS_M),
  });
  const picks = pickAround(named, { center, have });
  const names = {
    named: asked.length,
    named_linked: asked.length - wanted.length,
    named_found: named.length,
    picked: picks.length,
  };
  if (opts.dry) {
    return {
      dry: true,
      ...names,
      would_add: picks.map((p) => ({ name: p.place.displayName?.text ?? '', kind: p.kind })),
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
