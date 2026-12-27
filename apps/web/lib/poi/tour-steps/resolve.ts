import { cityLimits } from '@/lib/cities/add-city';
import type { AreaPlace } from '@/lib/cities/area-research';
import { type CityHighlight, homesPlaceId } from '@/lib/cities/highlights';
import { insideLimits } from '@/lib/cities/region';
/**
 * `resolve` step — Google Places Text Search firewall over the agents'
 * candidate POIs. A name the agents invented resolves to nothing and is
 * dropped here rather than reaching the photo fetch.
 */
import { FIVE_MILES_M } from '@/lib/geo/distance';
import { AREA_PHOTOS_PER_PLACE, CITY_PHOTOS_PER_PLACE } from './photos';
import { filmedAsCity, idColumnOf, poisTableOf } from './scope';
import { type RunRow, type TourDb, saveStep, setRunStatus } from './shared';

/** How far from its centre an area's place may be: the mountains and the coast a weekend reaches. */
const AREA_REACH_M = 160_000;

export async function runResolve(sb: TourDb, run: RunRow) {
  const research = run.step_results.agent_research as
    | {
        agents: {
          gemini_a?: {
            ok?: boolean;
            parsed?: { pois?: unknown[]; highlights?: CityHighlight[] } | null;
          };
          gemini_b?: { ok?: boolean; parsed?: { pois?: unknown[] } | null };
        };
        community?: {
          name?: string | null;
          lat?: number | null;
          lng?: number | null;
          city?: string | null;
          state?: string | null;
          /** An area film's research (phase1262): its places lie across a metro. */
          area?: boolean;
        };
      }
    | undefined;

  if (!research?.agents) {
    return { error: 'no_research', message: 'Run the research step first.' };
  }

  const candidates: Array<{
    name: string;
    bucket: string;
    why: string;
    shot_note: string;
    source: string;
    confidence: 'high' | 'medium';
    agent: 'gemini_a' | 'gemini_b';
    locality?: string;
  }> = [];

  for (const agent of ['gemini_a', 'gemini_b'] as const) {
    const a = research.agents[agent];
    if (!a?.ok || !a.parsed?.pois) continue;
    for (const raw of a.parsed.pois) {
      const p = raw as {
        name?: string;
        bucket?: string;
        why?: string;
        shot_note?: string;
        source?: string;
        confidence?: string;
        locality?: string;
      };
      if (!p.name) continue;
      candidates.push({
        name: p.name,
        bucket: p.bucket ?? 'other',
        why: p.why ?? '',
        shot_note: p.shot_note ?? '',
        source: p.source ?? '',
        confidence: p.confidence === 'high' ? 'high' : 'medium',
        agent,
        ...(p.locality ? { locality: p.locality } : {}),
      });
    }
  }

  const center = {
    lat: research.community?.lat ?? 0,
    lng: research.community?.lng ?? 0,
  };
  if (!center.lat || !center.lng) {
    return { error: 'no_community_center', message: 'Community has no lat/lng.' };
  }

  const { ADMINISTRATIVE_TYPES, resolveCandidates } = await import('@/lib/poi/community-tour');
  const { findPlaces } = await import('@/lib/poi/find-places');
  const { searchText } = await import('@/lib/poi/google-places');
  // Suburban default — the <4 POI widen hook lives at step 4. A city film
  // (phase318) searches the whole town around its centre.
  // An area's places (phase1262) are named with their own cities and lie
  // across the metro and the country a weekend reaches: the search leans on
  // the widest circle Places takes, and a place may be a hundred miles out.
  const area = run.scope.kind === 'area';
  const radiusMeters = area ? 50_000 : run.scope.kind === 'city' ? 10000 : 6000;
  // The community's real city/state, not the agent's guess at a street address.
  const locality = [research.community?.city, research.community?.state].filter(Boolean).join(', ');
  // What neighbouring communities' runs already stored (phase707): read once,
  // used for the researched names and for the fill.
  const { storedPlacesNear } = await import('@/lib/poi/stored-places');
  // …and none is taken from the library by its name alone: across fifty
  // cities a name ("Town Green", "City Hall") is several places.
  const stored = area
    ? []
    : await storedPlacesNear(sb, center, Math.max(radiusMeters, FIVE_MILES_M));
  // Its number first, and bought only where the library has it not (phase1348).
  // An area's name may be a district's before it is a place's (phase1267): then
  // the answers under the first are wanted too.
  const photos = area
    ? AREA_PHOTOS_PER_PLACE
    : filmedAsCity(run.scope)
      ? CITY_PHOTOS_PER_PLACE
      : undefined;
  const find: typeof searchText = async (query, bias) => {
    const places = await findPlaces(sb, query, bias, { photos });
    return area && places[0]?.types?.some((t) => ADMINISTRATIVE_TYPES.has(t))
      ? searchText(query, bias)
      : places;
  };
  const result = await resolveCandidates(
    candidates,
    center,
    radiusMeters,
    locality,
    stored,
    area ? AREA_REACH_M : undefined,
    find,
  );

  // The community's own clubhouse / pool / HOA on Google feeds its amenity act
  // (phase366). Research looks outward and never proposes these. If it did
  // resolve one, the own-place copy wins so the place lands in `amenities`.
  const communityName = research.community?.name;
  if (run.scope.kind === 'community' && communityName) {
    const { findOwnPlaces } = await import('@/lib/poi/own-places');
    const own = await findOwnPlaces(sb, communityName, locality, center);
    const ownIds = new Set(own.map((p) => p.place_id));
    result.resolved = [...own, ...result.resolved.filter((r) => !ownIds.has(r.place_id))];
  }

  // Enough surrounding candidates that the editorial pass still leaves the
  // plan its budget (phase366.8 — short research made 36s and 52s films).
  if (run.scope.kind === 'community') {
    const { fillSurroundings } = await import('@/lib/poi/fill-places');
    const fill = await fillSurroundings(result.resolved, center, stored);
    result.resolved = [...result.resolved, ...fill].sort((a, b) => b.score - a.score);
  }

  // A city's places are its highlights (phase849): no top-rated merchants from
  // the map, and nothing outside the city's limits but a school — research
  // for Johns Creek returned Suwanee's park and Peachtree Corners' Forum.
  let highlights: CityHighlight[] | undefined;
  let areaPlaces: AreaPlace[] | undefined;
  if (area) {
    result.resolved = result.resolved.filter((r) => r.source !== 'google_top_rated');
    const placed = new Map(
      result.resolved.flatMap((r) => {
        const at = /^highlight:(\d+)$/.exec(r.shot_note)?.[1];
        return at ? [[Number(at), r.place_id] as const] : [];
      }),
    );
    const named = (
      research.agents.gemini_a?.parsed as { area?: { places?: AreaPlace[] } } | null | undefined
    )?.area?.places;
    areaPlaces = (named ?? []).map((p, i) => ({ ...p, place_id: placed.get(i) ?? null }));
  } else if (run.scope.kind === 'city') {
    const limits = await cityLimits(sb, run.entity_id);
    result.resolved = result.resolved.filter((r) => r.source !== 'google_top_rated');
    // A school may stand just outside the limits, and the way out of town —
    // the interchange, the station — usually does.
    const outside = (r: (typeof result.resolved)[number]) =>
      r.bucket !== 'schools' &&
      r.bucket !== 'transit' &&
      insideLimits(limits, { lat: r.lat, lng: r.lng }) === false;
    for (const r of result.resolved.filter(outside)) {
      result.dropped.push({
        name: r.name,
        bucket: r.bucket,
        reason: "outside the city's limits",
        agent: 'gemini_a',
      });
    }
    result.resolved = result.resolved.filter((r) => !outside(r));
    const placed = new Map(
      result.resolved.flatMap((r) => {
        const at = /^highlight:(\d+)$/.exec(r.shot_note)?.[1];
        return at ? [[Number(at), r.place_id] as const] : [];
      }),
    );
    highlights = (research.agents.gemini_a?.parsed?.highlights ?? []).map((h, i) => ({
      ...h,
      // A neighbourhood is not looked up on the map: its place is the one the
      // `listings` step files its gallery photos under.
      place_id: h.kind === 'homes' ? homesPlaceId(run.entity_id, h.name) : (placed.get(i) ?? null),
    }));
  }

  // Mark which of these the community ALREADY has, and which already earn
  // their place in the film.
  //
  // Research is a grounded Gemini call, so two runs a day apart agreed on only
  // 53% of place_ids. That is fine as long as a re-run is additive — the POI
  // set is durable and this step only ever adds to it — but the panel could
  // not show which was which, and neither could the budget (see `incumbent` in
  // photos.ts). Owner 2026-08-20 wants a re-run "highly repeatable for good
  // quality"; making the RESULT stable is more attainable than making the
  // model deterministic.
  const { data: existing } = (await sb
    .from(poisTableOf(run.scope))
    .select('poi_id, pois!inner(google_place_id)')
    .eq(idColumnOf(run.scope), run.entity_id)) as {
    data: Array<{ poi_id: string; pois: { google_place_id: string | null } | null }> | null;
  };
  const knownPlaceIds = new Map(
    (existing ?? [])
      .filter((e) => e.pois?.google_place_id)
      .map((e) => [e.pois?.google_place_id as string, e.poi_id]),
  );
  const { data: approvedRows } = (await sb
    .from('poi_photos')
    .select('poi_id')
    .in('poi_id', [...knownPlaceIds.values()])
    .eq('status', 'approved')) as { data: Array<{ poi_id: string }> | null };
  const inFilm = new Set((approvedRows ?? []).map((r) => r.poi_id));

  const annotated = {
    ...result,
    resolved: result.resolved.map((r) => {
      const poiId = knownPlaceIds.get(r.place_id);
      return { ...r, is_new: !poiId, in_film: !!poiId && inFilm.has(poiId) };
    }),
  };
  await saveStep(
    sb,
    run,
    'resolve',
    areaPlaces
      ? { ...annotated, area_places: areaPlaces }
      : highlights
        ? { ...annotated, highlights }
        : annotated,
  );
  await setRunStatus(sb, run, result.resolved.length >= 4 ? 'fetching_photos' : 'resolving');
  return {
    resolved: result.resolved.length,
    dropped: result.dropped.length,
    from_library: result.from_library ?? 0,
  };
}

// ─── step: photos ───────────────────────────────────────────────────────────
