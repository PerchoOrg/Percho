/**
 * `listings` step for an AREA (phase1262): what the area borrows from the
 * films already made inside it. Nothing is fetched and nothing is paid.
 *
 * HOMES. A line that says what a home costs in Marietta wants a picture of
 * homes in Marietta, and the map has none: a park's or a city hall's photos
 * are what the first draft of Greater Atlanta's film put under its prices. The
 * communities already filmed in the cities the Budget facts name hold those
 * pictures — their galleries, from the air and from the street, the source a
 * city film's Homes section has used since phase849 — and the script is
 * offered only their photographs that show homes (`areaScriptPlaces`).
 *
 * THE CITIES' OWN PLACES (phase1267). The owner, of the first two boards:
 * 「两个的照片内容都感觉不够丰富」. Research had named a square, a courthouse and
 * a station for each part, five photos each from the map. But every city of
 * the area that has a film has had its pictures looked at one by one on a
 * board — Avalon, Canton Street, Town Center Park with a concert on. The
 * places a city's film on show is cut from are lent to the area, with the
 * photographs that film shows first.
 *
 * A city with no film and no filmed community (every one outside Georgia,
 * today) gets nothing here: its places and homes are those research named, on
 * the map. Wikimedia Commons was tried for homes and is not used — a search
 * for a city's houses answers with photographs of 1910, and the files a film
 * may use (no share-alike) are few.
 */
import { type AreaChapter, type AreaResearch, parseAreaResearch } from '@/lib/cities/area-research';
import { poiIdOf } from './city-places';
import { cityTablesOf } from './scope';
import { type RunRow, type TourDb, mustWrite, saveStep } from './shared';

/** Filmed communities lent from one city. */
const PER_CITY = 3;
/** Places lent from one city's film: those it shows most. */
const PLACES_PER_CITY = 6;

/** A place of a city's film, lent to the area with the photographs that film shows. */
export interface AreaLentPlace {
  poi_id: string;
  name: string;
  city: string;
  chapter: AreaChapter;
  /** `poi_photos` ids, in the city film's order. */
  photos: string[];
}

/** The area chapter a city film's shot belongs under, by the city chapter it was cut for. */
const AREA_CHAPTER_OF: Readonly<Record<string, AreaChapter>> = {
  homes: 'budget',
  commute: 'commute',
  outdoor: 'living',
  events: 'living',
};

/**
 * The places of one city's film worth lending: those it shows most, each with
 * the photographs shown, under the area chapter its first shot's city chapter
 * maps to (the rest are "where": what the city looks like). PURE.
 */
export function lentPlaces(
  city: string,
  clips: ReadonlyArray<{ photo_id?: string; poi_id?: string; poi_name?: string; bucket?: string }>,
  max = PLACES_PER_CITY,
): AreaLentPlace[] {
  const byPoi = new Map<string, AreaLentPlace>();
  for (const clip of clips) {
    if (!clip.photo_id || !clip.poi_id) continue;
    const place = byPoi.get(clip.poi_id) ?? {
      poi_id: clip.poi_id,
      name: (clip.poi_name || city).replace(/ Community$/, ''),
      city,
      chapter: AREA_CHAPTER_OF[clip.bucket ?? ''] ?? 'where',
      photos: [],
    };
    if (!place.photos.includes(clip.photo_id)) place.photos.push(clip.photo_id);
    byPoi.set(clip.poi_id, place);
  }
  // Stable: places shown equally often stay in the film's order.
  return [...byPoi.values()]
    .map((place, i) => ({ place, i }))
    .sort((a, b) => b.place.photos.length - a.place.photos.length || a.i - b.i)
    .slice(0, max)
    .map(({ place }) => place);
}

export interface AreaHome {
  poi_id: string;
  name: string;
  city: string;
}

/**
 * The cities whose homes the Budget chapter may show: of the cities the
 * research knows, those its Budget places stand in and those its Budget facts
 * name. In the order the facts name them. PURE.
 */
export function budgetCities(research: AreaResearch): string[] {
  const facts = research.facts.filter((f) => f.chapter === 'budget');
  const stood = research.places.filter((p) => p.chapter === 'budget').map((p) => p.city);
  const known = [
    ...new Set([...research.parts.flatMap((p) => p.cities), ...research.places.map((p) => p.city)]),
  ];
  const at = (city: string) => {
    const i = facts.findIndex((f) => f.fact.includes(city));
    return i < 0 ? Number.MAX_SAFE_INTEGER : i;
  };
  return known
    .filter((city) => stood.includes(city) || facts.some((f) => f.fact.includes(city)))
    .sort((a, b) => at(a) - at(b));
}

export async function runAreaHomes(sb: TourDb, run: RunRow) {
  if (run.scope.kind !== 'area') {
    return { error: 'not_supported', message: "Lent homes and places are an area film's step." };
  }
  // The area's own tables (phase1303), read and written as a city's.
  const of = cityTablesOf(run.scope);
  const { data: area } = await sb
    .from(of.place)
    .select('id, state')
    .eq('id', run.entity_id)
    .maybeSingle();
  if (!area) return { error: 'not_found', message: 'No such area.' };
  const answered = (
    run.step_results.agent_research as
      | { agents?: { gemini_a?: { parsed?: { area?: unknown } | null } } }
      | undefined
  )?.agents?.gemini_a?.parsed?.area;
  if (!answered) return { error: 'no_research', message: 'Run the research step first.' };
  const research = parseAreaResearch(answered);
  const cities = budgetCities(research);

  const { data: communities, error } = await sb
    .from('communities')
    .select('id, name, city, tour_assemblies!inner(status, agent_film_id)')
    .eq('state', area.state)
    .eq('tour_assemblies.status', 'ready')
    .is('tour_assemblies.agent_film_id', null)
    .order('name');
  if (error) return { error: 'read_failed', message: `filmed communities: ${error.message}` };

  const homes: AreaHome[] = [];
  for (const city of cities) {
    let here = 0;
    for (const c of (communities ?? []).filter((f) => f.city === city)) {
      if (here >= PER_CITY) break;
      const poiId = await poiIdOf(sb, `percho:community:${c.id}:listing-galleries`);
      if (!poiId) continue;
      await mustWrite(
        'lend a filmed community to the area',
        sb.from(of.pois).upsert(
          {
            [of.id]: area.id,
            poi_id: poiId,
            intent_bucket: 'other',
            status: 'approved',
            distance_m: null,
          },
          { onConflict: `${of.id},poi_id`, ignoreDuplicates: true },
        ),
      );
      homes.push({ poi_id: poiId, name: c.name, city });
      here += 1;
    }
  }

  // The films on show of the cities research knows: the newest ready cut of
  // an active city is the one on show (`fetchCityFilms`).
  const known = new Set([
    ...research.parts.flatMap((p) => p.cities),
    ...research.places.map((p) => p.city),
  ]);
  const { data: filmedCities, error: citiesErr } = await sb
    .from('cities')
    .select('id, name')
    .eq('state', area.state)
    .eq('status', 'active');
  if (citiesErr) return { error: 'read_failed', message: `cities: ${citiesErr.message}` };
  const lent: AreaLentPlace[] = [];
  for (const city of filmedCities ?? []) {
    if (!known.has(city.name)) continue;
    const { data: cut } = await sb
      .from('city_tour_assemblies')
      .select('ordered_clips')
      .eq('city_id', city.id)
      .eq('status', 'ready')
      .not('cf_stream_uid', 'is', null)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    const places = lentPlaces(
      city.name,
      (cut?.ordered_clips ?? []) as Parameters<typeof lentPlaces>[1],
    );
    for (const place of places) {
      await mustWrite(
        "lend a city film's place to the area",
        sb.from(of.pois).upsert(
          {
            [of.id]: area.id,
            poi_id: place.poi_id,
            intent_bucket: 'other',
            status: 'approved',
            distance_m: null,
          },
          { onConflict: `${of.id},poi_id`, ignoreDuplicates: true },
        ),
      );
    }
    lent.push(...places);
  }
  await saveStep(sb, run, 'listings', { homes, lent });
  return {
    ok: true,
    added: 0,
    linked: homes.length,
    neighbourhoods: cities.length,
    lent: lent.length,
    cities: new Set(lent.map((p) => p.city)).size,
  };
}
