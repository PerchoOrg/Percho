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
 *              model searches, and every item must name the page it is on and
 *              quote it. The page is fetched and the item is kept only when
 *              the page says it (`supportedBy`); a ranking only from this
 *              year's list or last year's (`isCurrent`).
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
  censusBlocks,
  isCurrent,
  locationNote,
  pageText,
  supportedBy,
  withoutRefused,
} from '@/lib/cities/auto-profile';
import { fetchCityCensus } from '@/lib/cities/census';
import { driveTimes, driveValue } from '@/lib/cities/drive-times';
import { researchedHighlights } from '@/lib/cities/highlights';
import { type ScoredSchool, bestByLevel, cityScoredSchools } from '@/lib/cities/school-standing';
import { cityProfileSchema } from '@/lib/zod/city-profile';
import { checkHighlights } from './city-facts';
import { type RunRow, type TourDb, saveStep } from './shared';

export const cityFundamentalsSchema = cityProfileSchema.omit({ film: true });

/**
 * Where a metro's drives are measured to, and the clock its rush hour keeps.
 * Georgia's cities are Atlanta's.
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

function researchPrompt(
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
- rankings: at most 6, each from a list a named publisher (U.S. News, Niche, Fortune, Money, Travel + Leisure …) published in ${year - 1} or ${year}. "rank" is the number on that list; the quote must contain it.
- history: 5 to 8 moments, from the earliest worth telling to this decade, each with its year.
- planning: 2 to 4 things being planned or built now, or opened in the last three years.
- schools: the best-ranked public schools at each level that serve the city (and a college inside it, if any), at most 12, each with the publisher's rank; the quote must contain the rank.
- graduation: the four-year graduation rate of the city's high schools or its district, with the district or state as the "baseline" row, from the district or the state education department.
- No crime or safety figures, and nothing about who lives there.

THIS TIME answer only these keys, and leave the others out of the object: ${keys.join(', ')}.`;
}

/**
 * A cited page, read the way a person's browser would: redirects followed (a
 * news link moves), and a browser's name, which a city's site expects.
 */
export async function readPage(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, {
      redirect: 'follow',
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml',
      },
      signal: AbortSignal.timeout(20_000),
    });
    return res.ok ? await res.text() : null;
  } catch {
    return null;
  }
}

/** Which figures the page must carry, besides the quote's words. */
const digits = (s: string | undefined) => (s ?? '').match(/\d+/g)?.slice(0, 1) ?? [];

export async function runCityProfile(sb: TourDb, run: RunRow) {
  if (run.scope.kind !== 'city') {
    return { error: 'not_supported', message: "A profile is a city film's step." };
  }
  const { data: city } = (await sb
    .from('cities')
    .select('id, slug, name, state, county, lat, lng, profile')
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
      profile: unknown;
    } | null;
  };
  if (!city) return { error: 'not_found', message: 'No such city.' };

  // A profile researched by hand is never replaced: only a city whose profile
  // this pipeline wrote (some run of it carries a `script` result) is redone.
  if (city.profile) {
    const { count } = await sb
      .from('city_tour_runs')
      .select('id', { count: 'exact', head: true })
      .eq('city_id', city.id)
      .not('step_results->script', 'is', null);
    if (!count) {
      return {
        error: 'hand_written_profile',
        message: `${city.name}'s profile was researched by hand (scripts/admin/city-profiles/${city.slug}.json) — the pipeline does not replace it.`,
      };
    }
  }

  // GA only today: the scores table holds Georgia's schools.
  const scored = await cityScoredSchools(sb, city).catch(() => []);
  const built = await buildCityFundamentals(city, scored);
  if ('error' in built) {
    // On the run, so the admin chip turns red; what an earlier run of the step
    // stood up stays for `script` to use.
    const previous = (run.step_results.profile ?? {}) as Record<string, unknown>;
    await saveStep(sb, run, 'profile', { ...previous, error: built.message });
    return built;
  }
  // The highlights' facts, each checked against a page that was read
  // (phase849, `city-facts.ts`). One that does not stand stays a place the
  // film may show — the script is told to say only what its photos show.
  const sitePages = (
    (run.step_results.ingest as { pages?: Array<{ page: string; place: string }> } | undefined)
      ?.pages ?? []
  ).filter((p) => p.place !== city.name);
  const highlights = await checkHighlights(researchedHighlights(run.step_results), {
    city: city.name,
    state: built.fundamentals.compare.against,
    sitePages,
  });
  await saveStep(sb, run, 'profile', { ...built, highlights });
  return {
    ok: true,
    ...built.kept,
    highlights: `${highlights.filter((h) => h.verified).length} of ${highlights.length} facts stood`,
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
  const anchors = metro?.places ?? [];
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
      const res = await fetch(
        `https://router.project-osrm.org/table/v1/driving/${points}?sources=0&annotations=duration,distance`,
        { signal: AbortSignal.timeout(30_000) },
      );
      const body = (await res.json()) as {
        durations?: Array<Array<number | null>>;
        distances?: Array<Array<number | null>>;
      };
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
    const first = await askJson(prompt, { grounded: true, maxOutputTokens: 16_000 });
    return first.ok ? first : askJson(prompt, { grounded: true, maxOutputTokens: 16_000 });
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

  const pages = new Map<string, Promise<string | null>>();
  const page = (url: string) => {
    if (!pages.has(url)) {
      pages.set(
        url,
        readPage(url).then((html) => (html ? pageText(html) : null)),
      );
    }
    return pages.get(url) as Promise<string | null>;
  };
  const dropped: string[] = [];
  const stands = async (what: string, item: Cited, must: readonly string[]) => {
    if (!item.url || !item.quote) {
      dropped.push(`${what}: no page or quote`);
      return false;
    }
    const text = await page(item.url);
    if (text === null) {
      dropped.push(`${what}: ${item.url} could not be read`);
      return false;
    }
    if (!supportedBy(text, item.quote, must)) {
      dropped.push(`${what}: ${item.url} does not say it`);
      return false;
    }
    return true;
  };
  const kept = async <T extends Cited>(
    items: T[] | undefined,
    what: (item: T) => string,
    must: (item: T) => readonly string[],
    also: (item: T) => boolean = () => true,
  ): Promise<T[]> => {
    const out: T[] = [];
    await Promise.all(
      (items ?? []).map(async (item) => {
        if (!also(item)) {
          dropped.push(`${what(item)}: not from this year's list or last year's`);
          return;
        }
        if (await stands(what(item), item, must(item))) out.push(item);
      }),
    );
    // In the order they were found, whatever order the pages answered in.
    return (items ?? []).filter((i) => out.includes(i));
  };

  const [rankings, history, planning, schools] = await Promise.all([
    kept(
      found.rankings,
      (r) => `ranking "${r.title}"`,
      (r) => digits(r.rank),
      (r) => isCurrent(r.year, now),
    ),
    kept(
      found.history,
      (h) => `history ${h.year}`,
      (h) => (h.year?.match(/\d{4}/) ?? []).slice(0, 1),
    ),
    kept(
      found.planning,
      (p) => `plan "${p.title}"`,
      () => [],
    ),
    kept(
      found.schools,
      (s) => `school ${s.name}`,
      (s) => digits(s.rank),
    ),
  ]);
  const graduation =
    found.graduation &&
    (await stands(
      'graduation rates',
      found.graduation,
      (found.graduation.rows ?? []).map((r) => String(Math.floor(r.pct ?? 0))),
    ))
      ? found.graduation
      : null;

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
  const written = await askJson(
    `Write three pieces of a homebuyer's guide to ${city.name}, ${census.stateName}, from the FACTS below and nothing else. No figure, name or claim that is not in them. Plain and specific, no adjectives of praise ("vibrant", "charming", "thriving"), nothing about who lives there.

Return ONLY JSON: { "tagline": "one line for the card, at most 140 characters — what sets this city apart, said with a fact", "summary": "the page's opening paragraph, at most 600 characters: where it came from, what it is now", "schoolsNote": "at most 360 characters: which district serves the city, and where the figures come from" }

FACTS
${JSON.stringify(facts)}`,
    { maxOutputTokens: 2000, temperature: 0.5 },
  );
  if (!written.ok) return { error: 'writing_failed', message: written.error };
  const words = written.value as { tagline?: string; summary?: string; schoolsNote?: string };

  const anchor = anchors[0];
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
