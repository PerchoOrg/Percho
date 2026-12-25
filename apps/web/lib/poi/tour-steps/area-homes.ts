/**
 * `listings` step for an AREA (phase1262): the homes its Budget chapter shows.
 *
 * A line that says what a home costs in Marietta wants a picture of homes in
 * Marietta, and the map has none: a park's or a city hall's photos are what
 * the first draft of Greater Atlanta's film put under its prices. The
 * communities already filmed in the cities the Budget facts name hold those
 * pictures — their galleries, from the air and from the street, the source a
 * city film's Homes section has used since phase849. Their gallery places are
 * lent to the area: nothing is fetched and nothing is paid, and the script is
 * offered only their photographs that show homes (`areaScriptPlaces`).
 *
 * A city with no filmed community (every one outside Georgia, today) gets
 * nothing here: its homes are the developments research named, on the map.
 * Wikimedia Commons was tried for those cities and is not used — a search for
 * a city's houses answers with photographs of 1910, and the files a film may
 * use (no share-alike) are few.
 */
import { type AreaResearch, parseAreaResearch } from '@/lib/cities/area-research';
import { poiIdOf } from './city-places';
import { type RunRow, type TourDb, mustWrite, saveStep } from './shared';

/** Filmed communities lent from one city. */
const PER_CITY = 3;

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
  const { data: area } = await sb
    .from('cities')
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
  const cities = budgetCities(parseAreaResearch(answered));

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
        sb.from('city_pois').upsert(
          {
            city_id: area.id,
            poi_id: poiId,
            intent_bucket: 'other',
            status: 'approved',
            distance_m: null,
          },
          { onConflict: 'city_id,poi_id', ignoreDuplicates: true },
        ),
      );
      homes.push({ poi_id: poiId, name: c.name, city });
      here += 1;
    }
  }
  await saveStep(sb, run, 'listings', { homes });
  return { ok: true, added: 0, linked: homes.length, neighbourhoods: cities.length };
}
