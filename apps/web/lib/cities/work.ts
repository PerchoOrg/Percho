/**
 * Work in a city and in a metro area, for the Work section of their pages
 * (phase1551). Owner, 2026-12-30, of the pages drawn on
 * `/demos/explore-city-area-v2`: 「在都会区和城市里应该有一个关于工作的 section」,
 * and of where its figures come from: 「可以」.
 *
 * Three sources, each read by code for every place the same way:
 *   · what the people who live in a city do — the Census Bureau's American
 *     Community Survey, from Census Reporter's copy as `census.ts` reads it
 *     (the Bureau's own API answers nothing without a key);
 *   · an area's payroll jobs, their fields and its unemployment rate — the
 *     Bureau of Labor Statistics' public series;
 *   · a city's largest employers and its count of jobs, and an area's job
 *     centres — what the place's own Facts already say, copied out as figures
 *     by one Codex run with nothing searched. A figure the facts do not hold
 *     is refused in code (`workFiguresIn`), so the run cannot add one.
 *
 * What is found is kept in the row's `page_data.work` (`pnpm city:work`,
 * `pnpm area:work`) and read from there when a page is asked for: none of it
 * is fetched while a buyer waits.
 */
import type { AreaWork } from '@percho/shared/area';
import type { CityWork } from '@percho/shared/city';
import { z } from 'zod';
import { RESEARCH_CODEX_MODEL, runCodex } from '../insights/codex';
import { FIVE_YEAR, findCensusPlace, getJson } from './census';
import { STATE_FIPS } from './state-fips';

// ─── what is kept ───────────────────────────────────────────────────────────

const employersSchema = z.object({
  rows: z
    .array(z.object({ name: z.string().min(1), people: z.number().int().positive() }))
    .min(2)
    .max(6),
  year: z.number().int().optional(),
});

export const cityWorkSchema = z.object({
  residents: z
    .object({
      home: z.number().min(0).max(100),
      stateHome: z.number().min(0).max(100),
      against: z.string().min(1),
      fields: z
        .array(z.object({ name: z.string().min(1), pct: z.number().min(0).max(100) }))
        .min(1),
      source: z.string().min(1),
    })
    .optional(),
  jobs: z
    .object({
      count: z.number().int().positive(),
      year: z.number().int().optional(),
      source: z.string().min(1).optional(),
    })
    .optional(),
  employers: employersSchema.optional(),
});

export const areaWorkSchema = z.object({
  jobs: z.number().int().positive(),
  change: z.number().optional(),
  unemployment: z.number().min(0).max(100).optional(),
  month: z.string().min(1),
  fields: z.array(z.object({ name: z.string().min(1), jobs: z.number().int().positive() })).min(1),
  centres: z.array(z.string().min(1)).max(6).optional(),
  source: z.string().min(1),
});

/** Zod's `x?: T | undefined` as the wire's `x?: T`: a key is absent, never undefined. */
function tidy<T>(value: unknown): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/** A city's kept work figures; undefined where none is kept or nothing in it would be drawn. PURE. */
export function readCityWork(pageData: unknown): CityWork | undefined {
  const parsed = cityWorkSchema.safeParse((pageData as { work?: unknown } | null)?.work);
  if (!parsed.success) return undefined;
  const { residents, jobs, employers } = parsed.data;
  return residents || jobs || employers ? tidy<CityWork>(parsed.data) : undefined;
}

/** An area's kept work figures. PURE. */
export function readAreaWork(pageData: unknown): AreaWork | undefined {
  const parsed = areaWorkSchema.safeParse((pageData as { work?: unknown } | null)?.work);
  return parsed.success ? tidy<AreaWork>(parsed.data) : undefined;
}

// ─── what residents do (Census) ─────────────────────────────────────────────

type Estimates = Record<string, { estimate: Record<string, number | null> }>;

/**
 * The survey's thirteen fields of work (table C24050), in a card's words. The
 * Bureau's own run to a line each ("Professional, scientific, and management,
 * and administrative, and waste management services").
 */
const FIELDS: ReadonlyArray<readonly [column: string, name: string]> = [
  ['002', 'Farming & mining'],
  ['003', 'Construction'],
  ['004', 'Manufacturing'],
  ['005', 'Wholesale trade'],
  ['006', 'Retail'],
  ['007', 'Transport & utilities'],
  ['008', 'Information'],
  ['009', 'Finance & real estate'],
  ['010', 'Professional & business'],
  ['011', 'Education & health care'],
  ['012', 'Food, hotels & arts'],
  ['013', 'Other services'],
  ['014', 'Government'],
];

/** How many fields a page names; the rest is "everything else". */
const FIELDS_SHOWN = 3;

const WORK_TABLES = ['C24050', 'B08301'];

/** Share of workers who work from home, 0–100 to one decimal; null without the table. PURE. */
function homeShare(tables: Estimates): number | null {
  const all = tables.B08301?.estimate.B08301001;
  const home = tables.B08301?.estimate.B08301021;
  if (!all || home == null) return null;
  return Math.round((home / all) * 1000) / 10;
}

/**
 * What a city's residents do, from the survey's two tables for the city and
 * for its state. Null where the city has no workers counted. PURE.
 */
export function residentsWork(
  city: Estimates,
  state: Estimates,
  against: string,
  years: string,
): NonNullable<CityWork['residents']> | null {
  const total = city.C24050?.estimate.C24050001;
  const home = homeShare(city);
  const stateHome = homeShare(state);
  if (!total || home === null || stateHome === null) return null;
  const fields = FIELDS.map(([column, name]) => ({
    name,
    pct: Math.round(((city.C24050?.estimate[`C24050${column}`] ?? 0) / total) * 1000) / 10,
  }))
    .sort((a, b) => b.pct - a.pct)
    .slice(0, FIELDS_SHOWN);
  return {
    home,
    stateHome,
    against,
    fields,
    source: `U.S. Census Bureau, ACS ${years.replace('-', '–')}`,
  };
}

export async function fetchResidentsWork(
  name: string,
  stateAbbr: string,
): Promise<NonNullable<CityWork['residents']> | null> {
  const found = await findCensusPlace(name, stateAbbr);
  return found
    ? surveyedWork(`16000US${found.geoid}`, { fips: found.stateFips, name: found.stateName })
    : null;
}

/** The same of a ZIP code, for a place the Bureau has no figures of (phase1690). Its source says so. */
export async function fetchZipWork(
  zip: string,
  state: { fips: string; name: string },
): Promise<NonNullable<CityWork['residents']> | null> {
  const work = await surveyedWork(`86000US${zip}`, state, FIVE_YEAR);
  return work && { ...work, source: `${work.source} · ZIP ${zip}` };
}

async function surveyedWork(
  place: string,
  state: { fips: string; name: string },
  release = 'latest',
): Promise<NonNullable<CityWork['residents']> | null> {
  const st = `04000US${state.fips}`;
  type Answer = { release?: { id?: string; years?: string }; data?: Record<string, Estimates> };
  const ask = async (release: string) =>
    (await getJson(
      `https://api.censusreporter.org/1.0/data/show/${release}?table_ids=${WORK_TABLES.join(',')}&geo_ids=${place},${st}`,
    )) as Answer;
  let acs = await ask(release);
  // "latest" is the one-year survey for a city large enough to have one, and
  // then the state beside it is that year's too: Georgia read 14.9% at home
  // on Atlanta's page and 15.9% on Alpharetta's. Every city is read from the
  // five-year survey of the same year, where that one is out.
  const oneYear = /^(acs\d{4})_1yr$/.exec(acs.release?.id ?? '');
  if (oneYear) acs = await ask(`${oneYear[1]}_5yr`).catch(() => acs);
  return residentsWork(
    acs.data?.[place] ?? {},
    acs.data?.[st] ?? {},
    state.name,
    acs.release?.years ?? '',
  );
}

// ─── an area's jobs (Bureau of Labor Statistics) ────────────────────────────

/** The Bureau's supersectors of an area's payroll jobs, in a card's words. */
const SECTORS: ReadonlyArray<readonly [code: string, name: string]> = [
  ['20000000', 'Construction'],
  ['30000000', 'Manufacturing'],
  ['40000000', 'Trade, transport & utilities'],
  ['50000000', 'Information'],
  ['55000000', 'Finance'],
  ['60000000', 'Professional & business'],
  ['65000000', 'Education & health care'],
  ['70000000', 'Leisure & hospitality'],
  ['80000000', 'Other services'],
  ['90000000', 'Government'],
];

const TOTAL = '00000000';

/** How many fields the page draws. */
const SECTORS_SHOWN = 6;

/**
 * The series of one area: payroll jobs in all and by field (State and Metro
 * Area Employment, thousands, not seasonally adjusted) and the unemployment
 * rate (Local Area Unemployment Statistics). Null without the area's Census
 * code or for a state the table does not know. PURE.
 */
export function areaSeries(area: {
  state: string;
  cbsa_code: string | null;
}): { total: string; sectors: Array<{ id: string; name: string }>; unemployment: string } | null {
  const st = STATE_FIPS[area.state];
  if (!st || !area.cbsa_code || !/^\d{5}$/.test(area.cbsa_code)) return null;
  const jobs = (code: string) => `SMU${st}${area.cbsa_code}${code}01`;
  return {
    total: jobs(TOTAL),
    sectors: SECTORS.map(([code, name]) => ({ id: jobs(code), name })),
    unemployment: `LAUMT${st}${area.cbsa_code}00000003`,
  };
}

interface BlsPoint {
  year: string;
  period: string;
  periodName: string;
  value: string;
}

type BlsAnswer = { Results?: { series?: Array<{ seriesID: string; data?: BlsPoint[] }> } };

/**
 * An area's work from the Bureau's answer: the newest month of each series,
 * the total beside the same month a year before. Null without the total. PURE.
 */
export function areaJobs(
  answer: unknown,
  series: NonNullable<ReturnType<typeof areaSeries>>,
): Omit<AreaWork, 'centres'> | null {
  const all = new Map(
    ((answer as BlsAnswer | null)?.Results?.series ?? []).map((s) => [s.seriesID, s.data ?? []]),
  );
  // Months only: "M13" is the year's average.
  const months = (id: string) =>
    (all.get(id) ?? []).filter((p) => /^M(0\d|1[0-2])$/.test(p.period));
  const [now] = months(series.total);
  const jobs = now ? Number(now.value) * 1000 : Number.NaN;
  if (!now || !(jobs > 0)) return null;
  const at = (id: string, year: string) =>
    months(id).find((p) => p.period === now.period && p.year === year);
  const before = Number(at(series.total, String(Number(now.year) - 1))?.value) * 1000;
  const rate = Number(months(series.unemployment)[0]?.value);
  const fields = series.sectors
    .flatMap(({ id, name }) => {
      const n = Number(at(id, now.year)?.value) * 1000;
      return n > 0 ? [{ name, jobs: Math.round(n) }] : [];
    })
    .sort((a, b) => b.jobs - a.jobs)
    .slice(0, SECTORS_SHOWN);
  if (fields.length === 0) return null;
  return {
    jobs: Math.round(jobs),
    ...(before > 0 ? { change: Math.round((jobs / before - 1) * 1000) / 10 } : {}),
    ...(rate > 0 ? { unemployment: rate } : {}),
    month: `${now.periodName} ${now.year}`,
    fields,
    source: 'U.S. Bureau of Labor Statistics',
  };
}

/** The Bureau's keyless door: 25 series a call, 25 calls a day. An area is twelve series. */
export const AREAS_A_CALL = 2;

/** The day's calls are spent: nothing is wrong, and tomorrow it answers. */
export class JobsAnotherDay extends Error {}

/** The jobs of up to `AREAS_A_CALL` areas in one call, in their order; null where the Bureau counts none. */
export async function fetchAreaJobs(
  areas: readonly { state: string; cbsa_code: string | null }[],
): Promise<Array<Omit<AreaWork, 'centres'> | null>> {
  const asked = areas.map(areaSeries);
  const ids = asked.flatMap((s) =>
    s ? [s.total, ...s.sectors.map((x) => x.id), s.unemployment] : [],
  );
  if (ids.length === 0) return areas.map(() => null);
  const year = new Date().getUTCFullYear();
  const res = await fetch('https://api.bls.gov/publicAPI/v1/timeseries/data/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      seriesid: ids,
      startyear: String(year - 2),
      endyear: String(year),
    }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!res.ok) throw new Error(`api.bls.gov returned ${res.status}`);
  const answer = (await res.json()) as { status?: string; message?: string[] };
  if (answer.status !== 'REQUEST_SUCCEEDED') {
    const why = (answer.message ?? []).join(' ');
    if (/threshold/i.test(why)) throw new JobsAnotherDay(why);
    throw new Error(`api.bls.gov: ${why || answer.status}`);
  }
  return asked.map((series) => series && areaJobs(answer, series));
}

// ─── what the place's Facts already say (Codex) ─────────────────────────────

export interface WorkFact {
  line: string;
  why: string;
}

/**
 * The ask: the employers with their head counts, the count of jobs and (an
 * area's) the job centres, copied out of the place's facts. Nothing is
 * searched and nothing may be added — the facts were found and checked by the
 * step that made them. PURE.
 */
export function workFiguresPrompt(
  place: { name: string; state: string; level: 'city' | 'area' },
  facts: readonly WorkFact[],
): string {
  const what = place.level === 'city' ? `a city in ${place.state}` : 'a metro area';
  return `A home buyer's phone shows a page about ${place.name}, ${what}. Its Work section draws figures.
The figures are copied from the facts below, which were found and checked already.
Copy out what the facts say and nothing else. Do not search. Add nothing from memory.

WHAT TO COPY
- "jobs": how many jobs are located in ${place.name} as a whole, and the year the count is of. Only where a fact
  gives that one total. Not the jobs of one field, not the sum of a list of employers, not a count of residents.
- "employers": every employer a fact names together with how many people it employs IN ${place.name}, largest
  first, and the year those counts are of. Skip an employer whose only number is for a whole state, a whole
  company or another place. The name as a person would say it ("Delta Air Lines", not "Delta Air Lines, Inc.").
- "centres": ${
    place.level === 'area'
      ? `the places where ${place.name}'s jobs are concentrated, as the facts name them: a district, a city, an airport, a port. Short names, the largest first, at most six.`
      : 'always an empty list for a city.'
  }

RULES
- Every number is a number written in the facts. Never work one out.
- null for "jobs" and an empty list for the others where the facts say nothing.

Answer with JSON only:
{"jobs":{"count":0,"year":0},"employers":{"year":0,"rows":[{"name":"","people":0}]},"centres":[""]}

FACTS
${JSON.stringify(
  facts.map(({ line, why }) => ({ line, why })),
  null,
  1,
)}`;
}

const answerSchema = z.object({
  jobs: z.object({ count: z.number(), year: z.number().nullish() }).nullish(),
  employers: z
    .object({
      year: z.number().nullish(),
      rows: z.array(z.object({ name: z.string(), people: z.number() })),
    })
    .nullish(),
  centres: z.array(z.string()).nullish(),
});

export interface WorkFigures {
  jobs?: NonNullable<CityWork['jobs']>;
  employers?: NonNullable<CityWork['employers']>;
  centres?: string[];
}

const YEAR = (y: number | null | undefined) =>
  typeof y === 'number' && Number.isInteger(y) && y >= 2000 && y <= 2100 ? { year: y } : {};

/**
 * What an answer holds, kept only where the facts hold it too: a count whose
 * digits are not written in them is dropped, and a centre no fact names. So a
 * run can copy wrongly from one fact to another, never bring a figure in.
 * Fewer than two employers is no list. PURE.
 */
export function workFiguresIn(text: string, facts: readonly WorkFact[]): WorkFigures {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) return {};
  let raw: unknown;
  try {
    raw = JSON.parse(text.slice(start, end + 1));
  } catch {
    return {};
  }
  const parsed = answerSchema.safeParse(raw);
  if (!parsed.success) return {};
  const said = facts.map((f) => `${f.line} ${f.why}`).join(' ');
  const digits = said.replace(/(\d),(?=\d{3})/g, '$1');
  const written = (n: number) =>
    Number.isInteger(n) && n > 0 && new RegExp(`(^|\\D)${n}(\\D|$)`).test(digits);
  const named = (name: string) => said.toLowerCase().includes(name.trim().toLowerCase());
  const { jobs, employers, centres } = parsed.data;
  const rows = (employers?.rows ?? [])
    .map((r) => ({ name: r.name.trim(), people: r.people }))
    .filter((r) => r.name && written(r.people))
    .sort((a, b) => b.people - a.people)
    .slice(0, 6);
  const places = (centres ?? []).map((c) => c.trim()).filter((c) => c && named(c));
  return {
    ...(jobs && written(jobs.count) ? { jobs: { count: jobs.count, ...YEAR(jobs.year) } } : {}),
    ...(rows.length >= 2 ? { employers: { rows, ...YEAR(employers?.year) } } : {}),
    ...(places.length > 0 ? { centres: places.slice(0, 6) } : {}),
  };
}

/** Fewer people than this is none of a city's largest employers ("The President Theatre 1"). */
const EMPLOYER_LEAST = 10;
/** The largest employer of a city has one job in this many at the least. */
const LARGEST_OF = 50;

/**
 * The employers as a list of the LARGEST, against the Bureau's count of the
 * jobs there (phase1695): Ellenwood's led with 147 people of 14,298, three
 * firms some page had named. Nothing where the first is too small to be the
 * largest, or fewer than two are left. PURE.
 */
export function largestEmployers(
  employers: CityWork['employers'],
  jobs: number | undefined,
): CityWork['employers'] {
  const rows = (employers?.rows ?? []).filter((r) => r.people >= EMPLOYER_LEAST);
  const most = Math.max(0, ...rows.map((r) => r.people));
  if (rows.length < 2 || most * LARGEST_OF < (jobs ?? 0)) return undefined;
  return { ...employers, rows };
}

/**
 * The ask for a city whose Facts name no employer (phase1682): its largest,
 * looked up. Owner, 2027-01-01: 「最大雇主 …… 这些用 AI 来做就好了」. PURE.
 */
export function employersPrompt(city: {
  name: string;
  state: string;
  county?: string | null;
  /** The Census Bureau's count of the jobs there, when it has one. */
  jobs?: number;
}): string {
  const largest = Math.ceil((city.jobs ?? 0) / LARGEST_OF);
  return `A home buyer's phone shows a page about ${city.name}, a city in ${city.state}${city.county ? `, in ${city.county} County` : ''}. Its Work section lists the city's largest employers.

Search the web for them: the "Principal Employers" table of the city's or the county's annual financial report, the chamber of commerce, the economic development office, the employer's own page, the local newspaper.

RULES
- The five or six largest employers with a workplace IN ${city.name}, and how many people each employs at its workplaces there. Never its count for the county, the state or the whole company.
- Every count is a number written on a page you opened; give that page's address. Leave an employer out when no page gives its count there. Never estimate.
- Counts from 2018 or later. "year" is the year most of them are of.
- An older report may name a workplace that has closed or moved away since: look, and leave it out.
- The name as a person would say it ("Walmart", not "Wal-Mart Stores East, LP"). A school system or the city itself is an employer like any other.
- An empty list when fewer than two can be found.${
    largest >= EMPLOYER_LEAST
      ? `
- ${city.jobs?.toLocaleString('en-US')} people work in ${city.name}, by the Census Bureau's count. In a place of that size the largest employer has ${largest} people or more there. When the largest you have found has fewer, it is not the largest: look for the hospital, the school system, the county's or the city's own offices, a college, an airport, the biggest plant or warehouse. An empty list when the largest still has fewer.`
      : ''
  }

Answer with JSON only:
{"year":0,"rows":[{"name":"","people":0,"url":"https://…"}]}`;
}

const lookedUpSchema = z.object({
  year: z.number().nullish(),
  rows: z.array(z.object({ name: z.string(), people: z.number(), url: z.string() })),
});

/** The employers of an answer that name a page and a whole number of people; fewer than two is no list. PURE. */
export function employersIn(value: unknown): NonNullable<CityWork['employers']> | undefined {
  const parsed = lookedUpSchema.safeParse(value);
  if (!parsed.success) return undefined;
  const rows = parsed.data.rows
    .filter((r) => r.name.trim() && Number.isInteger(r.people) && r.people > 0)
    .filter((r) => /^https?:\/\//.test(r.url))
    .map((r) => ({ name: r.name.trim(), people: r.people }))
    .sort((a, b) => b.people - a.people)
    .slice(0, 6);
  return rows.length >= 2 ? { rows, ...YEAR(parsed.data.year) } : undefined;
}

/** One Codex run, nothing searched: the plan the pipeline's words run on (CLAUDE.md §11.5). */
export async function askWorkFigures(
  place: { name: string; state: string; level: 'city' | 'area' },
  facts: readonly WorkFact[],
  ask: (prompt: string) => Promise<string> = async (prompt) =>
    (
      await runCodex(prompt, {
        model: RESEARCH_CODEX_MODEL,
        reasoning: 'low',
        search: false,
        label: `work figures ${place.name}`,
        place: place.name,
        listed: false,
      })
    ).text,
): Promise<WorkFigures> {
  if (facts.length === 0) return {};
  return workFiguresIn(await ask(workFiguresPrompt(place, facts)), facts);
}
