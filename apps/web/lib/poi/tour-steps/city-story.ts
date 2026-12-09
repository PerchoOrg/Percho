/**
 * `story` step — a city film's direction, set by the strongest model before
 * anything is fetched (phase850). City films only; the first step after
 * `city:add`.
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
import {
  type CityStory,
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

export async function runCityStory(sb: TourDb, run: RunRow) {
  if (run.scope.kind !== 'city') {
    return { error: 'not_supported', message: "A story is a city film's step." };
  }
  const { data: city } = await sb
    .from('cities')
    .select('id, name, state')
    .eq('id', run.entity_id)
    .maybeSingle();
  if (!city) return { error: 'not_found', message: 'No such city.' };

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

  const model = process.env.GEMINI_STORY_MODEL ?? STORY_MODEL;
  const base = buildCityStoryPrompt({ name: city.name, state: city.state, others });
  let story: CityStory | null = null;
  let problems: string[] = [];
  let last = '';
  for (let attempt = 0; attempt < 3 && (!story || problems.length > 0); attempt++) {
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
    problems = storyProblems(parsed, usedOrders);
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

  const result = {
    model,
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
