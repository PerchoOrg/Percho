/**
 * The parts of a city's profile a machine can stand behind (phase843). PURE.
 *
 * The eight profiles written by hand took weeks of research each. The
 * pipeline's `profile` step builds one in minutes, and the rule that makes it
 * believable is in this file: a figure comes from the Census Bureau's services
 * (`census.ts`). What a model found by searching — a ranking, a date in the
 * city's history, a plan — is taken as right since phase909 and dropped only
 * when obviously wrong (`isCurrent` for a ranking's year).
 */
import { haversineMiles } from '@/lib/geo/distance';
import type { CityCensus } from './census';

const usd = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`;
const pct = (n: number) => `${n.toFixed(1)}%`;

/**
 * The Census Bureau's own way of writing "or more": where a median falls in
 * its open top bracket the table holds one dollar over the bracket's floor.
 * Mercer Island's median home value came as 2,000,001 (phase1464.5).
 */
const TOP_CODES: ReadonlySet<number> = new Set([
  250_001, // B19013, a household's income
  2_000_001, // B25077, a home's value
  3_501, // B25064, a month's rent
]);

/** A median as it is printed: "$649,000", "$2,000,000+". */
export const medianUsd = (n: number): string => (TOP_CODES.has(n) ? `${usd(n - 1)}+` : usd(n));

/** "1.7× the state", "about the state's", "0.8× the state". */
export function takeaway(city: number, state: number): string {
  const ratio = city / state;
  if (Math.abs(ratio - 1) < 0.05) return "about the state's";
  return `${ratio.toFixed(1)}× the state`;
}

/** The profile's stats, state comparison and growth, from the census. */
export function censusBlocks(c: CityCensus) {
  // A place with no figures of its own has its ZIP's, and each says so (phase1690).
  const survey = c.zip ? `${c.acs} · ZIP ${c.zip}` : c.acs;
  const stats = [
    ...(c.pop2020
      ? [{ label: 'Population', value: c.pop2020.toLocaleString('en-US'), note: '2020 census' }]
      : []),
    {
      label: 'Homes owner-occupied',
      value: `${Math.round(c.city.ownerPct)}%`,
      note: c.zip ? `the rest rented · ZIP ${c.zip}` : 'the rest rented',
    },
    ...(c.city.medianRent
      ? [{ label: 'Median rent', value: medianUsd(c.city.medianRent), note: `a month · ${survey}` }]
      : []),
    {
      label: 'Average trip to work',
      value: `${Math.round(c.city.commuteMin)} min`,
      note: survey,
    },
  ];
  const row = (label: string, city: number, state: number, show: (n: number) => string) => ({
    label,
    city: { value: Math.round(city * 10) / 10, display: show(city) },
    state: { value: Math.round(state * 10) / 10, display: show(state) },
    takeaway: takeaway(city, state),
  });
  const source = {
    name: `U.S. Census Bureau, ${survey}`,
    year: c.acsYear,
    url: `https://censusreporter.org/profiles/${c.zip ? '86000' : '16000'}US${c.geoid}/`,
  };
  const compare = {
    against: c.stateName,
    rows: [
      row('Median household income', c.city.medianIncome, c.state.medianIncome, medianUsd),
      row("Adults with a bachelor's or higher", c.city.bachelorsPct, c.state.bachelorsPct, pct),
      row('Median home value', c.city.medianHomeValue, c.state.medianHomeValue, medianUsd),
    ],
    source,
  };
  const series = [
    ...(c.pop2010 ? [{ label: '2010', value: c.pop2010 }] : []),
    ...(c.pop2020 ? [{ label: '2020', value: c.pop2020 }] : []),
  ];
  const change =
    c.pop2010 && c.pop2020 ? Math.round(((c.pop2020 - c.pop2010) / c.pop2010) * 100) : null;
  const growth = {
    series: series.length ? series : [{ label: c.acsYear, value: c.city.population }],
    takeaway: change === null ? '' : `${change >= 0 ? '+' : ''}${change}% from 2010 to 2020`,
    source: {
      name: 'U.S. Census Bureau, decennial census',
      url: 'https://www.census.gov/programs-surveys/decennial-census.html',
    },
  };
  return { stats, compare, growth, sources: [source, growth.source] };
}

const COMPASS = [
  'north',
  'north-northeast',
  'northeast',
  'east-northeast',
  'east',
  'east-southeast',
  'southeast',
  'south-southeast',
  'south',
  'south-southwest',
  'southwest',
  'west-southwest',
  'west',
  'west-northwest',
  'northwest',
  'north-northwest',
];

/** "24 mi north of downtown Atlanta" — straight-line, from the anchor to the city. */
export function locationNote(
  city: { lat: number; lng: number },
  anchor: { lat: number; lng: number; name: string },
): string {
  const rad = Math.PI / 180;
  const dLng = (city.lng - anchor.lng) * rad;
  const miles = haversineMiles(city, anchor);
  const y = Math.sin(dLng) * Math.cos(city.lat * rad);
  const x =
    Math.cos(anchor.lat * rad) * Math.sin(city.lat * rad) -
    Math.sin(anchor.lat * rad) * Math.cos(city.lat * rad) * Math.cos(dLng);
  const bearing = (Math.atan2(y, x) / rad + 360) % 360;
  return `${Math.round(miles)} mi ${COMPASS[Math.round(bearing / 22.5) % 16]} of ${anchor.name}`;
}

/**
 * The drive anchors a city is not standing on. Atlanta's centre is its city
 * hall, a few blocks from Five Points: "0 mi to downtown Atlanta" says
 * nothing, so a city within 3 miles of an anchor is not measured to it.
 * PURE.
 */
export function anchorsAway<A extends { lat: number; lng: number }>(
  city: { lat: number; lng: number },
  anchors: readonly A[],
  least = 3,
): A[] {
  return anchors.filter((a) => haversineMiles(city, a) >= least);
}

/** A ranking is news for two years: this year's list or last year's. */
export function isCurrent(year: string | undefined, now: Date): boolean {
  const years = (year ?? '').match(/\d{4}/g)?.map(Number) ?? [];
  return years.length > 0 && Math.max(...years) >= now.getUTCFullYear() - 1;
}

/**
 * Drop the list items a schema refused, so one over-long history line does not
 * cost the whole profile. Issues elsewhere are returned as problems.
 */
export function withoutRefused<T extends Record<string, unknown>>(
  draft: T,
  issues: ReadonlyArray<{ path: ReadonlyArray<string | number>; message: string }>,
): { draft: T; dropped: string[]; problems: string[] } {
  const next: Record<string, unknown> = structuredClone(draft);
  const dropped: string[] = [];
  const problems: string[] = [];
  const cuts = new Map<string, Set<number>>();
  for (const issue of issues) {
    // The nearest list above the issue: `history[3].text`, `education.schools[2].rank`.
    const at = issue.path.findIndex((p) => typeof p === 'number');
    if (at <= 0) {
      problems.push(`${issue.path.join('.')}: ${issue.message}`);
      continue;
    }
    const key = issue.path.slice(0, at).join('.');
    cuts.set(key, (cuts.get(key) ?? new Set()).add(issue.path[at] as number));
    dropped.push(`${key}[${issue.path[at]}]: ${issue.message}`);
  }
  for (const [key, indexes] of cuts) {
    const parts = key.split('.');
    let holder = next;
    for (const p of parts.slice(0, -1)) holder = holder[p] as Record<string, unknown>;
    const last = parts[parts.length - 1] as string;
    holder[last] = (holder[last] as unknown[]).filter((_, i) => !indexes.has(i));
  }
  return { draft: next as T, dropped, problems };
}
