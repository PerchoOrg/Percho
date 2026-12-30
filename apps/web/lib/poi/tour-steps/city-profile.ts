/**
 * `profile` step — a city's fundamentals, built by the pipeline (phase843).
 * City films only.
 *
 * The eight cities filmed so far were researched and written by hand
 * (`scripts/admin/city-profiles/*.json`). Owner 2026-12-09: the rules now have
 * to make city films with nobody in the loop. What this step may say is
 * narrow on purpose:
 *
 *   figures    the Census Bureau's services, read by code (`lib/cities/census`)
 *   drives     Google's Routes service, off-peak and at rush (phase865,
 *              `lib/cities/drive-times`); OSRM's free-flow minutes only when
 *              Google does not answer — never a guessed rush hour
 *   research   rankings, history, plans, ranked schools, graduation rates: the
 *              model searches and cites. Taken as right since phase909 —
 *              dropped only when obviously wrong: a ranking with no number
 *              or not from this year's list or last year's (`isCurrent`),
 *              a history moment with no year.
 *   words      tagline, summary and the schools note, written from the kept
 *              facts alone by a call that cannot search.
 *
 * The result is the profile WITHOUT its film, saved on the run
 * (`step_results.profile`). The `script` step writes the film's lines from it
 * and stores the whole profile on the city. A city whose profile was written
 * by hand is never replaced.
 */
import { askJson } from '@/lib/cities/ask';
import {
  anchorsAway,
  censusBlocks,
  isCurrent,
  locationNote,
  withoutRefused,
} from '@/lib/cities/auto-profile';
import { fetchCityCensus } from '@/lib/cities/census';
import { driveTimes, driveValue } from '@/lib/cities/drive-times';
import { cityLinks } from '@/lib/cities/links';
import { cityPageGaps } from '@/lib/cities/page-check';
import { type ScoredSchool, bestByLevel, cityScoredSchools } from '@/lib/cities/school-standing';
import { ensurePlaceLinks } from '@/lib/communities/find-links';
import { driveTable } from '@/lib/communities/osrm';
import { cityProfileSchema } from '@/lib/zod/city-profile';
import { type RunRow, type TourDb, saveStep } from './shared';

export const cityFundamentalsSchema = cityProfileSchema.omit({ film: true });

/**
 * Where a metro's drives are measured to, and the clock its rush hour keeps.
 * Georgia's cities are Atlanta's; Washington's are Seattle's (phase1454), until
 * one east of the mountains is made. The first is the metro's downtown: a
 * city's page says where it sits by it.
 */
export const ANCHORS: Record<
  string,
  { zone: string; places: Array<{ name: string; lat: number; lng: number }> }
> = {
  GA: {
    zone: 'America/New_York',
    places: [
      { name: 'Downtown Atlanta', lat: 33.749, lng: -84.388 },
      { name: 'Hartsfield-Jackson', lat: 33.6407, lng: -84.4277 },
      { name: 'Buckhead', lat: 33.847, lng: -84.362 },
      { name: 'Perimeter Center', lat: 33.9235, lng: -84.341 },
    ],
  },
  WA: {
    zone: 'America/Los_Angeles',
    places: [
      { name: 'Downtown Seattle', lat: 47.6062, lng: -122.3321 },
      { name: 'Sea-Tac Airport', lat: 47.4435, lng: -122.3016 },
      { name: 'Downtown Bellevue', lat: 47.6154, lng: -122.1966 },
      { name: 'Redmond', lat: 47.6423, lng: -122.1391 },
    ],
  },
};

interface Cited {
  url?: string;
  quote?: string;
}
interface Research {
  rankings?: Array<
    Cited & {
      rank?: string;
      scope?: string;
      title?: string;
      detail?: string;
      publisher?: string;
      year?: string;
    }
  >;
  history?: Array<Cited & { year?: string; short?: string; text?: string }>;
  planning?: Array<Cited & { title?: string; text?: string }>;
  schools?: Array<
    Cited & {
      level?: string;
      name?: string;
      rank?: string;
      scope?: string;
      detail?: string;
      publisher?: string;
      year?: string;
    }
  >;
  graduation?: Cited & {
    measure?: string;
    rows?: Array<{ label?: string; pct?: number; baseline?: boolean }>;
  };
  district?: string;
  signature?: { name?: string; what?: string } | null;
}

export function researchPrompt(
  city: string,
  state: string,
  year: number,
  keys: readonly string[],
): string {
  return `You are researching ${city}, ${state} for a homebuyer's guide. Search the web and read the pages you cite.

Return ONLY a JSON object, no prose:
{
  "rankings": [{ "rank": "#1", "scope": "in Georgia", "title": "Best Places to Live", "detail": "U.S. News & World Report, 2026 — one sentence, at most 160 characters", "publisher": "U.S. News & World Report", "year": "2026", "url": "…", "quote": "…" }],
  "history": [{ "year": "1854", "short": "at most 24 characters", "text": "one sentence, at most 140 characters", "url": "…", "quote": "…" }],
  "planning": [{ "title": "at most 60 characters", "text": "at most 200 characters", "url": "…", "quote": "…" }],
  "schools": [{ "level": "elementary|middle|high|college", "name": "…", "rank": "#9", "scope": "in Georgia", "detail": "district, and the list it is ranked on — at most 160 characters", "publisher": "…", "year": "…", "url": "…", "quote": "…" }],
  "graduation": { "measure": "Graduate in 4 years · class of 2026", "rows": [{ "label": "Roswell HS", "pct": 94.1 }, { "label": "Fulton district", "pct": 91.9, "baseline": true }], "url": "…", "quote": "…" },
  "district": "the public school district that serves the city",
  "signature": { "name": "one or two words, at most 14 characters", "what": "the one thing only this city has" }
}

RULES — an item that breaks one is thrown away:
- Every item carries "url", the page you read it on, and "quote": 10 to 25 consecutive words copied exactly from that page that state the fact. Prefer the city's own site, the school district, the state, and local news; never a page behind a login. niche.com and usnews.com refuse to be read back: for one of their rankings cite the news article or the city or district page that reports it.
- If you cannot find a page that says it, leave the item out. Fewer true items beat more.
- rankings: at most 6, each from a list a publisher people have heard of (U.S. News, Niche, Fortune, Money, Travel + Leisure …), never a site that scores towns by itself, published in ${year - 1} or ${year}. "rank" is the number on that list; the quote must contain it. One item a list, its newest year: not last year's beside this year's.
- history: 5 to 8 moments, from the earliest worth telling to this decade, each with its year.
- planning: 2 to 4 things being planned or built now, or opened in the last three years.
- schools: the best-ranked public schools at each level that serve the city (and a college inside it, if any), at most 12, each with the publisher's rank; the quote must contain the rank.
- graduation: the four-year graduation rate of the city's high schools or its district, with the district or state as the "baseline" row, from the district or the state education department.
- No crime or safety figures, and nothing about who lives there.

THIS TIME answer only these keys, and leave the others out of the object: ${keys.join(', ')}.`;
}

/** What the profile's own words are asked with: the tagline, the summary and the schools' note, from the facts alone. */
export function wordsPrompt(
  city: { name: string },
  census: { stateName: string },
  facts: unknown,
): string {
  return `Write three pieces of a homebuyer's guide to ${city.name}, ${census.stateName}, from the FACTS below and nothing else. No figure, name or claim that is not in them. Plain and specific, no adjectives of praise ("vibrant", "charming", "thriving"), nothing about who lives there.

Return ONLY JSON: { "tagline": "one line for the card, at most 140 characters — what sets this city apart, said with a fact", "summary": "the page's opening paragraph, at most 600 characters: where it came from, what it is now", "schoolsNote": "at most 360 characters: which district serves the city, and where the figures come from" }

FACTS
${JSON.stringify(facts)}`;
}

/** The figure a ranking must carry: its number. */
const digits = (s: string | undefined) => (s ?? '').match(/\d+/g)?.slice(0, 1) ?? [];

export async function runCityProfile(sb: TourDb, run: RunRow) {
  if (run.scope.kind !== 'city') {
    return { error: 'not_supported', message: "A profile is a city film's step." };
  }
  const { data: city } = (await sb
    .from('cities')
    .select('id, slug, name, state, county, lat, lng, website, boundary, profile')
    .eq('id', run.entity_id)
    .maybeSingle()) as {
    data: {
      id: string;
      slug: string;
      name: string;
      state: string;
      county: string | null;
      lat: number;
      lng: number;
      website: string | null;
      boundary: unknown;
      profile: unknown;
    } | null;
  };
  if (!city) return { error: 'not_found', message: 'No such city.' };
  const failed = async (error: string, message: string) => {
    // On the run, so the admin chip turns red; what an earlier run of the step
    // stood up stays for `script` to use.
    const previous = (run.step_results.profile ?? {}) as Record<string, unknown>;
    await saveStep(sb, run, 'profile', { ...previous, error: message });
    return { error, message };
  };

  // What keeps a city off show for its page — a link every city's page has, its
  // limits — is looked at before anything is made (phase1499), and the links
  // the tables have no row for are looked up. By the check `film:review live`
  // makes: Oakwood's film was whole when it said so.
  const { found, said } = await ensurePlaceLinks(
    sb,
    { level: 'city', placeId: city.id, runId: run.id },
    city,
    { again: true },
  );
  const { blocking } = cityPageGaps({
    links: cityLinks(city, found),
    hasLimits: !!city.boundary,
  });
  if (blocking.length > 0)
    return failed(
      'page_incomplete',
      `the page would not be whole: ${[...blocking, ...said].join('; ')}`,
    );

  // The profile is saved on the run only. It reaches the city's own row with
  // a cut of this run (phase1308, `lib/cities/film-draft.ts`); `script` is the
  // step that leaves a hand-researched one alone (phase875).

  // GA only today: the scores table holds Georgia's schools.
  const scored = await cityScoredSchools(sb, city).catch(() => []);
  const built = await buildCityFundamentals(city, scored);
  if ('error' in built) return failed(built.error, built.message);
  // Research's places are not checked again (phase875): research cites a
  // page and a quote for each — 「不要重复验证」.
  await saveStep(sb, run, 'profile', built);
  return {
    ok: true,
    ...built.kept,
    dropped: built.dropped.length,
    warnings: built.warnings,
  };
}

/**
 * The fundamentals of one city, from the services and the checked research.
 * Reads and writes no table: `runCityProfile` saves what this returns.
 */
export async function buildCityFundamentals(
  city: {
    name: string;
    state: string;
    county: string | null;
    lat: number;
    lng: number;
  },
  /** The city's schools by state test scores, for a level no ranking stood for. */
  scored: readonly ScoredSchool[] = [],
) {
  const warnings: string[] = [];
  let census: Awaited<ReturnType<typeof fetchCityCensus>>;
  try {
    census = await fetchCityCensus(city.name, city.state);
  } catch (err) {
    return { error: 'census_failed', message: (err as Error).message };
  }
  if (!census) {
    return {
      error: 'no_census',
      message: `The Census Bureau lists no incorporated place named ${city.name} in ${city.state}.`,
    };
  }
  const blocks = censusBlocks(census);

  // Drives, off-peak and at rush. The feed card prints their mean; a city
  // without them had a card one figure short (Roswell, phase865).
  const metro = ANCHORS[city.state];
  const anchors = anchorsAway(city, metro?.places ?? []);
  const gettingAround: Array<{
    label: string;
    value: string;
    minutes?: { min: number; max: number };
  }> = [];
  if (metro) {
    try {
      for (const a of anchors) {
        const d = await driveTimes(city, a, metro.zone);
        gettingAround.push({
          label: `${a.name} · ${d.miles} mi`,
          value: driveValue(d),
          minutes: { min: d.min, max: d.max },
        });
      }
    } catch (err) {
      gettingAround.length = 0;
      warnings.push(`drive times with traffic not read: ${(err as Error).message}`);
    }
  }
  if (anchors.length > 0 && gettingAround.length === 0) {
    try {
      const points = [city, ...anchors].map((p) => `${p.lng},${p.lat}`).join(';');
      const body = await driveTable(`${points}?sources=0&annotations=duration,distance`);
      anchors.forEach((a, i) => {
        const seconds = body.durations?.[0]?.[i + 1];
        const metres = body.distances?.[0]?.[i + 1];
        if (!seconds || !metres) return;
        gettingAround.push({
          label: `${a.name} · ${Math.round(metres / 1609.344)} mi`,
          value: `about ${Math.round(seconds / 60)} min without traffic`,
        });
      });
    } catch (err) {
      warnings.push(`drive times not read: ${(err as Error).message}`);
    }
  }
  gettingAround.push({
    label: 'Average trip to work',
    value: `${Math.round(census.city.commuteMin)} min · ${census.acs}`,
  });

  // Research, then the check of every item against the page it cites.
  const now = new Date();
  // Two questions, not one: the whole answer in one call ran past the model's
  // output limit and came back cut off (Roswell, 9,350 characters). Each is
  // asked again once if its answer cannot be read.
  const ask = async (keys: readonly string[]) => {
    const prompt = researchPrompt(city.name, census.stateName, now.getUTCFullYear(), keys);
    const opts = { label: `city facts: ${keys[0]}`, place: city.name, grounded: true };
    const first = await askJson(prompt, opts);
    return first.ok ? first : askJson(prompt, opts);
  };
  const [place, learning] = await Promise.all([
    ask(['rankings', 'history', 'planning', 'signature']),
    ask(['schools', 'graduation', 'district']),
  ]);
  if (!place.ok) return { error: 'research_failed', message: place.error };
  if (!learning.ok) warnings.push(`schools research not read: ${learning.error.slice(0, 120)}`);
  const found = {
    ...(place.value as Research),
    ...(learning.ok ? (learning.value as Research) : {}),
  } as Research;

  // The profile enhances the film, it does not gate it (phase909 — owner:
  // 「profile做成一个增强功能 假设数据是对的 除非找到明显的错误」). What the
  // search found is taken as right; only an obvious error drops an item — a
  // ranking with no number or from an old list (phase355: Johns Creek's
  // "#1 in America" was a list a year stale), a history moment with no year.
  // Its pages are no longer read: Johns Creek's November profile kept no
  // ranking at all because no cited page could be made to say it.
  const dropped: string[] = [];
  const kept = <T extends Cited>(
    items: T[] | undefined,
    what: (item: T) => string,
    wrong: (item: T) => string | null,
  ): T[] =>
    (items ?? []).filter((item) => {
      const why = wrong(item);
      if (why) dropped.push(`${what(item)}: ${why}`);
      return !why;
    });

  const rankings = kept(
    found.rankings,
    (r) => `ranking "${r.title}"`,
    (r) =>
      digits(r.rank).length === 0
        ? 'no rank'
        : !isCurrent(r.year, now)
          ? "not from this year's list or last year's"
          : null,
  );
  const history = kept(
    found.history,
    (h) => `history ${h.year}`,
    (h) => (/\d{4}/.test(h.year ?? '') ? null : 'no year'),
  );
  const planning = kept(
    found.planning,
    (p) => `plan "${p.title}"`,
    () => null,
  );
  const schools = kept(
    found.schools,
    (s) => `school ${s.name}`,
    (s) => (s.name ? null : 'no name'),
  );
  const graduation = found.graduation?.rows?.length ? found.graduation : null;

  const source = (name: string | undefined, year: string | undefined, url: string | undefined) => ({
    name: (name ?? 'Source').slice(0, 80),
    ...(year ? { year: year.slice(0, 12) } : {}),
    ...(url ? { url } : {}),
  });

  // The words, from the kept facts only.
  const facts = {
    city: city.name,
    state: census.stateName,
    county: city.county,
    census: { stats: blocks.stats, compare: blocks.compare.rows, growth: blocks.growth },
    rankings: rankings.map(({ url: _u, quote: _q, ...r }) => r),
    history: history.map(({ url: _u, quote: _q, ...h }) => h),
    planning: planning.map(({ url: _u, quote: _q, ...p }) => p),
    schools: schools.map(({ url: _u, quote: _q, ...s }) => s),
    graduation: graduation ? { measure: graduation.measure, rows: graduation.rows } : null,
    district: found.district ?? null,
  };
  const written = await askJson(wordsPrompt(city, census, facts), {
    label: 'city facts: words',
    place: city.name,
    reasoning: 'low',
  });
  if (!written.ok) return { error: 'writing_failed', message: written.error };
  const words = written.value as { tagline?: string; summary?: string; schoolsNote?: string };

  // "N mi … of downtown Atlanta" only: a city on downtown says its county.
  const anchor = anchors[0] === metro?.places[0] ? anchors[0] : undefined;
  const draft = {
    tagline: words.tagline ?? '',
    summary: words.summary ?? '',
    locationNote: anchor
      ? locationNote(city, { ...anchor, name: anchor.name.replace(/^Downtown/, 'downtown') })
      : `${city.county ? `${city.county} County, ` : ''}${census.stateName}`,
    rankings: rankings.map((r) => ({
      rank: r.rank ?? '',
      scope: r.scope ?? '',
      title: r.title ?? '',
      detail: r.detail ?? '',
      source: source(r.publisher, r.year, r.url),
    })),
    stats: blocks.stats,
    compare: blocks.compare,
    history: history.map((h) => ({
      year: h.year ?? '',
      ...(h.short ? { short: h.short } : {}),
      text: h.text ?? '',
    })),
    growth: blocks.growth,
    education: {
      schools: [
        ...schools.map((s) => ({
          level: s.level ?? '',
          name: s.name ?? '',
          ...(s.rank ? { rank: s.rank } : {}),
          ...(s.scope ? { scope: s.scope } : {}),
          detail: s.detail ?? '',
          source: source(s.publisher, s.year, s.url),
        })),
        // A level no publisher's ranking stood for is told by the state's own
        // test scores.
        ...bestByLevel(scored)
          .filter((b) => !schools.some((s) => s.level === b.level))
          .map((b) => ({
            level: b.level,
            name: b.name,
            detail: `Top ${b.share}% of ${census.stateName}'s ${b.level} schools by Georgia Milestones proficiency, ${b.year}.`,
            source: source(
              'Georgia Department of Education, Georgia Milestones',
              b.year,
              undefined,
            ),
          })),
      ],
      measure: (graduation?.measure ?? 'Graduate in 4 years').slice(0, 40),
      rows: (graduation?.rows ?? []).map((r) => ({
        label: r.label ?? '',
        pct: r.pct ?? 0,
        display: `${(r.pct ?? 0).toFixed(1)}%`,
        ...(r.baseline ? { baseline: true } : {}),
      })),
      note: words.schoolsNote ?? '',
    },
    gettingAround,
    planning: planning.map((p) => ({ title: p.title ?? '', text: p.text ?? '' })),
    sources: [
      ...blocks.sources,
      ...[...rankings, ...history, ...planning, ...schools, ...(graduation ? [graduation] : [])]
        .map((i) => i.url)
        .filter((url, at, all): url is string => Boolean(url) && all.indexOf(url) === at)
        .map((url) => source(new URL(url).hostname.replace(/^www\./, ''), undefined, url)),
    ],
  };

  // One refused item — a history line a character too long — is dropped, not
  // the profile. Anything else the schema refuses stops the step.
  let fundamentals: unknown = draft;
  let parsed = cityFundamentalsSchema.safeParse(fundamentals);
  if (!parsed.success) {
    const pruned = withoutRefused(draft, parsed.error.issues);
    dropped.push(...pruned.dropped);
    fundamentals = pruned.draft;
    parsed = cityFundamentalsSchema.safeParse(fundamentals);
    if (!parsed.success) {
      return {
        error: 'profile_invalid',
        message: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '),
      };
    }
  }
  if (parsed.data.history.length < 3) warnings.push('fewer than three history moments stood');
  if (parsed.data.rankings.length === 0) warnings.push('no current ranking stood');
  if (parsed.data.education.schools.length === 0) warnings.push('no ranked school stood');

  const result = {
    fundamentals: parsed.data,
    signature: found.signature?.name && found.signature.what ? found.signature : null,
    kept: {
      rankings: parsed.data.rankings.length,
      history: parsed.data.history.length,
      planning: parsed.data.planning.length,
      schools: parsed.data.education.schools.length,
    },
    dropped,
    warnings,
  };
  return result;
}
