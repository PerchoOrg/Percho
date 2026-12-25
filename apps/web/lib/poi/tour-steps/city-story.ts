/**
 * `story` step — a city film's direction, set by the strongest model before
 * anything is fetched (phase850). City films only.
 *
 * Set from the run's research since phase875: research finds and cites the
 * places, the direction chooses among them by id and does not search.
 *
 * Runs after `profile` (phase854): the city's checked figures are the only
 * numbers the direction may state, and each section a buyer compares must
 * put its own on screen (`requiredFigures`). The first directions fetched
 * their own numbers — a Zillow ZIP average, an unsourced graduation rate.
 *
 * See `lib/cities/story.ts` for why. The step asks once, checks the answer
 * against the film's fixed shape (`storyProblems`) and asks once more with
 * the problems if it breaks it. Saved on the run as `step_results.story`.
 */
import { askLong } from '@/lib/cities/ask';
import { sectionOrder } from '@/lib/cities/chapters';
import { buildCityFilm } from '@/lib/cities/film';
import { type CityHighlight, highlightsOf } from '@/lib/cities/highlights';
import { readCityPhotoPool } from '@/lib/cities/photo-pool';
import {
  type CityStory,
  REFERENCE_FILM,
  buildCityStoryPrompt,
  parseCityStory,
  researchPlaces,
  storyOrder,
  storyProblems,
  withResearch,
} from '@/lib/cities/story';
import { RESEARCH_CODEX_MODEL } from '@/lib/insights/codex';
import { parseCityProfile } from '@/lib/zod/city-profile';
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

  // The places it chooses from are research's (phase875): the run's own.
  const researched = (
    run.step_results.agent_research as
      | {
          agents?: {
            gemini_a?: { parsed?: { highlights?: CityHighlight[]; context?: unknown } | null };
          };
        }
      | undefined
  )?.agents?.gemini_a?.parsed;
  if (!researched?.highlights?.length) {
    return {
      error: 'no_research',
      message: 'Run the research step first: the direction is set from its places.',
    };
  }
  // Each place's usable photos, fetched and tagged before the direction
  // (phase892): it chooses among places the film can show. Johns Creek's
  // first direction opened on The Boardwalk, which had none, and no script
  // could be written from it.
  const placeIds = new Map(
    highlightsOf(run.step_results).map((h) => [h.name.toLowerCase(), h.place_id ?? null]),
  );
  const usable = new Map<string, number>();
  for (const p of await readCityPhotoPool(sb, city.id, city.name)) {
    if (p.usable) usable.set(p.placeId, (usable.get(p.placeId) ?? 0) + 1);
  }
  const places = researchPlaces(
    researched.highlights.map((h) => {
      const id = placeIds.get(h.name.toLowerCase());
      return { ...h, photos: id ? (usable.get(id) ?? 0) : 0 };
    }),
  );

  // How the other cities' films run, so this one is not a copy of them — not
  // another row of the same city's (phase891), such as a preview copy.
  const { data: rows } = await sb
    .from('cities')
    .select('name, profile')
    .neq('id', city.id)
    .neq('name', city.name)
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

  // The Codex plan's, as every job with words (phase1312); Carbon's until then.
  const model = RESEARCH_CODEX_MODEL;
  const base = buildCityStoryPrompt({
    name: city.name,
    state: city.state,
    others,
    ...(reference ? { reference } : {}),
    ...(keptStory ? { base: keptStory } : {}),
    ...(opts.notes ? { notes: opts.notes } : {}),
    facts,
    research: { places, context: researched.context },
  });
  let story: CityStory | null = null;
  // Every request the direction took, for the admin page's cost.
  const spent = { asked: 0, input: 0, output: 0, thinking: 0, seconds: 0 };
  let problems: string[] = [];
  let last = '';
  for (let attempt = 0; attempt < 6 && (!story || problems.length > 0); attempt++) {
    const prompt =
      problems.length > 0
        ? `${base}\n\nYOUR LAST ANSWER BROKE THE SHAPE. Fix exactly these and return the whole answer again:\n- ${problems.join('\n- ')}\n\nYOUR LAST ANSWER\n${last}`
        : base;
    // Gemini 4 thinks to its own budget and may answer at length: the long call.
    const asked = await askLong(prompt, { model, label: 'story', place: city.name });
    spent.input += asked.usage.input;
    spent.output += asked.usage.output;
    spent.thinking += asked.usage.thinking;
    spent.seconds += asked.seconds;
    spent.asked++;
    if (!asked.ok) {
      problems = [asked.error];
      continue;
    }
    const parsed = parseCityStory(asked.value);
    if ('error' in parsed) {
      problems = [parsed.error];
      continue;
    }
    story = withResearch(parsed, places);
    last = JSON.stringify(asked.value);
    problems = storyProblems(story, usedOrders, facts, places);
  }
  if (!story) {
    const result = { error: 'story_failed', message: problems.join('; '), model, usage: spent };
    await saveStep(sb, run, 'story', result);
    return result;
  }

  // Each highlight's fact is research's, as research cited it (phase875):
  // not read again — 「不要重复验证」.
  if (profileFrom) await saveStep(sb, run, 'profile', profileFrom);
  const result = {
    model,
    usage: spent,
    ...(opts.notes ? { notes: opts.notes } : {}),
    ...(opts.from ? { revised_from: opts.from } : {}),
    ...story,
    order: storyOrder(story),
    seconds: story.beats.reduce((n, b) => n + b.seconds, 0),
    problems,
  };
  await saveStep(sb, run, 'story', result);
  return {
    ok: true,
    highlights: story.highlights.length,
    beats: story.beats.length,
    seconds: result.seconds,
    order: result.order,
    problems,
  };
}
