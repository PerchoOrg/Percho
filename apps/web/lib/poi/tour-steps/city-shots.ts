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
import { KIND_BUCKET, highlightsOf } from '@/lib/cities/highlights';
import { insideLimits } from '@/lib/cities/region';
import { haversineMeters } from '@/lib/geo/distance';
import { ADMINISTRATIVE_TYPES } from '../community-tour';
import { CITY_SCOPE } from '../entity-scope';
import { searchText } from '../google-places';
import { fetchPhotosForPoi } from '../poi-actions-core';
import { isReligiousPlace } from '../religious-content';
import { searchCommons, storeCommonsFiles } from './city-commons';
import { cityOfRun, cityViewsPlaceId, ensureCityPlace, poiIdOf } from './city-places';
import { type RunRow, type TourDb, asJson, mustWrite, saveStep } from './shared';

/** Google photos fetched for a place a wanted picture found. */
const PHOTOS_PER_SHOT_PLACE = 6;
const COMMONS_PER_SHOT = 3;
/** A place further than this from city hall is not this city's. */
const MAX_DISTANCE_M = 15_000;

interface Beat {
  chapter: string;
  shots: string[];
  highlights: string[];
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

function queriesPrompt(city: string, state: string, beats: readonly Beat[]): string {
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
  if (!story?.beats?.length) {
    // A city researched without a direction has no wanted pictures to find.
    const result = { skipped: 'no story — nothing asks for particular pictures' };
    await saveStep(sb, run, 'shots', result);
    return result;
  }
  const city = await cityOfRun(sb, run.entity_id);
  if (!city || city.lat == null || city.lng == null)
    return { error: 'not_found', message: 'No such city.' };
  const state = (await stateName(city.state).catch(() => null)) ?? city.state;
  const centre = { lat: Number(city.lat), lng: Number(city.lng) };
  const limits = await cityLimits(sb, city.id);

  const asked = await askJson(queriesPrompt(city.name, state, story.beats), {
    maxOutputTokens: 4000,
    temperature: 0.2,
  });
  if (!asked.ok) return { error: 'queries_failed', message: asked.error };
  const searches = ((asked.value as { searches?: unknown }).searches ?? []) as Array<{
    beat?: number;
    shot?: number;
    maps?: string;
    commons?: string;
  }>;

  // Where a beat's highlights are filed: a Commons find goes on its first one.
  const highlights = highlightsOf(run.step_results);
  const beatHome = async (b: Beat) => {
    for (const id of b.highlights) {
      const h = highlights.find((x) => x.story_id === id);
      const poiId = h?.place_id ? await poiIdOf(sb, h.place_id) : null;
      if (poiId) return poiId;
    }
    return ensureCityPlace(sb, city, {
      placeId: cityViewsPlaceId(city.id),
      name: city.name,
      type: 'city_view',
    });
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

  const beatPlaces: Record<string, string[]> = {};
  const found: Array<Record<string, unknown>> = [];
  const taken = new Set<string>();
  const tried = new Map<string, string | null>();
  for (const s of searches) {
    const bi = (s.beat ?? 0) - 1;
    const beat = story.beats[bi];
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
          const [place] = await searchText(`${q}, ${city.name}, ${city.state}`, {
            center: centre,
            radiusMeters: 10_000,
          });
          const at = place?.location
            ? { lat: place.location.latitude, lng: place.location.longitude }
            : null;
          const transitOrSchool = /school|transit|station|highway|route/i.test(
            (place?.types ?? []).join(' '),
          );
          if (!place?.id) why = 'nothing on the map';
          else if (place.types?.some((t) => ADMINISTRATIVE_TYPES.has(t)))
            why = 'an area, not a place';
          else if (
            isReligiousPlace({
              name: place.displayName?.text ?? q,
              primaryType: place.primaryType ?? null,
              types: place.types ?? null,
            })
          )
            why = 'a place of worship';
          else if (at && haversineMeters(centre, at) > MAX_DISTANCE_M)
            why = 'too far from the city';
          else if (at && !transitOrSchool && insideLimits(limits, at) === false)
            why = "outside the city's limits";
          else {
            const { data: poi, error } = await sb
              .from('pois')
              .upsert(
                {
                  google_place_id: place.id,
                  display_name: place.displayName?.text ?? q,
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
            if (error || !poi) why = `not stored: ${error?.message ?? 'no row'}`;
            else {
              poiId = poi.id;
              await mustWrite(
                "link a wanted picture's place",
                sb.from('city_pois').upsert(
                  {
                    city_id: city.id,
                    poi_id: poi.id,
                    intent_bucket: CHAPTER_BUCKET[beat.chapter] ?? 'other',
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
              row.place = place.displayName?.text ?? q;
              row.photos = got.fetched + got.reused;
            }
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

    // Commons, filed under the beat's own place.
    const c = s.commons?.trim();
    if (c) {
      const words = city.name.toLowerCase().split(/\s+/);
      const files = (await searchCommons(c)).filter((f) =>
        words.every((w) => f.title.toLowerCase().includes(w)),
      );
      const home = await beatHome(beat);
      const n = files.length
        ? await storeCommonsFiles(sb, home, files, COMMONS_PER_SHOT, taken)
        : 0;
      row.commons = c;
      row.commons_added = n;
      if (n > 0) add(home);
    }
    found.push(row);
  }

  const result = { searches: found, beat_places: beatPlaces };
  await saveStep(sb, run, 'shots', result);
  return {
    ok: true,
    places: found.filter((f) => typeof f.photos === 'number').length,
    commons: found.reduce((n, f) => n + ((f.commons_added as number) ?? 0), 0),
    searched: found.length,
  };
}
