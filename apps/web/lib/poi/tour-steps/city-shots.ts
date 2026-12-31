import { cityLimits, stateName } from '@/lib/cities/add-city';
/**
 * `shots` step — the pictures a city film's direction asks for, searched one
 * by one (phase859). City films only; after the fetch steps, before `tag`.
 *
 * The fetch steps take photos of PLACES: Google's, the city's sites', Commons'.
 * The direction asks for PICTURES — "the brick ruins of the mill rising from
 * the forest floor", "the covered bridge over Vickery Creek", "an aerial of
 * the river where the creek meets it" — and a place's general photos seldom
 * hold them: Roswell's materials (phase856) had no mill ruins, no bridge, no
 * river aerial, and three beats without a place fell back on the same pool.
 *
 * So each wanted picture is turned into searches — a cheap call writes, for
 * each, the Google Maps place that would show it and a Commons query — and
 * what they find is fetched and filed to its beat (`beat_places`). Every
 * photo then goes through `tag`, `fingerprint` and the pool's rules like any
 * other.
 */
import { askJson } from '@/lib/cities/ask';
import {
  type CityHighlight,
  KIND_BUCKET,
  KIND_CHAPTER,
  highlightsOf,
} from '@/lib/cities/highlights';
import { readCityPhotoPool } from '@/lib/cities/photo-pool';
import { insideLimits } from '@/lib/cities/region';
import { haversineMeters } from '@/lib/geo/distance';
import type { CommonsFile } from '../commons';
import { ADMINISTRATIVE_TYPES } from '../community-tour';
import { CITY_SCOPE } from '../entity-scope';
import { searchText } from '../google-places';
import { fetchPhotosForPoi } from '../poi-actions-core';
import { isReligiousPlace } from '../religious-content';
import { matchStoredPlace, storedPlacesNear } from '../stored-places';
import { commonsPlaceOf, namesPlace, searchCommons, storeCommonsFiles } from './city-commons';
import { cityOfRun, cityViewsPlaceId, ensureCityPlace, poiIdOf } from './city-places';
import { schoolLevel } from './city-script';
import { type RunRow, type TourDb, asJson, mustWrite, saveStep } from './shared';

/** Google photos fetched for a place a wanted picture found. */
const PHOTOS_PER_SHOT_PLACE = 5;
const COMMONS_PER_SHOT = 3;
/** The key `tried` holds once a run has searched its city's downtown. */
const DOWNTOWN = '\u0000downtown';
/** A place further than this from city hall is not this city's. */
const MAX_DISTANCE_M = 15_000;
/** Places a beat about places of a kind should stand on (phase868). */
const KIN_MIN_PLACES = 3;
/** A place this few people have reviewed is not one a film names. */
const KIN_MIN_REVIEWS = 10;
/** The chapters told by places of a kind; schools, homes and roads are found their own way. */
const KIN_CHAPTERS = new Set(['outdoor', 'daily', 'events', 'history', 'downtown']);
/** One shop, restaurant or bar is never a kind a film shows more of. */
const COMMERCIAL_TYPE = /restaurant|cafe|bar|store|shop|food|bakery|grocery|supermarket/;

/**
 * A wanted picture of a street or of downtown (phase872). Roswell's "wide brick
 * sidewalks of Canton Street" searched Commons for "Canton Street Roswell
 * Georgia" and found nothing; "downtown Roswell Georgia" finds two CC0 street
 * views. Its line then played a shopping centre's clock tower. PURE.
 */
export function isStreetPicture(shot: string): boolean {
  return /\b(downtown|main street|[A-Z][a-z]+ (Street|Avenue|Road)|storefronts?|sidewalks?)\b/.test(
    shot,
  );
}

/** What to search to find more places of a Google type: "stable" → "stables". PURE. */
export function kindOf(primaryType: string | null): string | null {
  if (!primaryType) return null;
  if (/^(point_of_interest|establishment|tourist_attraction|premise|geocode)$/.test(primaryType))
    return null;
  if (COMMERCIAL_TYPE.test(primaryType)) return null;
  const words = primaryType.replace(/_/g, ' ');
  if (/s$/.test(words)) return words;
  return /[^aeiou]y$/.test(words) ? `${words.slice(0, -1)}ies` : `${words}s`;
}

/** Schools of one level looked for on the map when none of it has a usable photograph. */
const SCHOOLS_TRIED = 4;
/** A level holding this many fetched photographs is looked for no further. */
const SCHOOL_PHOTOS = 6;

/**
 * The schools to look for on the map (phase1462): of each level — elementary,
 * middle, high — with no usable photograph among the city's places, the ones
 * the profile ranks, best first. Bothell's film named high schools alone:
 * research had given one elementary and one middle school, with one photograph
 * each on the map. PURE.
 */
export function schoolsToFind(
  ranked: ReadonlyArray<{ level?: string; name?: string }>,
  shown: readonly string[],
): Array<{ level: string; names: string[] }> {
  const held = new Set(shown.map((name) => schoolLevel(name)));
  return (['elementary', 'middle', 'high'] as const).flatMap((level) => {
    if (held.has(level)) return [];
    const names = ranked.flatMap((s) => (s.level === level && s.name ? [s.name] : []));
    return names.length > 0 ? [{ level, names: names.slice(0, SCHOOLS_TRIED) }] : [];
  });
}

/** Words any school may have in its name. */
const SCHOOL_WORDS = new Set(
  'the of at and school elementary primary middle high junior senior academy international public'.split(
    ' ',
  ),
);

/** Whether two names are one school's: "Frantz Coe Elementary School" is "Coe Elementary" on the map. PURE. */
export function sameSchool(a: string, b: string): boolean {
  const words = (name: string) =>
    name
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length > 2 && !SCHOOL_WORDS.has(w));
  const other = words(b);
  return words(a).some((w) => other.includes(w));
}

interface Beat {
  chapter: string;
  shots: string[];
  highlights: string[];
}

/**
 * The pictures research asked for (phase896): each place it marked to carry
 * the film (hero, supporting) with what it said the camera should show, as
 * a beat of one shot. Used when the run has no direction — none since the
 * story step went. PURE.
 */
export function researchBeats(highlights: readonly CityHighlight[]): Beat[] {
  return highlights
    .filter(
      (h) => (h.film_priority === 'hero' || h.film_priority === 'supporting') && h.visual_hook,
    )
    .map((h) => ({
      chapter: KIND_CHAPTER[h.kind],
      shots: [h.visual_hook as string],
      highlights: [h.name],
    }));
}

/** The bucket a beat's chapter files a found place under. */
const CHAPTER_BUCKET: Record<string, string> = {
  schools: KIND_BUCKET.schools,
  homes: KIND_BUCKET.homes,
  commute: KIND_BUCKET.commute,
  outdoor: KIND_BUCKET.outdoors,
  daily: KIND_BUCKET.daily,
  downtown: KIND_BUCKET.downtown,
  events: KIND_BUCKET.events,
  history: KIND_BUCKET.landmark,
};

export function queriesPrompt(city: string, state: string, beats: readonly Beat[]): string {
  return `A film about ${city}, ${state} needs these pictures. For each, write the searches that would find a real photograph of it:
- "maps": the name of ONE real place in or next to ${city} as Google Maps would find it, whose visitors' photos would show this picture ("Roswell Mill Covered Bridge", "Vickery Creek Trail") — or "" if no single place would (a general view of streets, a neighbourhood from the air).
- "commons": a short Wikimedia Commons search for it, naming ${city} ("Roswell Georgia mill ruins") — or "".
Never a single shop or restaurant, never a place of worship.

PICTURES
${beats
  .flatMap((b, i) => b.shots.map((shot, j) => `${i + 1}.${j + 1} [${b.chapter}] ${shot}`))
  .join('\n')}

Return ONLY JSON: {"searches":[{"beat":1,"shot":1,"maps":"…","commons":"…"}]}`;
}

export async function runCityShots(sb: TourDb, run: RunRow) {
  if (run.scope.kind !== 'city') {
    return { error: 'not_supported', message: "Wanted pictures are a city film's step." };
  }
  const story = run.step_results.story as { beats?: Beat[] } | undefined;
  const highlights = highlightsOf(run.step_results);
  // A direction's beats (an older run's), else what research said the camera
  // should show at the places that carry the film (phase896).
  const beats = story?.beats?.length ? story.beats : researchBeats(highlights);
  if (beats.length === 0) {
    const result = { skipped: 'nothing asks for particular pictures' };
    await saveStep(sb, run, 'shots', result);
    return result;
  }
  const city = await cityOfRun(sb, run.entity_id);
  if (!city || city.lat == null || city.lng == null)
    return { error: 'not_found', message: 'No such city.' };
  const state = (await stateName(city.state).catch(() => null)) ?? city.state;
  const centre = { lat: Number(city.lat), lng: Number(city.lng) };
  const where = { name: city.name, ...centre, state, code: city.state };
  // Places the library already holds here: a wanted picture's place that is
  // one of them, whole, is not searched for again (phase1022.15 — a Text
  // Search is a paid call; 2,342 were made on 2026-12-13 in eleven hours).
  const stored = await storedPlacesNear(sb, centre, 10_000);
  const limits = await cityLimits(sb, city.id);

  const asked = await askJson(queriesPrompt(city.name, state, beats), {
    label: 'picture searches',
    place: city.name,
    reasoning: 'low',
  });
  if (!asked.ok) return { error: 'queries_failed', message: asked.error };
  const searches = ((asked.value as { searches?: unknown }).searches ?? []) as Array<{
    beat?: number;
    shot?: number;
    maps?: string;
    commons?: string;
  }>;

  // Where a beat's highlights are filed: its first one's place, if it has one.
  // A direction names them by its ids, research's beats by name.
  const beatHome = async (b: Beat): Promise<string | null> => {
    for (const id of b.highlights) {
      const h = highlights.find((x) => x.story_id === id || x.name === id);
      const poiId = h?.place_id ? await poiIdOf(sb, h.place_id) : null;
      if (poiId) return poiId;
    }
    return null;
  };

  // What earlier runs found for the same wanted picture (phase862): a search
  // answers differently from run to run — the mill ruins found the machine
  // shop once and only the park the next time — so a find is kept and
  // offered again beside whatever this run finds.
  const { data: earlierRuns } = await sb
    .from('city_tour_runs')
    .select('id, step_results')
    .eq('city_id', city.id)
    .neq('id', run.id)
    .not('step_results->shots', 'is', null)
    .order('created_at', { ascending: false })
    .limit(10);
  const earlier = new Map<string, Set<string>>();
  const { data: cityPlaces } = await sb
    .from('city_pois')
    .select('poi_id, pois!inner(display_name)')
    .eq('city_id', city.id)
    .neq('status', 'rejected');
  const poiByName = new Map(
    (
      (cityPlaces ?? []) as Array<{ poi_id: string; pois: { display_name: string | null } | null }>
    ).map((l) => [l.pois?.display_name ?? '', l.poi_id]),
  );
  for (const r of earlierRuns ?? []) {
    const rows = ((r.step_results as { shots?: { searches?: Array<Record<string, unknown>> } })
      .shots?.searches ?? []) as Array<{ shot?: string; place?: string; poi_id?: string }>;
    for (const row of rows) {
      const poiId = row.poi_id ?? (row.place ? poiByName.get(row.place) : undefined);
      if (!row.shot || !poiId) continue;
      const set = earlier.get(row.shot) ?? new Set<string>();
      set.add(poiId);
      earlier.set(row.shot, set);
    }
  }

  /**
   * A place found on the map, if it is one this city's film may show: stored,
   * linked to the city and its photos fetched. `why` says why not.
   */
  type Found = Awaited<ReturnType<typeof searchText>>[number];
  const takePlace = async (
    place: Found | undefined,
    fallbackName: string,
    bucket: string,
  ): Promise<{ poiId: string | null; why: string; name?: string; photos?: number }> => {
    const at = place?.location
      ? { lat: place.location.latitude, lng: place.location.longitude }
      : null;
    const transitOrSchool = /school|transit|station|highway|route/i.test(
      (place?.types ?? []).join(' '),
    );
    if (!place?.id) return { poiId: null, why: 'nothing on the map' };
    if (place.types?.some((t) => ADMINISTRATIVE_TYPES.has(t)))
      return { poiId: null, why: 'an area, not a place' };
    if (
      isReligiousPlace({
        name: place.displayName?.text ?? fallbackName,
        primaryType: place.primaryType ?? null,
        types: place.types ?? null,
      })
    )
      return { poiId: null, why: 'a place of worship' };
    if (at && haversineMeters(centre, at) > MAX_DISTANCE_M)
      return { poiId: null, why: 'too far from the city' };
    if (at && !transitOrSchool && insideLimits(limits, at) === false)
      return { poiId: null, why: "outside the city's limits" };
    const { data: poi, error } = await sb
      .from('pois')
      .upsert(
        {
          google_place_id: place.id,
          display_name: place.displayName?.text ?? fallbackName,
          formatted_address: place.formattedAddress ?? null,
          primary_type: place.primaryType ?? null,
          types: place.types ?? null,
          rating: place.rating ?? null,
          user_ratings_total: place.userRatingCount ?? null,
          raw_place: asJson(place),
          location: at ? `(${at.lng},${at.lat})` : null,
          refreshed_at: new Date().toISOString(),
        },
        { onConflict: 'google_place_id' },
      )
      .select('id')
      .single();
    if (error || !poi) return { poiId: null, why: `not stored: ${error?.message ?? 'no row'}` };
    await mustWrite(
      "link a wanted picture's place",
      sb.from('city_pois').upsert(
        {
          city_id: city.id,
          poi_id: poi.id,
          intent_bucket: bucket,
          status: 'approved',
          distance_m: at ? Math.round(haversineMeters(centre, at)) : null,
        },
        { onConflict: 'city_id,poi_id', ignoreDuplicates: true },
      ),
    );
    const got = await fetchPhotosForPoi(CITY_SCOPE, city.id, poi.id, {
      max: PHOTOS_PER_SHOT_PLACE,
      actor: 'service',
      topUp: true,
    });
    return {
      poiId: poi.id,
      why: '',
      name: place.displayName?.text ?? fallbackName,
      photos: got.fetched + got.reused,
    };
  };

  const beatPlaces: Record<string, string[]> = {};
  const found: Array<Record<string, unknown>> = [];
  const taken = new Set<string>();

  /**
   * What a Commons search found for a beat, filed: on the beat's own place the
   * files whose title names it, the rest on the city's general views. Until
   * phase1572 all of them went on the beat's place, and the film named them
   * for it: Rome's city hall was "Broadview", Grayson's "Grayson Commons".
   */
  const storeFinds = async (beat: Beat, files: CommonsFile[], add: (poiId: string) => void) => {
    const home = await beatHome(beat);
    let stored = 0;
    if (home) {
      const place = await commonsPlaceOf(sb, home);
      const its = files.filter((f) => namesPlace(f.title, place.name, city.name, state));
      stored = await storeCommonsFiles(sb, home, its, COMMONS_PER_SHOT, taken, where, place);
      if (stored > 0) add(home);
    }
    const rest = files.filter((f) => !taken.has(f.title));
    if (rest.length === 0 || stored >= COMMONS_PER_SHOT) return stored;
    const views = await ensureCityPlace(sb, city, {
      placeId: cityViewsPlaceId(city.id),
      name: city.name,
      type: 'city_view',
    });
    const n = await storeCommonsFiles(sb, views, rest, COMMONS_PER_SHOT - stored, taken, where);
    if (n > 0) add(views);
    return stored + n;
  };

  const tried = new Map<string, string | null>();
  for (const s of searches) {
    const bi = (s.beat ?? 0) - 1;
    const beat = beats[bi];
    const shot = beat?.shots[(s.shot ?? 0) - 1];
    if (!beat || !shot) continue;
    const row: Record<string, unknown> = { beat: bi + 1, shot };
    const add = (poiId: string) => {
      const list = beatPlaces[String(bi)] ?? [];
      if (!list.includes(poiId)) list.push(poiId);
      beatPlaces[String(bi)] = list;
    };

    // The place whose photos would show it.
    const q = s.maps?.trim();
    if (q) {
      row.maps = q;
      if (!tried.has(q)) {
        let poiId: string | null = null;
        let why = '';
        try {
          const known = matchStoredPlace(q, stored, centre);
          const [place] = known
            ? [known]
            : await searchText(`${q}, ${city.name}, ${city.state}`, {
                center: centre,
                radiusMeters: 10_000,
              });
          const took = await takePlace(place, q, CHAPTER_BUCKET[beat.chapter] ?? 'other');
          why = took.why;
          poiId = took.poiId;
          if (took.poiId) {
            row.place = took.name;
            row.photos = took.photos;
          }
        } catch (err) {
          why = (err as Error).message.slice(0, 160);
        }
        if (why) row.skipped = why;
        tried.set(q, poiId);
      } else {
        row.place = '(searched above)';
      }
      const poiId = tried.get(q);
      if (poiId) {
        add(poiId);
        row.poi_id = poiId;
      }
    }
    // And what earlier runs found for the same picture.
    const kept = [...(earlier.get(shot) ?? [])].filter((id) => id !== tried.get(q ?? ''));
    for (const id of kept) add(id);
    if (kept.length > 0) row.kept = kept.length;

    // Commons, filed under the beat's own place where it is of that place.
    const c = s.commons?.trim();
    if (c) {
      const words = city.name.toLowerCase().split(/\s+/);
      const files = (await searchCommons(c)).filter((f) =>
        words.every((w) => f.title.toLowerCase().includes(w)),
      );
      row.commons = c;
      row.commons_added = await storeFinds(beat, files, add);
    }
    // A street's picture is searched as downtown too, once a run.
    if (isStreetPicture(shot) && !tried.has(DOWNTOWN)) {
      tried.set(DOWNTOWN, null);
      const query = `downtown ${city.name} ${state}`;
      const words = city.name.toLowerCase().split(/\s+/);
      const files = (await searchCommons(query)).filter((f) =>
        words.every((w) => f.title.toLowerCase().includes(w)),
      );
      row.downtown = query;
      row.downtown_added = await storeFinds(beat, files, add);
    }
    found.push(row);
  }

  // A beat about a KIND of place told by one of it (phase868): Milton's "horse
  // country" beat named Sunny Brook Stables, whose 8 photos left 2 a film can
  // use, and the line played over country roads. A beat with fewer than
  // `KIN_MIN_PLACES` places, in a chapter that is about places of a kind,
  // takes the best-known others of its first place's kind inside the limits.
  const kin: Array<Record<string, unknown>> = [];
  for (const [bi, beat] of beats.entries()) {
    if (!KIN_CHAPTERS.has(beat.chapter)) continue;
    const own = new Set(beatPlaces[String(bi)] ?? []);
    const homes: string[] = [];
    for (const id of beat.highlights) {
      const h = highlights.find((x) => x.story_id === id || x.name === id);
      const poiId = h?.place_id ? await poiIdOf(sb, h.place_id) : null;
      if (poiId) {
        own.add(poiId);
        homes.push(poiId);
      }
    }
    if (own.size >= KIN_MIN_PLACES || homes.length === 0) continue;
    const { data: first } = await sb
      .from('pois')
      .select('display_name, primary_type')
      .eq('id', homes[0] as string)
      .maybeSingle();
    const kind = kindOf(first?.primary_type ?? null);
    if (!kind) continue;
    const query = `${kind} in ${city.name}, ${state}`;
    const results = await searchText(query, { center: centre, radiusMeters: MAX_DISTANCE_M }).catch(
      () => [],
    );
    const ranked = results
      .filter((r) => r.id && (r.userRatingCount ?? 0) >= KIN_MIN_REVIEWS)
      .filter((r) => !COMMERCIAL_TYPE.test(r.primaryType ?? ''))
      .sort((a, b) => (b.userRatingCount ?? 0) - (a.userRatingCount ?? 0));
    const added: string[] = [];
    for (const r of ranked) {
      if (own.size >= KIN_MIN_PLACES) break;
      const took = await takePlace(
        r,
        r.displayName?.text ?? kind,
        CHAPTER_BUCKET[beat.chapter] ?? 'other',
      );
      if (!took.poiId || own.has(took.poiId)) continue;
      own.add(took.poiId);
      const list = beatPlaces[String(bi)] ?? [];
      list.push(took.poiId);
      beatPlaces[String(bi)] = list;
      added.push(`${took.name} (${took.photos ?? 0})`);
    }
    kin.push({ beat: bi + 1, query, added });
  }

  // The level of school the city's places have no usable picture of.
  const schools: Array<{ level: string; school: string; found: string }> = [];
  const ranked = ((
    run.step_results.profile as
      | { fundamentals?: { education?: { schools?: Array<{ level?: string; name?: string }> } } }
      | undefined
  )?.fundamentals?.education?.schools ?? []) as Array<{ level?: string; name?: string }>;
  const pool = await readCityPhotoPool(sb, city.id, city.name);
  const pictured = pool.filter((p) => p.usable && p.bucket === 'schools').map((p) => p.place);
  for (const { level, names } of schoolsToFind(ranked, pictured)) {
    let photos = 0;
    for (const name of names) {
      if (photos >= SCHOOL_PHOTOS) break;
      const full = /school|academy/i.test(name) ? name : `${name} School`;
      const [place] = await searchText(`${full}, ${city.name}, ${city.state}`, {
        center: centre,
        radiusMeters: 10_000,
      }).catch(() => []);
      const as = place?.displayName?.text ?? '';
      // Another school than the one asked for is not it.
      if (schoolLevel(as) !== level || !sameSchool(name, as)) {
        schools.push({ level, school: name, found: as ? `the map answered ${as}` : 'nothing' });
        continue;
      }
      const took = await takePlace(place, full, CHAPTER_BUCKET.schools ?? 'schools');
      schools.push({ level, school: name, found: took.why || `${took.photos ?? 0} photo(s)` });
      if (!took.poiId) continue;
      photos += took.photos ?? 0;
      beatPlaces.schools = [...(beatPlaces.schools ?? []), took.poiId];
    }
  }

  const result = { searches: found, kin, schools, beat_places: beatPlaces };
  await saveStep(sb, run, 'shots', result);
  return {
    ok: true,
    places: found.filter((f) => typeof f.photos === 'number').length,
    commons: found.reduce((n, f) => n + ((f.commons_added as number) ?? 0), 0),
    searched: found.length,
  };
}
