/**
 * What a city's own work has said of the places on its page: what each place's
 * sentence is written from (`place-lines.ts`). PURE.
 *
 * Until phase1538 the sentence step was handed only the lines of a `known` list
 * it had just looked up, and `film:review live` runs it without that look-up. So
 * Pike Place Market was asked for with nothing known of it, and told to say
 * nothing where nothing is known, the model said nothing.
 */
import { nameKey } from '@/lib/poi/stored-places';

/** The parts of a `city_tour_runs.step_results` that say something of a place. */
export interface CityRunSaid {
  /** `agent_research.agents`. */
  agents: unknown;
  /** `resolve.resolved`: the Google place each thing research said (`why`) was put at. */
  resolved: unknown;
  /** `script.film.lines`. */
  lines: unknown;
}

const LISTS = [
  ['known', 'highlight'],
  ['highlights', 'fact'],
  ['pois', 'why'],
] as const;

type Item = Record<string, unknown> | null;
const listOf = (v: unknown): Item[] => (Array.isArray(v) ? (v as Item[]) : []);
const words = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
/** One key begins with the other, whole words. */
const begins = (a: string, b: string) => `${a} `.startsWith(`${b} `) || `${b} `.startsWith(`${a} `);

/**
 * By place id, the newest run's first. A name counts for the one place called
 * exactly that; or, where one name begins with the other ("Chateau Ste.
 * Michelle" and "… Winery"), for the place `resolve` put it at. Either alone is
 * not enough: "Lake Hills" is a neighborhood, not Lake Hills Greenbelt, and
 * `resolve` put Edmonds' farmers market at a café beside it. Of two places with
 * one name (two Publixes), a name alone says nothing.
 *
 * A film's line counts by the sentence that names the place, but not for a
 * place that has the city's own name, which every line may say.
 */
export function saidOfPlaces(
  runs: readonly CityRunSaid[],
  places: ReadonlyArray<{ id: string; name: string; googleId: string | null }>,
  city: string,
): Map<string, string[]> {
  const byName = new Map<string, string | null>();
  for (const p of places) {
    const key = nameKey(p.name);
    if (key) byName.set(key, byName.has(key) ? null : p.id);
  }
  const byGoogle = new Map(places.flatMap((p) => (p.googleId ? [[p.googleId, p]] : [])));
  const out = new Map<string, string[]>();
  const say = (id: string | null | undefined, text: string) => {
    if (!id || !text) return;
    const have = out.get(id) ?? [];
    if (!have.includes(text)) out.set(id, [...have, text]);
  };
  const named = places.filter(
    (p) => byName.get(nameKey(p.name)) && nameKey(p.name) !== nameKey(city),
  );
  for (const run of runs) {
    const putAt = new Map(
      listOf(run.resolved).map((r) => [words(r?.why), byGoogle.get(words(r?.place_id))]),
    );
    for (const answer of Object.values((run.agents ?? {}) as Record<string, Item>)) {
      const parsed = answer?.parsed as Item | undefined;
      for (const [list, field] of LISTS) {
        for (const item of listOf(parsed?.[list])) {
          const key = nameKey(words(item?.name));
          const text = words(item?.[field]);
          const put = putAt.get(text);
          if (key)
            say(byName.get(key) ?? (put && begins(nameKey(put.name), key) ? put.id : null), text);
        }
      }
    }
    for (const line of listOf(run.lines)) {
      for (const sentence of words(line?.say).split(/(?<=[.!?])\s+/)) {
        const said = ` ${nameKey(sentence)} `;
        for (const p of named) if (said.includes(` ${nameKey(p.name)} `)) say(p.id, sentence);
      }
    }
  }
  return out;
}
