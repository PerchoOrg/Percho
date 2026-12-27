/**
 * The places a community's or a city's research names, for the page after its
 * film (phase1345).
 *
 * Owner 2026-12-26, of a page that listed the nearest: the film's places come
 * first, then the ones research named, then what Google's map search filled a
 * thin kind with — a community and a city alike. Until then a filled place
 * that was nearer stood ahead of one research had chosen.
 *
 * Read from the run's own answer: `community_pois.ai_score` and `status` do not
 * say which of the two a place came from.
 */
import { nameKey } from '@/lib/poi/stored-places';

/**
 * The lists of an answer, in the order they are taken: what a city is known
 * for, its places with facts, then `pois` — the film's list of a community, and
 * of a city researched before December — and what is around a community.
 */
const LISTS = ['known', 'highlights', 'pois', 'around'] as const;

/** The names in `step_results.agent_research.agents`, in research's order. PURE. */
export function researchNames(agents: unknown): string[] {
  const out = new Set<string>();
  const answers = Object.values((agents ?? {}) as Record<string, { parsed?: unknown } | null>);
  for (const list of LISTS) {
    for (const answer of answers) {
      const items = (answer?.parsed as Record<string, unknown> | null | undefined)?.[list];
      if (!Array.isArray(items)) continue;
      for (const item of items as Array<{ name?: unknown } | null>) {
        const key = typeof item?.name === 'string' ? nameKey(item.name) : '';
        if (key) out.add(key);
      }
    }
  }
  return [...out];
}

/** Shorter than this and a name's start says nothing. */
const START_MIN = 4;
const begins = (long: string, short: string) =>
  short.length >= START_MIN && long.startsWith(`${short} `);

/**
 * Where each place stands among the names, by its id; a place research did not
 * name is absent. Research says "Publix" and the map "Publix Super Market at
 * Bethany Village": one may begin with the other, whole words only. A name is
 * ONE place — the one called exactly that, else the first given that fits —
 * or a park, its football field and its car park would all be the one
 * research meant. `places` come best first: the film's, then the nearest. PURE.
 */
export function namedPlaces(
  names: readonly string[],
  places: ReadonlyArray<{ poiId: string; name: string }>,
): Map<string, number> {
  const keyed = places.map((p) => ({ id: p.poiId, key: nameKey(p.name) })).filter((p) => p.key);
  const out = new Map<string, number>();
  names.forEach((name, at) => {
    const hit =
      keyed.find((p) => p.key === name) ??
      keyed.find((p) => begins(p.key, name) || begins(name, p.key));
    if (hit && !out.has(hit.id)) out.set(hit.id, at);
  });
  return out;
}
