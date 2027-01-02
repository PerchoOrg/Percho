/**
 * What the page of a city or a metro area with no film is made of, and in what
 * order (phase1690): the steps `pnpm card:pages` runs for every basic card that
 * owes one, and what it reads off the finished page. Owner, 2027-01-02: with no
 * film, the least a place has is a page that is whole.
 *
 * What was done stands on the place's row (`page_data.page`): the day each step
 * ended well, and what the page still has nothing for. A source that has
 * nothing of a small town is asked once and its blank is known; one that did
 * not answer is asked again by the next run.
 * PURE: the runs and the reads are `scripts/admin/basic-pages.ts`.
 */
import type { AreaDetailDTO } from '@percho/shared/area';
import type { CityDetailDTO } from '@percho/shared/city';
import { z } from 'zod';

export const PAGE_LEVELS = ['city', 'area'] as const;
export type PageLevel = (typeof PAGE_LEVELS)[number];

export interface PageStep {
  name: string;
  /** The script in `scripts/admin/` that makes it, and what it is told for these places. */
  script: string;
  args: (slugs: readonly string[]) => string[];
  /** How many places one run of it takes: one, unless it reads one file for them all. */
  takes: number;
  /** A model works on it, so it waits while the plan's week is nearly spent. */
  codex?: true;
  /** Days after which its figures have moved and it is run again. */
  days?: number;
}

/** What a step that has to come back another day ends with: nothing is wrong, its source is done for today. */
export const COME_BACK = 75;

/**
 * In the order they lean on each other: the basics read the schools' district,
 * the work is copied out of the Facts.
 */
export const PAGE_STEPS: Readonly<Record<PageLevel, readonly PageStep[]>> = {
  city: [
    {
      name: 'schools',
      script: 'build-city-schools.ts',
      args: ([slug]) => ['--city', slug ?? ''],
      takes: 1,
    },
    {
      name: 'hazards',
      script: 'import-community-safety.ts',
      args: ([slug]) => ['--cities', '--city', slug ?? ''],
      takes: 1,
    },
    { name: 'basics', script: 'city-basics.ts', args: (s) => [...s], takes: 1, codex: true },
    {
      name: 'facts',
      script: 'wider-facts-ask.ts',
      args: (s) => ['--city', ...s],
      takes: 1,
      codex: true,
    },
    { name: 'work', script: 'city-work.ts', args: (s) => [...s], takes: 1, codex: true },
  ],
  area: [
    { name: 'figures', script: 'area-figures.ts', args: (s) => [...s], takes: 120, days: 30 },
    { name: 'costs', script: 'area-costs.ts', args: (s) => [...s], takes: 120, days: 365 },
    { name: 'crime', script: 'area-crime.ts', args: (s) => [...s], takes: 120, days: 180 },
    { name: 'parts', script: 'area-parts.ts', args: (s) => [...s], takes: 1, codex: true },
    {
      name: 'facts',
      script: 'wider-facts-ask.ts',
      args: (s) => ['--area', ...s],
      takes: 1,
      codex: true,
    },
    // The Bureau of Labor Statistics answers 25 calls a day, two areas a call.
    { name: 'work', script: 'area-work.ts', args: (s) => [...s], takes: 2, codex: true },
  ],
};

const recordSchema = z.object({
  /** "basics" → "2027-01-02", the day it last ended well. */
  steps: z.record(z.string(), z.string()).default({}),
  /** What the page has nothing for, by the names below, and the day it was read. */
  blank: z.array(z.string()).optional(),
  read: z.string().optional(),
});
export type PageRecord = z.infer<typeof recordSchema>;

/** What is written of a place's page on its row; nothing done where nothing is. PURE. */
export function pageRecord(pageData: unknown): PageRecord {
  const kept = recordSchema.safeParse((pageData as { page?: unknown } | null)?.page);
  return kept.success ? kept.data : { steps: {} };
}

const DAY_MS = 86_400_000;

/** The steps a place owes: never ended well, or so long ago that its figures have moved. PURE. */
export function owedSteps(level: PageLevel, pageData: unknown, today: string): PageStep[] {
  const { steps } = pageRecord(pageData);
  return PAGE_STEPS[level].filter(({ name, days }) => {
    const done = steps[name];
    if (!done) return true;
    return days !== undefined && (Date.parse(today) - Date.parse(done)) / DAY_MS >= days;
  });
}

const some = (list: readonly unknown[] | undefined) => (list?.length ?? 0) > 0;

const CITY_HAS: Record<string, (d: CityDetailDTO) => boolean> = {
  cover: (d) => some(d.photos),
  'median price': (d) => d.price !== undefined,
  'price history': (d) => d.priceTrend !== undefined,
  'property tax': (d) => d.propertyTaxPct !== undefined,
  people: (d) => d.stats.some((s) => /^population$|^people in its zip/i.test(s.label)),
  'beside the state': (d) => some(d.compare?.rows),
  growth: (d) => d.growth !== undefined,
  schools: (d) => some(d.allSchools),
  graduation: (d) => some(d.education?.rows),
  'what residents do': (d) => d.work?.residents !== undefined,
  jobs: (d) => d.work?.jobs !== undefined,
  employers: (d) => some(d.work?.employers?.rows),
  'getting around': (d) => some(d.gettingAround),
  hazards: (d) => d.hazards !== undefined,
  crime: (d) => d.violentCrime !== undefined,
  'places near by': (d) => some(d.everyday),
  facts: (d) => some(d.facts?.good) || some(d.facts?.watch),
  "what's next": (d) => some(d.planning),
  communities: (d) => some(d.communities?.rows) || some(d.moreCommunities),
};

const figure = (d: AreaDetailDTO, label: RegExp) => d.figures.some((f) => label.test(f.label));
const AREA_HAS: Record<string, (d: AreaDetailDTO) => boolean> = {
  cover: (d) => some(d.photos),
  'median price': (d) => figure(d, /price/i),
  'price history': (d) => d.priceTrend !== undefined,
  commute: (d) => figure(d, /commute/i),
  'hot days': (d) => figure(d, /90/),
  'wet days': (d) => figure(d, /wet/i),
  'twelve months': (d) => d.detail?.months !== undefined,
  'price by county': (d) => d.detail?.priceByCounty !== undefined,
  'where to live': (d) => some(d.parts),
  jobs: (d) => d.work !== undefined,
  'job centres': (d) => some(d.work?.centres),
  crime: (d) => d.crime !== undefined,
  'property tax': (d) => d.costs?.propertyTax !== undefined,
  'income tax': (d) => d.costs?.incomeTax !== undefined,
  insurance: (d) => d.costs?.insurance !== undefined,
  facts: (d) => some(d.facts),
};

const without = <D>(has: Record<string, (d: D) => boolean>, detail: D) =>
  Object.entries(has).flatMap(([name, there]) => (there(detail) ? [] : [name]));

/** What a finished page has nothing for. PURE. */
export const cityBlanks = (detail: CityDetailDTO): string[] => without(CITY_HAS, detail);
export const areaBlanks = (detail: AreaDetailDTO): string[] => without(AREA_HAS, detail);
