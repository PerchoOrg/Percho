/**
 * `story` step — a city film's direction, set by the strongest model before
 * anything is fetched (phase850). City films only; the first step after
 * `city:add`.
 *
 * Runs after `profile` (phase854): the city's checked figures are the only
 * numbers the direction may state, and each section a buyer compares must
 * put its own on screen (`requiredFigures`). The first directions fetched
 * their own numbers — a Zillow ZIP average, an unsourced graduation rate.
 *
 * See `lib/cities/story.ts` for why. The step asks once, checks the answer
 * against the film's fixed shape (`storyProblems`) and asks once more with
 * the problems if it breaks it, then reads every cited page and marks each
 * fact by whether its page says it — the model's citations are not trusted
 * (phase849: 7 of 37 stood). Saved on the run as `step_results.story`.
 */
import { askJson } from '@/lib/cities/ask';
import { pageText, supportedBy } from '@/lib/cities/auto-profile';
import { sectionOrder } from '@/lib/cities/chapters';
import { buildCityFilm } from '@/lib/cities/film';
import {
  type CityStory,
  REFERENCE_FILM,
  STORY_MODEL,
  buildCityStoryPrompt,
  parseCityStory,
  storyOrder,
  storyProblems,
} from '@/lib/cities/story';
import { parseCityProfile } from '@/lib/zod/city-profile';
import { figuresOf } from './city-facts';
import { readPage } from './city-profile';
import { type RunRow, type TourDb, saveStep } from './shared';

export async function runCityStory(
  sb: TourDb,
  run: RunRow,
  /**
   * The run whose direction to revise rather than start over (`--from <run>`):
   * the owner kept its story and asked for changes.
   */
  opts: { from?: string; notes?: string } = {},
) {
  if (run.scope.kind !== 'city') {
    return { error: 'not_supported', message: "A story is a city film's step." };
  }
  const { data: city } = await sb
    .from('cities')
    .select('id, name, state')
    .eq('id', run.entity_id)
    .maybeSingle();
  if (!city) return { error: 'not_found', message: 'No such city.' };
  let fundamentals = (
    run.step_results.profile as { fundamentals?: Record<string, unknown> } | undefined
  )?.fundamentals;
  // A revision on a fresh run takes the kept direction's checked figures
  // rather than researching them again (phase860).
  let profileFrom: Record<string, unknown> | undefined;
  if (!fundamentals && opts.from) {
    const { data: from } = await sb
      .from('city_tour_runs')
      .select('city_id, step_results')
      .eq('id', opts.from)
      .maybeSingle();
    const kept = (from?.step_results as { profile?: Record<string, unknown> } | undefined)?.profile;
    if (from?.city_id === city.id && kept?.fundamentals) {
      profileFrom = kept;
      fundamentals = kept.fundamentals as Record<string, unknown>;
    }
  }
  if (!fundamentals) {
    return {
      error: 'no_profile',
      message: 'Run the profile step first: the story states only checked figures.',
    };
  }
  // What the model needs of it: the figures, not the page's prose or its links.
  const { sources: _s, summary: _m, tagline: _t, ...facts } = fundamentals;

  // How the other cities' films run, so this one is not a copy of them.
  const { data: rows } = await sb
    .from('cities')
    .select('name, profile')
    .neq('id', city.id)
    .not('profile', 'is', null);
  const others = (rows ?? []).flatMap((c) => {
    const lines = parseCityProfile(c.profile)?.film.lines ?? [];
    const order = sectionOrder(lines);
    return order.length === 5 && lines[0]
      ? [{ city: c.name, order: order.join(' → '), opening: lines[0].say }]
      : [];
  });
  const usedOrders = others.map((o) => o.order);

  // The film the owner pointed to, line by line, timed as it was cut.
  const { data: ref } = await sb
    .from('cities')
    .select('name, profile')
    .eq('slug', REFERENCE_FILM)
    .maybeSingle();
  const refProfile = parseCityProfile(ref?.profile);
  const reference =
    ref && refProfile
      ? {
          city: ref.name,
          lines: (() => {
            // Timed by the cut's own rules; photo sizes do not change a line's length.
            const photos = refProfile.film.lines.flatMap((l) =>
              l.shots.map((s) => ({
                id: s.photo,
                poiId: '',
                poiName: '',
                bucket: '',
                width: null,
                height: null,
                seedanceReady: false,
              })),
            );
            const cut = buildCityFilm({ profile: refProfile, photos });
            return refProfile.film.lines.map((l, i) => {
              const seg = cut.segments[i];
              return {
                chapter: l.chapter ?? '',
                seconds: seg ? Math.round(seg.endS - seg.startS) : 10,
                say: l.say,
              };
            });
          })(),
        }
      : undefined;

  let keptStory: unknown;
  if (opts.from) {
    const { data: from } = await sb
      .from('city_tour_runs')
      .select('city_id, step_results')
      .eq('id', opts.from)
      .maybeSingle();
    const kept = (from?.step_results as { story?: Record<string, unknown> } | undefined)?.story;
    if (!from || from.city_id !== city.id || !kept?.beats) {
      return { error: 'no_base', message: `run ${opts.from} holds no direction for ${city.name}` };
    }
    const { model: _m, ran_at: _r, problems: _p, ...story } = kept;
    keptStory = story;
  }

  const model = process.env.GEMINI_STORY_MODEL ?? STORY_MODEL;
  const base = buildCityStoryPrompt({
    name: city.name,
    state: city.state,
    others,
    ...(reference ? { reference } : {}),
    ...(keptStory ? { base: keptStory } : {}),
    ...(opts.notes ? { notes: opts.notes } : {}),
    facts,
  });
  let story: CityStory | null = null;
  let problems: string[] = [];
  let last = '';
  for (let attempt = 0; attempt < 6 && (!story || problems.length > 0); attempt++) {
    const prompt =
      problems.length > 0
        ? `${base}\n\nYOUR LAST ANSWER BROKE THE SHAPE. Fix exactly these and return the whole answer again:\n- ${problems.join('\n- ')}\n\nYOUR LAST ANSWER\n${last}`
        : base;
    const asked = await askJson(prompt, {
      grounded: true,
      model,
      maxOutputTokens: 16_000,
      temperature: 0.7,
    });
    if (!asked.ok) {
      problems = [asked.error];
      continue;
    }
    const parsed = parseCityStory(asked.value);
    if ('error' in parsed) {
      problems = [parsed.error];
      continue;
    }
    story = parsed;
    last = JSON.stringify(asked.value);
    problems = storyProblems(parsed, usedOrders, facts);
  }
  if (!story) {
    const result = { error: 'story_failed', message: problems.join('; ') };
    await saveStep(sb, run, 'story', result);
    return result;
  }

  // Every cited fact against its page.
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
  const highlights = await Promise.all(
    story.highlights.map(async (h) => ({
      ...h,
      facts: await Promise.all(
        h.facts.map(async (f) => {
          if (!f.url || !f.quote) return { ...f, checked: 'no page' as const };
          const text = await page(f.url);
          if (text === null) return { ...f, checked: 'page unreadable' as const };
          return {
            ...f,
            checked: supportedBy(text, f.quote, figuresOf(f.text))
              ? ('on its page' as const)
              : ('not on its page' as const),
          };
        }),
      ),
    })),
  );

  if (profileFrom) await saveStep(sb, run, 'profile', profileFrom);
  const result = {
    model,
    ...(opts.notes ? { notes: opts.notes } : {}),
    ...(opts.from ? { revised_from: opts.from } : {}),
    ...story,
    highlights,
    order: storyOrder(story),
    seconds: story.beats.reduce((n, b) => n + b.seconds, 0),
    problems,
  };
  await saveStep(sb, run, 'story', result);
  return {
    ok: true,
    highlights: highlights.length,
    beats: story.beats.length,
    seconds: result.seconds,
    order: result.order,
    problems,
  };
}
