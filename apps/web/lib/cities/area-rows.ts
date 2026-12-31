/**
 * The cities in the row under each part of a metro area (phase1579; owner
 * 2026-12-30: 「metro area 住在哪一片 下面的city可以用图片一排 点击可以跳转去city
 * card」, then of the filmed cities no part names: 「可以放」).
 *
 * Research names the few cities of a part that a mover hears of; Greater
 * Atlanta's five parts name 28, and 37 more have a film. Each of those goes to
 * the part it lies in by two rules, on the cities already placed:
 *
 *   1. Its county, where every city named in that county is in one part:
 *      Sugar Hill is as near to Cumming as to Duluth, and Gwinnett's.
 *   2. Failing that, the nearest city that is named or placed by rule 1. A
 *      city placed by rule 2 places no other: one wrong would take its
 *      neighbours with it.
 *
 * What neither can tell is written in `LIES_WITH`.
 *
 * PURE.
 */
import { haversineMiles } from '@/lib/geo/distance';

export interface PlacedCity {
  slug: string;
  name: string;
  state: string;
  county: string | null;
  lat: number | null;
  lng: number | null;
}

/**
 * A city on the other side of a line from its nearest neighbour, and the one
 * it lies with. I-285 runs between Clarkston and Avondale Estates, three miles
 * apart, and the part Avondale Estates is in is "inside the Perimeter".
 */
const LIES_WITH: Readonly<Record<string, string>> = {
  'clarkston-ga': 'stone-mountain-ga',
};

/** The city of a name in an area: in its own state first, where two of its states have one. */
export function cityNamed<C extends { name: string; state: string }>(
  name: string,
  area: { state: string; states: readonly string[] },
  cities: readonly C[],
): C | undefined {
  const key = (s: string) => s.trim().toLowerCase();
  const states = [area.state, ...area.states.filter((s) => s !== area.state)];
  return states
    .map((state) => cities.find((c) => c.state === state && key(c.name) === key(name)))
    .find((c) => c !== undefined);
}

/** The nearest placed city's part; undefined with no point to measure from. */
function nearestPart(
  city: PlacedCity,
  placed: ReadonlyArray<{ city: PlacedCity; part: number }>,
): number | undefined {
  const { lat, lng } = city;
  if (lat === null || lng === null) return undefined;
  let best: { part: number; miles: number } | undefined;
  for (const { city: at, part } of placed) {
    if (at.lat === null || at.lng === null) continue;
    const miles = haversineMiles({ lat, lng }, { lat: at.lat, lng: at.lng });
    if (!best || miles < best.miles) best = { part, miles };
  }
  return best?.part;
}

/**
 * A row a part: the cities it names, in its order, then the others that lie
 * in it, in theirs.
 */
export function partRows<C extends PlacedCity>(
  /** By part, the cities it names that have a card. */
  named: readonly (readonly C[])[],
  /** The area's filmed cities, nearest its centre first. */
  filmed: readonly C[],
): C[][] {
  const placed = named.flatMap((cities, part) => cities.map((city) => ({ city, part })));
  const taken = new Set(placed.map((p) => p.city.slug));
  const others = filmed.filter((c) => !taken.has(c.slug));

  const county = (c: PlacedCity) => (c.county ? `${c.county}, ${c.state}` : null);
  const partsOf = new Map<string, Set<number>>();
  for (const { city, part } of placed) {
    const key = county(city);
    if (key) partsOf.set(key, (partsOf.get(key) ?? new Set()).add(part));
  }
  const byCounty = others.flatMap((city) => {
    const parts = [...(partsOf.get(county(city) ?? '') ?? [])];
    return parts.length === 1 && parts[0] !== undefined ? [{ city, part: parts[0] }] : [];
  });
  const known = [...placed, ...byCounty];
  const partOf = new Map<string, number>(byCounty.map((p) => [p.city.slug, p.part]));
  for (const city of others) {
    if (partOf.has(city.slug)) continue;
    const beside = known.find((p) => p.city.slug === LIES_WITH[city.slug]);
    const part = beside?.part ?? nearestPart(city, known);
    if (part !== undefined) partOf.set(city.slug, part);
  }
  return named.map((cities, part) => [
    ...cities,
    ...others.filter((c) => partOf.get(c.slug) === part),
  ]);
}
