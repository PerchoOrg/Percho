/**
 * Which cities of a metro area the FBI has figures of, for the Crime section
 * of an area with no film (phase1690): a dot a city, as a filmed area's has
 * (phase1568). Kept in the row's `page_data.crime` by `pnpm area:crime`.
 *
 * The FBI's file names a force's city and, by a number of its own, its county;
 * the Census Bureau lists which county each town is in. The number's county is
 * the one most of its towns are in by name. PURE.
 */
import type { AreaCrime } from '@percho/shared/area';
import { z } from 'zod';

/** The FBI writes Nebraska its own way. */
const FBI_STATES: Record<string, string> = { NB: 'NE' };
/** What a town is called after its name, in one list and not in the other. */
const KIND =
  /\s+(city and borough|consolidated government|metropolitan government|unified government|urban county|metro government|charter township|township|twp|borough|boro|village|town|city|municipality|cdp)\b.*$/;
/** A rate of a smaller city moves by a tenth with one report (owner 2026-12-28). */
const PEOPLE_LEAST = 10_000;
/** Fewer cities than this are no picture of an area. */
export const AREA_CITIES_LEAST = 5;

const plainName = (s: string) =>
  s
    .toLowerCase()
    .replaceAll('.', '')
    .replace(/^saint /, 'st ')
    .replace(KIND, '')
    .trim();

/** The counties each town's name is found in: "MA|cambridge" → 25017. */
export type Towns = Map<string, Set<string>>;

/**
 * The Census Bureau's two lists of towns (places, and the townships and New
 * England's towns), and the one of Connecticut's by the regions that stand for
 * its counties now.
 */
export function townsIn(lists: { places: string; towns: string; connecticut: string }): Towns {
  const out: Towns = new Map();
  const add = (state: string, name: string, county: string) => {
    const key = `${state}|${plainName(name)}`;
    out.set(key, (out.get(key) ?? new Set()).add(county));
  };
  const read = (file: string, kindAt: number) => {
    for (const line of file.split('\n').slice(1)) {
      const c = line.split('|');
      // C and T: a city, a town or a township with a government of its own.
      if (c[0] && c[0] !== 'CT' && /^[CT]/.test(c[kindAt] ?? ''))
        add(c[0], c[6] ?? '', `${c[1]}${c[2]}`);
    }
  };
  read(lists.places, 8);
  read(lists.towns, 7);
  for (const line of lists.connecticut.split('\n')) {
    const c = line.split('|');
    if (c[0] === '09' && c[5] !== '00000') add('CT', c[8] ?? '', `09${c[3]}`);
  }
  return out;
}

export interface Force {
  state: string;
  city: string;
  /** The FBI's number for its county; blank where it gives none. */
  county: string;
}

/** A line of the FBI's master file as the city it serves; null for a county's force, a campus, a state's. */
export function forceIn(line: string): Force | null {
  if (!/^[1-7]/.test(line.slice(10, 12).trim())) return null;
  const at = line.slice(3, 5);
  return {
    state: FBI_STATES[at] ?? at,
    city: line.slice(120, 144).trim(),
    county: line.slice(53, 56).trim(),
  };
}

/** The county, or the counties, each force's city lies in. */
export function countiesOf(forces: readonly Force[], towns: Towns): (force: Force) => string[] {
  const votes = new Map<string, Map<string, number>>();
  const named = (f: Force) => [...(towns.get(`${f.state}|${plainName(f.city)}`) ?? [])];
  for (const f of forces) {
    const [only, ...others] = named(f);
    if (!/[1-9]/.test(f.county) || !only || others.length > 0) continue;
    const key = `${f.state}${f.county}`;
    const of = votes.get(key) ?? new Map<string, number>();
    votes.set(key, of.set(only, (of.get(only) ?? 0) + 1));
  }
  return (f) => {
    const voted = [...(votes.get(`${f.state}${f.county}`) ?? [])].sort((a, b) => b[1] - a[1])[0];
    return voted && /[1-9]/.test(f.county) ? [voted[0]] : named(f);
  };
}

export interface CityReports {
  state: string;
  counties: readonly string[];
  people: number;
  /** Null where the year is not whole: a month not reported, or too thin to be one. */
  violent: number | null;
}

/**
 * The area's dots: its cities in its own state with 10,000 people or more, so
 * the state's mark beside them is true of every one. Null where too few have a
 * figure.
 */
export function areaCrimeOf(
  area: { state: string; counties: readonly string[] },
  cities: readonly CityReports[],
  of: { year: number; against: string; stateRate: number; usRate: number },
): AreaCrime | null {
  const own = cities.filter(
    (c) =>
      c.state === area.state &&
      c.people >= PEOPLE_LEAST &&
      c.counties.some((county) => area.counties.includes(county)),
  );
  const rates = own
    .flatMap((c) => (c.violent === null ? [] : [Math.round((c.violent / c.people) * 100_000)]))
    .sort((a, b) => a - b);
  return rates.length < AREA_CITIES_LEAST ? null : { ...of, rates, cities: own.length };
}

const crimeSchema = z.object({
  year: z.number().int(),
  rates: z.array(z.number().nonnegative()).min(AREA_CITIES_LEAST),
  cities: z.number().int(),
  against: z.string().min(1),
  stateRate: z.number().positive(),
  usRate: z.number().positive(),
});

/** What is kept of an area with no film. */
export function readAreaCrime(pageData: unknown): AreaCrime | undefined {
  const kept = crimeSchema.safeParse((pageData as { crime?: unknown } | null)?.crime);
  return kept.success ? kept.data : undefined;
}
