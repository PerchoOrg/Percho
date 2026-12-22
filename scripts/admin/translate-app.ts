/**
 * Put the films' subtitles and the pages' free text into the app's other four
 * languages (phase1123) — the rows of `translations`.
 *
 * Collects what is on show now, leaves out what the app can already say (its
 * dictionary, `packages/shared/src/lang-words/`) and what is translated, and
 * asks for the rest. A line is found by its English, so a run after a new film
 * asks for that film alone, and one with nothing new asks for nothing.
 *
 *   films   every community's and city's film with subtitles — Claude, a film
 *           a call, the four languages together
 *   lines   a city's history, plans, rankings; a community's events and dues;
 *           the note under each place on the page after a film — in batches.
 *           The notes are thousands of short lines and go to Gemini Flash.
 *
 * What comes back is checked before it is written: a film's lines must cover
 * its English ones in order and fit the card, and every name that is kept in
 * English must still be there. A film that fails is asked for once more, then
 * left in English and named here.
 *
 * Never a listing: no home's page is read (FMLS licence §3.7).
 *
 * Usage (from apps/web; reads the reference worktree's .env.local):
 *   pnpm app:translate                       # what is missing; asks for nothing
 *   pnpm app:translate --apply               # translate and write
 *   pnpm app:translate --apply --films --limit 5
 *
 * Runs as service role from scripts/admin/ (CLAUDE.md §3), hourly on the Mac
 * mini (`com.percho.translate.plist`).
 */
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import type { CityDetailDTO } from '@percho/shared/city';
import { LANG_NAMES, type Lang } from '@percho/shared/lang';
import { txKnown } from '@percho/shared/lang-tx';
import type { FilmSubtitle } from '@percho/shared/subtitles';
import { z } from 'zod';

const file = join(homedir(), 'Workspace', 'Percho', '.env.local');
if (existsSync(file)) {
  for (const m of readFileSync(file, 'utf8').matchAll(/^([A-Z0-9_]+)=(.*)$/gm)) {
    const [, name, value] = m;
    if (name && value !== undefined && !process.env[name]) {
      process.env[name] = value.trim().replace(/^"|"$/g, '');
    }
  }
}

type Other = Exclude<Lang, 'en'>;
const OTHERS: readonly Other[] = ['zh', 'ko', 'es', 'vi'];
const MODEL = process.env.TRANSLATE_MODEL ?? 'claude-opus-5-5';
const NOTES_MODEL = process.env.TRANSLATE_NOTES_MODEL ?? 'gemini-3.7-flash';
const AT_ONCE = 6;
const LINES_A_CALL = 30;

const flag = (name: string) => process.argv.includes(name);
const APPLY = flag('--apply');
const limitAt = process.argv.indexOf('--limit');
const LIMIT = limitAt > 0 ? Number(process.argv[limitAt + 1]) : Number.POSITIVE_INFINITY;
const BOTH = !flag('--films') && !flag('--lines');

const RULES = `The readers are people looking for a home near Atlanta who read Chinese (zh, Simplified), Korean (ko), Spanish (es, as spoken in the United States) or Vietnamese (vi). Write each language the way a person who grew up with it would say it, not word for word.

Keep exactly as written, in English letters: names of cities, counties, neighborhoods, streets, parks, shops, restaurants, companies, agencies and people. "Atlanta" is 亚特兰大 in Chinese and 애틀랜타 in Korean. A school keeps its name and its kind is said: "Lambert High" is "Lambert 高中", "Lambert 고등학교", "Lambert High", "Trường cấp ba Lambert". Keep "HOA", and money as "$725K".
Figures stay in digits. Miles stay miles (英里, 마일, millas, dặm).
Say only what the English says. Describe the place, never who lives in it or whom it suits: no "good for families", no "学区房".`;

const filmAnswer = z.record(z.enum(['zh', 'ko', 'es', 'vi']), z.unknown());
const lineAnswer = z.array(
  z.object({ zh: z.string(), ko: z.string(), es: z.string(), vi: z.string() }),
);

/** The first JSON value in an answer, whatever is around it. */
function json(text: string): unknown {
  const from = text.search(/[[{]/);
  const to = Math.max(text.lastIndexOf('}'), text.lastIndexOf(']'));
  return from < 0 || to < from ? null : JSON.parse(text.slice(from, to + 1));
}

function filmPrompt(subtitles: readonly FilmSubtitle[], wrong: string | null): string {
  return `You translate the subtitles of a short film about a neighborhood or a city near Atlanta. The voice stays English; the viewer hears it and reads your line, one line at a time, over the picture.

${RULES}

The English subtitles, numbered. A sentence runs over several of them.
${subtitles.map((s, i) => `${i} ${s.text}`).join('\n')}

For each language, write the lines to show: [first, last, "text"], where first and last are the numbers of the English subtitles the line is shown during.
- Every number is covered once, in order: the first line starts at 0, each next line starts right after the one before, the last ends at ${subtitles.length - 1}.
- A line stands for one to three English subtitles, and says what they say. Within a sentence, move words between lines where the language needs it.
- A line fits a phone: at most 15 Chinese characters, 16 Korean syllables, 28 letters in Spanish or Vietnamese. Two Latin letters count as one Chinese character.
- A line is a phrase that reads on its own. Do not end one on a word that belongs to the next.
- No full stop or comma at the end of a line.
${wrong ? `\nYour last answer was refused: ${wrong}. Mind the numbering and the widths.\n` : ''}
Answer with JSON only: {"zh": [[0, 1, "…"], …], "ko": […], "es": […], "vi": […]}`;
}

function linePrompt(lines: readonly string[]): string {
  return `You translate lines from the pages of an app about neighborhoods and cities near Atlanta: headings, notes, a city's history, what a place is.

${RULES}
Keep a line about as long as the English. Keep "·" and the line's own punctuation style; a heading stays a heading.

${lines.map((l, i) => `${i + 1}. ${l}`).join('\n')}

Answer with JSON only: an array of ${lines.length} objects in the same order, each {"zh": "…", "ko": "…", "es": "…", "vi": "…"}.`;
}

/** `work` over `jobs`, `AT_ONCE` at a time. */
async function each<T>(jobs: readonly T[], work: (job: T) => Promise<void>): Promise<void> {
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(AT_ONCE, jobs.length) }, async () => {
      while (next < jobs.length) {
        const job = jobs[next++];
        if (job !== undefined) await work(job);
      }
    }),
  );
}

async function main() {
  // Read after the environment above: these build their clients from it.
  const { askClaude, claudeSpent } = await import('../../apps/web/lib/ai/claude.js');
  const { geminiGenerate } = await import('../../apps/web/lib/ai/gemini.js');
  const { fetchCityDetail } = await import('../../apps/web/lib/cities/detail.js');
  const { fetchCommunityAround } = await import('../../apps/web/lib/communities/around.js');
  const { filmLinesProblem, filmLinesSchema, filmSource, sha } = await import(
    '../../apps/web/lib/lang/film.js'
  );
  const { aroundLines, cityLines, communityLines } = await import(
    '../../apps/web/lib/lang/lines.js'
  );
  const { filmsWithWords } = await import('../../apps/web/lib/lang/served.js');
  const { readAllPages } = await import('../../apps/web/lib/supabase/paginate.js');
  const { createUncachedServiceClient } = await import('../../apps/web/lib/supabase/server.js');
  const { fetchVerticalVideos } = await import('../../apps/web/lib/feed/vertical-videos.js');
  const { parseCommunityProfile } = await import('../../apps/web/lib/zod/community-profile.js');
  const sb = createUncachedServiceClient();

  const have = new Set(
    (
      await readAllPages((from, to) =>
        sb
          .from('translations')
          .select('lang, source_sha')
          .order('lang')
          .order('source_sha')
          .range(from, to),
      )
    ).map((r) => `${r.lang} ${r.source_sha}`),
  );
  const missing = (source: string) => OTHERS.filter((l) => !have.has(`${l} ${sha(source)}`));
  const spentBefore = claudeSpent();
  const write = async (
    rows: { lang: Other; kind: 'film' | 'line'; source: string; value: unknown; model: string }[],
  ) => {
    if (rows.length === 0) return;
    const { error } = await sb.from('translations').upsert(
      rows.map((r) => ({ ...r, value: r.value as never, source_sha: sha(r.source) })),
      // A line a person has corrected is never written over.
      { onConflict: 'lang,source_sha', ignoreDuplicates: true },
    );
    if (error) throw new Error(`write failed: ${error.message}`);
  };

  if (BOTH || flag('--films')) {
    const films = new Map(
      [...(await filmsWithWords()).values()].map((s) => [filmSource(s), s] as const),
    );
    const todo = [...films.entries()]
      .filter(([source]) => missing(source).length > 0)
      .slice(0, LIMIT);
    console.log(`films: ${films.size} with subtitles, ${todo.length} to translate`);
    if (APPLY) {
      let done = 0;
      await each(todo, async ([source, subtitles]) => {
        let left = missing(source);
        let wrong: string | null = null;
        for (let turn = 0; turn < 2 && left.length > 0; turn++) {
          const answer = await askClaude(filmPrompt(subtitles, wrong), {
            model: MODEL,
            label: 'translate film',
            maxTokens: 16_000,
          });
          if (!answer.ok) {
            console.warn(`film "${subtitles[0]?.text}": ${answer.error}`);
            return;
          }
          const good: Parameters<typeof write>[0] = [];
          const problems: string[] = [];
          let parsed: z.infer<typeof filmAnswer> = {};
          try {
            parsed = filmAnswer.parse(json(answer.text));
          } catch {
            problems.push('not JSON');
          }
          for (const lang of left) {
            const lines = filmLinesSchema.safeParse(parsed[lang]);
            const problem = lines.success
              ? filmLinesProblem(subtitles.length, lines.data)
              : 'missing or misshapen';
            if (lines.success && problem === null) {
              good.push({ lang, kind: 'film', source, value: lines.data, model: MODEL });
            } else problems.push(`${lang}: ${problem}`);
          }
          await write(good);
          left = left.filter((l) => !good.some((g) => g.lang === l));
          wrong = problems.join('; ');
        }
        if (left.length > 0)
          console.warn(
            `film "${subtitles[0]?.text}" left in English for ${left.map((l) => LANG_NAMES[l])}: ${wrong}`,
          );
        done += 1;
        if (done % 20 === 0)
          console.log(
            `  ${done}/${todo.length} films, $${(claudeSpent() - spentBefore).toFixed(2)}`,
          );
      });
    }
  }

  if (BOTH || flag('--lines')) {
    const pages = new Set<string>();
    const notes = new Set<string>();
    const add = (into: Set<string>, lines: readonly string[]) => {
      for (const l of lines) if (!OTHERS.every((g) => txKnown(l, g))) into.add(l);
    };
    const { data: cities, error } = await sb.from('cities').select('slug').eq('status', 'active');
    if (error) throw new Error(error.message);
    await each(cities ?? [], async ({ slug }) => {
      const city: CityDetailDTO | null = await fetchCityDetail(slug);
      if (city?.videoUrl) add(pages, cityLines(city));
    });
    const filmed = [...(await fetchVerticalVideos(sb)).byCommunity.keys()];
    for (let i = 0; i < filmed.length; i += 100) {
      const { data, error: failed } = await sb
        .from('communities')
        .select('id, profile')
        .in('id', filmed.slice(i, i + 100));
      if (failed) throw new Error(failed.message);
      for (const row of data ?? []) {
        const profile = parseCommunityProfile(row.profile);
        if (profile) add(pages, communityLines(profile));
      }
    }
    await each(filmed, async (id) => {
      const around = await fetchCommunityAround(id, { withFilm: true }).catch(() => null);
      if (around) add(notes, aroundLines(around));
    });
    for (const l of pages) notes.delete(l);
    for (const [name, all, model] of [
      ['page lines', pages, MODEL],
      ['notes on places', notes, NOTES_MODEL],
    ] as const) {
      const todo = [...all].filter((l) => missing(l).length > 0).slice(0, LIMIT);
      const chars = todo.reduce((n, l) => n + l.length, 0);
      console.log(`${name}: ${all.size}, ${todo.length} to translate (${chars} characters)`);
      if (!APPLY) continue;
      const batches = Array.from({ length: Math.ceil(todo.length / LINES_A_CALL) }, (_, i) =>
        todo.slice(i * LINES_A_CALL, (i + 1) * LINES_A_CALL),
      );
      let refused = 0;
      await each(batches, async (batch) => {
        let text: string | null = null;
        if (model.startsWith('claude-')) {
          const a = await askClaude(linePrompt(batch), {
            model,
            label: 'translate lines',
            maxTokens: 24_000,
          });
          if (a.ok) text = a.text;
          else console.warn(a.error);
        } else {
          const a = await geminiGenerate(
            model,
            {
              contents: [{ role: 'user', parts: [{ text: linePrompt(batch) }] }],
              generationConfig: { maxOutputTokens: 24_000, responseMimeType: 'application/json' },
            },
            { label: 'translate notes', timeoutMs: 180_000, retries: 3 },
          );
          if (a.ok) text = a.text;
          else console.warn(a.status, a.body);
        }
        let said: z.infer<typeof lineAnswer> = [];
        try {
          said = lineAnswer.parse(json(text ?? ''));
        } catch {
          // counted below
        }
        if (said.length !== batch.length) {
          refused += batch.length;
          return;
        }
        await write(
          batch.flatMap((source, i) =>
            missing(source).flatMap((lang) => {
              const words = said[i]?.[lang]?.trim();
              return words
                ? [{ lang, kind: 'line' as const, source, value: { text: words }, model }]
                : [];
            }),
          ),
        );
      });
      if (refused > 0)
        console.warn(`${name}: ${refused} left in English, the answer did not match`);
    }
  }
  console.log(`Claude: $${(claudeSpent() - spentBefore).toFixed(2)}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
