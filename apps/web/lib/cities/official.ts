/**
 * What the public records say of every city in a state, read once for all of
 * them and kept in `scripts/admin/data/city-official.json` (phase1686): its
 * people year by year and its jobs, from the Census Bureau; how many of its
 * high schools' pupils finished in four years, from Georgia's own file. For
 * the page of a city with no film, which has no researcher to look them up.
 *
 * `scripts/admin/build-city-official.ts` writes the file and
 * `scripts/admin/city-basics.ts` and `city-work.ts` put a city's part of it on
 * its row. Everything here is pure.
 */
import type { CityProfile } from '@/lib/zod/city-profile';

/** A figure for each year from `from` on. */
export interface Yearly {
  from: number;
  counts: number[];
}

export interface Graduated {
  /** Of a hundred who began the ninth grade, how many finished in four years. */
  pct: number;
  /** How many began. */
  pupils: number;
}

export interface CityOfficial {
  asOf: string;
  /** By state, by the place's name in lower case. */
  people: Record<string, Record<string, Yearly>>;
  jobs: {
    year: number;
    places: Record<string, Record<string, number>>;
    /** By ZIP code area, for a place the Bureau counts no jobs of (phase1690). */
    zips: Record<string, number>;
  };
  graduation: {
    classOf: number;
    /** By the state's number for it, as `k12_schools.raw.st_schid` has it: "GA-656-0182". */
    schools: Record<string, Graduated>;
    /** "GA-656" → Fayette County's. */
    districts: Record<string, Graduated & { name: string }>;
    state: Record<string, Graduated>;
  };
  /** Rail stations, by the system's name. */
  rail: Array<{ system: string; name: string; lat: number; lng: number }>;
}

/** "Peachtree City city" → "peachtree city", "Macon-Bibb County (balance)" → "macon-bibb county". PURE. */
export const placeKey = (name: string): string =>
  name
    .replace(/,.*$/, '')
    .replace(/ \(balance\)$/i, '')
    .replace(/ (?:city|town|village|CDP|(?:unified|consolidated|metro) government)$/, '')
    .trim()
    .toLowerCase();

/** The counts of two decades differ by this where a city's limits moved between them. */
const MOVED = 0.1;

/**
 * A place's people year by year, from the counts before 2010 and those after.
 * The two were made on the limits of their own day, so where a city took in
 * its neighbours the first year after is not one of growth — Chamblee reads
 * 9,856 in 2009 and 27,000 in 2010 — and the line begins there. PURE.
 */
export function joinYears(before: Yearly | undefined, after: Yearly): Yearly {
  const last = before?.counts.at(-1);
  const first = after.counts[0];
  if (!before || !last || !first) return after;
  if (before.from + before.counts.length !== after.from) return after;
  if (Math.abs(first - last) / last > MOVED) return after;
  return { from: before.from, counts: [...before.counts, ...after.counts] };
}

const PEOPLE_SOURCE = {
  name: 'U.S. Census Bureau, Population Estimates Program',
  url: 'https://www.census.gov/programs-surveys/popest.html',
};

/** The line of a city's people and its newest count; null where the years are too few to draw. PURE. */
export function yearlyPeople(
  years: Yearly | undefined,
): { stat: CityProfile['stats'][number]; growth: CityProfile['growth'] } | null {
  const first = years?.counts[0];
  const last = years?.counts.at(-1);
  if (!years || !first || !last || years.counts.length < 3) return null;
  const change = Math.round(((last - first) / first) * 100);
  return {
    stat: {
      label: 'Population',
      value: last.toLocaleString('en-US'),
      note: `${years.from + years.counts.length - 1} estimate`,
    },
    growth: {
      series: years.counts.map((value, i) => ({ label: String(years.from + i), value })),
      takeaway: `${change >= 0 ? '+' : ''}${change}% since ${years.from}`,
      source: PEOPLE_SOURCE,
    },
  };
}

/** "Fayette" → "GA-656": the county's own school district. PURE. */
export const countyDistrict = (
  file: CityOfficial['graduation'],
  state: string,
  county: string | null,
): string | undefined =>
  county
    ? Object.entries(file.districts).find(
        ([id, d]) =>
          id.startsWith(`${state}-`) &&
          d.name.toLowerCase() === `${county.replace(/ County$/i, '').toLowerCase()} county`,
      )?.[0]
    : undefined;

export interface HighSchool {
  name: string;
  /** "GA-656-0182" */
  id: string;
}

/** The bars a page has room for beside the district's. */
const SCHOOLS_MOST = 3;
/** A class smaller than this is a program's. */
const CLASS_LEAST = 40;

/** "Starr's Mill High School" → "Starr's Mill HS"; without the program after a dash, or what the school is for. */
const short = (name: string) =>
  name
    .replace(/ [-–] .*$/, '')
    .replace(/ School (?:for|of) .*$/i, ' School')
    .replace(/ High(?: School)?$/i, ' HS')
    .slice(0, 32);
/** "Fayette County" → "Fayette district", "Atlanta Public Schools" as it is. */
const districtName = (name: string) =>
  (/ County$/i.test(name) ? name.replace(/ County$/i, ' district') : name).slice(0, 32);
const row = (label: string, pct: number, baseline?: true) => ({
  label,
  pct,
  display: pct === 100 ? '100%' : `${pct.toFixed(1)}%`,
  ...(baseline ? { baseline } : {}),
});

/**
 * How many finish high school in four years: the city's own high schools, the
 * largest classes first, against their district; or the district against the
 * state where the city has none. A district of one high school is that school,
 * and the school is set against the state (Bremen, phase1690). `district` is
 * the one most of the city's schools are in, or its county's. PURE.
 */
export function graduationOf(
  file: CityOfficial['graduation'],
  state: string,
  high: readonly HighSchool[],
  district: string | undefined,
): CityProfile['education'] | null {
  const own = high
    .flatMap((s) => {
      // Another district's school is not held against this one's figure.
      const g = s.id.startsWith(`${district}-`) ? file.schools[s.id] : undefined;
      return g && g.pupils >= CLASS_LEAST ? [{ ...s, ...g }] : [];
    })
    .sort((a, b) => b.pupils - a.pupils)
    .slice(0, SCHOOLS_MOST);
  const theirs = district ? file.districts[district] : undefined;
  const whole = file.state[state];
  const alone = own.length === 1 && own[0]?.pupils === theirs?.pupils;
  const stateRow = whole && row(state === 'GA' ? 'Georgia' : state, whole.pct, true);
  const rows =
    alone && stateRow
      ? [...own.map((s) => row(short(s.name), s.pct)), stateRow]
      : own.length > 0 && theirs
        ? [
            ...own.map((s) => row(short(s.name), s.pct)),
            row(districtName(theirs.name), theirs.pct, true),
          ]
        : theirs && stateRow
          ? [row(districtName(theirs.name), theirs.pct), stateRow]
          : [];
  if (rows.length === 0) return null;
  return {
    schools: [],
    measure: `Graduate in 4 years · class of ${file.classOf}`,
    rows,
    note: `Graduation rates: Georgia's Governor's Office of Student Achievement, class of ${file.classOf}.`,
  };
}
