/**
 * The parts of a city's profile a machine can stand behind (phase843). PURE.
 *
 * The eight profiles written by hand took weeks of research each. The
 * pipeline's `profile` step builds one in minutes, and the rule that makes it
 * believable is in this file: a figure comes from the Census Bureau's services
 * (`census.ts`), and anything a model found by searching — a ranking, a date
 * in the city's history, a plan — is kept only when the page it cites says it
 * (`supportedBy`).
 */
import type { CityCensus } from './census';

const usd = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`;
const pct = (n: number) => `${n.toFixed(1)}%`;

/** "1.7× the state", "about the state's", "0.8× the state". */
export function takeaway(city: number, state: number): string {
  const ratio = city / state;
  if (Math.abs(ratio - 1) < 0.05) return "about the state's";
  return `${ratio.toFixed(1)}× the state`;
}

/** The profile's stats, state comparison and growth, from the census. */
export function censusBlocks(c: CityCensus) {
  const stats = [
    ...(c.pop2020
      ? [{ label: 'Population', value: c.pop2020.toLocaleString('en-US'), note: '2020 census' }]
      : []),
    {
      label: 'Homes owner-occupied',
      value: `${Math.round(c.city.ownerPct)}%`,
      note: 'the rest rented',
    },
    { label: 'Median rent', value: usd(c.city.medianRent), note: `a month · ${c.acs}` },
    {
      label: 'Average trip to work',
      value: `${Math.round(c.city.commuteMin)} min`,
      note: c.acs,
    },
  ];
  const row = (label: string, city: number, state: number, show: (n: number) => string) => ({
    label,
    city: { value: Math.round(city * 10) / 10, display: show(city) },
    state: { value: Math.round(state * 10) / 10, display: show(state) },
    takeaway: takeaway(city, state),
  });
  const source = {
    name: `U.S. Census Bureau, ${c.acs}`,
    year: c.acsYear,
    url: `https://censusreporter.org/profiles/16000US${c.geoid}/`,
  };
  const compare = {
    against: c.stateName,
    rows: [
      row('Median household income', c.city.medianIncome, c.state.medianIncome, usd),
      row("Adults with a bachelor's or higher", c.city.bachelorsPct, c.state.bachelorsPct, pct),
      row('Median home value', c.city.medianHomeValue, c.state.medianHomeValue, usd),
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
  const dLat = (city.lat - anchor.lat) * rad;
  const dLng = (city.lng - anchor.lng) * rad;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(anchor.lat * rad) * Math.cos(city.lat * rad) * Math.sin(dLng / 2) ** 2;
  const miles = 3958.8 * 2 * Math.asin(Math.sqrt(a));
  const y = Math.sin(dLng) * Math.cos(city.lat * rad);
  const x =
    Math.cos(anchor.lat * rad) * Math.sin(city.lat * rad) -
    Math.sin(anchor.lat * rad) * Math.cos(city.lat * rad) * Math.cos(dLng);
  const bearing = (Math.atan2(y, x) / rad + 360) % 360;
  return `${Math.round(miles)} mi ${COMPASS[Math.round(bearing / 22.5) % 16]} of ${anchor.name}`;
}

const words = (text: string) =>
  text
    .toLowerCase()
    .replace(/&[a-z]+;|&#\d+;/g, ' ')
    .split(/[^a-z0-9]+/)
    .filter(Boolean);

/** A page's readable text: tags, scripts and styles out. */
export function pageText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ');
}

/**
 * Whether a page says what a researched fact claims: most of the quote's
 * words, and every figure in `must` (a rank, a year), are on it. A model that
 * searches can cite a real page for something the page does not say; Johns
 * Creek's "#1 in America" came from a list a year stale (phase355).
 */
export function supportedBy(text: string, quote: string, must: readonly string[] = []): boolean {
  const page = new Set(words(text));
  const said = words(quote).filter((w) => w.length >= 4 || /\d/.test(w));
  if (said.length < 3) return false;
  const found = said.filter((w) => page.has(w)).length;
  return found / said.length >= 0.75 && must.every((m) => words(m).every((w) => page.has(w)));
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
