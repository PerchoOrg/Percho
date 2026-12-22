/**
 * Put the films' subtitles and the pages' free text into the app's other four
 * languages (phase1123) — the rows of `translations`.
 *
 * Collects what is on show now, leaves out what the app can already say (its
 * dictionary, `packages/shared/src/lang-words/`) and what is translated, and
 * asks for the rest. A line is found by its English, so a run after a new film
 * asks for that film alone, and one with nothing new asks for nothing.
 *
 *   films   every community's and city's film with subtitles — Claude, one
 *           film in one language a call
 *   lines   a city's history, plans, rankings; a community's events and dues;
 *           the note under each place on the page after a film. Thousands of
 *           short lines: Gemini Flash, in batches.
 *
 * What comes back is checked before it is written: a film's lines must cover
 * its English ones in order and fit the card, and a Chinese or Korean line has
 * no Latin word the English lacks. A line that is too long is asked
 * for shorter; a film that still fails is asked for once more, then left in
 * English and named here.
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
import type { TypedClient } from '../../apps/web/lib/supabase/server.js';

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
const LANGUAGE: Record<Other, string> = {
  zh: 'Chinese (Simplified)',
  ko: 'Korean',
  es: 'Spanish (as spoken in the United States)',
  vi: 'Vietnamese',
};
const OTHERS: readonly Other[] = ['zh', 'ko', 'es', 'vi'];
const MODEL = process.env.TRANSLATE_MODEL ?? 'claude-opus-5-5';
const LINES_MODEL = process.env.TRANSLATE_LINES_MODEL ?? 'gemini-3.7-flash';
// Opus 5.5 always thinks; left to its default it spent sixteen thousand tokens
// on a film and wrote nothing (2026-12-22).
process.env.PERCHO_CLAUDE_EFFORT ??= 'low';
const AT_ONCE = 6;
const LINES_A_CALL = 30;
/** What one run may spend on Claude: a few new films are cents, so more than this is a fault. */
const CAP_USD = Number(process.env.TRANSLATE_CAP_USD ?? 5);

const flag = (name: string) => process.argv.includes(name);
const APPLY = flag('--apply');
const limitAt = process.argv.indexOf('--limit');
const LIMIT = limitAt > 0 ? Number(process.argv[limitAt + 1]) : Number.POSITIVE_INFINITY;
const BOTH = !flag('--films') && !flag('--lines');

const RULES = `The readers are people looking for a home near Atlanta who read Chinese (zh, Simplified), Korean (ko), Spanish (es, as spoken in the United States) or Vietnamese (vi). Write each language the way a person who grew up with it would say it, not word for word.

Keep exactly as written, in English letters: names of cities, counties, neighborhoods, streets, parks, shops, restaurants, companies, agencies and people. "Atlanta" is 亚特兰大 in Chinese and 애틀랜타 in Korean. A school keeps its name and its kind is said: "Lambert High" is "Lambert 高中", "Lambert 고등학교", "Lambert High", "Trường cấp ba Lambert". Keep "HOA", and money as "$725K".
Figures stay in digits. Miles stay miles (英里, 마일, millas, dặm).
Say only what the English says. Describe the place, never who lives in it or whom it suits: no "good for families", no "学区房".`;

const segmentsSchema = z.array(z.object({ text: z.string() }));

/**
 * The answer's table: `number | Chinese | Korean | Spanish | Vietnamese`, a row
 * for each English line. A table and not JSON: nothing in it has to be
 * counted or closed.
 */
function table(text: string): Map<number, Record<Other, string>> {
  const rows = new Map<number, Record<Other, string>>();
  for (const line of text.split('\n')) {
    // As asked, or as a Markdown table: "| 1. | … |".
    const cells = line
      .replace(/^\s*\|/, '')
      .split('|')
      .map((c) => c.trim());
    const [n, zh, ko, es, vi] = cells;
    if (cells.length < 5 || !/^\d+\.?$/.test(n ?? '')) continue;
    rows.set(Number.parseInt(n ?? '', 10), {
      zh: zh ?? '',
      ko: ko ?? '',
      es: es ?? '',
      vi: vi ?? '',
    });
  }
  return rows;
}

/** How a subtitle line is written in each language: its length, how one must not break, a school. */
const SUBTITLES: Record<Other, { line: string; school: string }> = {
  zh: {
    line: 'a phrase of 6 to 15 characters. A line never holds only the end of a phrase begun on another ("和跑道", "的长椅")',
    school:
      'A school is its name and its kind: "Lambert 高中". A fire pit is 火塘, a townhome 联排屋, a clubhouse 会所.',
  },
  ko: {
    line: 'a phrase of 8 to 17 syllables. A line never holds only the end of a phrase begun on another ("의 벤치")',
    school:
      'A school is its name and its kind: "Lambert 고등학교". Keep one polite ending throughout, and noun phrases where a caption would.',
  },
  es: {
    line: 'a phrase of 12 to 32 letters. A line does not end on "de", "y" or "la"',
    school: 'A school keeps its English name: "Lambert High".',
  },
  vi: {
    line: 'a phrase of 12 to 32 letters. A line does not end on "của" or "và"',
    school: 'A school is its kind and its name: "Trường cấp ba Lambert".',
  },
};

/**
 * One film in one language. The script is given whole: the English subtitles
 * are the narrator's sentences cut every few words, and put in another
 * language cut by cut they came back as cut — readable in Spanish, not in
 * Chinese (2026-12-22).
 */
function filmPrompt(
  lang: Other,
  script: string,
  subtitles: readonly FilmSubtitle[],
  wrong: string | null,
): string {
  return `You write the ${LANGUAGE[lang]} subtitles of a short film about a neighborhood or a city near Atlanta. The voice is English; the viewer hears it and reads your line, one line at a time.

What the narrator says:
${script}

The same words as the English subtitles, numbered, a few words at a time:
${subtitles.map((s, i) => `${i} ${s.text}`).join('\n')}

First understand each sentence. Then say it the way a narrator who grew up with the language would: short, plain, in its own word order. Do not follow the English word by word or line by line; a sentence may take fewer lines than the English.
Say everything that is said and nothing more: no feeling, no praise and no detail the narrator does not give. Describe the place, never whom it suits.
Break a sentence where a reader pauses. A line is ${SUBTITLES[lang].line}.
Keep names of cities, parks, streets, shops, libraries and neighborhoods in English. ${SUBTITLES[lang].school} Figures in digits; miles stay miles. No full stop or comma at a line's end.
${wrong ? `\nYour last answer was refused: ${wrong}.\n` : ''}
Write one row for each line, and nothing else:
number | the line
where number is the English subtitle the line comes up with. It stays until the next line. The first is 0; numbers go up.`;
}

/**
 * The answer's rows as lines of the film, each kept until the next one starts.
 * Two rows given the same start are set one English line apart, later where
 * there is room and earlier at the film's end.
 */
function filmLines(text: string, count: number): [number, number, string][] {
  const rows = text.split('\n').flatMap((row) => {
    const [, n, words] = /^\s*(\d+)\s*\|\s*(.+?)\s*$/.exec(row) ?? [];
    return n !== undefined && words ? [{ from: Number(n), words }] : [];
  });
  let next = 0;
  for (const row of rows) {
    row.from = Math.max(row.from, next);
    next = row.from + 1;
  }
  next = count;
  for (const row of [...rows].reverse()) {
    row.from = Math.min(row.from, next - 1);
    next = row.from;
  }
  if (rows[0]) rows[0].from = 0;
  return rows.map((row, i) => [row.from, (rows[i + 1]?.from ?? count) - 1, row.words]);
}

/** The few lines that are too long for the card, said shorter. */
function shorterPrompt(lang: Other, lines: readonly string[]): string {
  return `These ${LANGUAGE[lang]} subtitle lines are too long for a phone. Say each one shorter: at most ${lang === 'zh' ? '17 characters' : lang === 'ko' ? '18 syllables' : '32 letters'}. Keep names of places and shops in English; leave out a detail if you must.

${lines.map((l, i) => `${i + 1} | ${l}`).join('\n')}

Answer with one row for each line, and nothing else:
number | the shorter line`;
}

function linePrompt(lines: readonly string[]): string {
  return `You translate lines from the pages of an app about neighborhoods and cities near Atlanta: headings, notes, a city's history, what a place is.

${RULES}
Keep a line about as long as the English. Keep "·" and the line's own punctuation style; a heading stays a heading.

${lines.map((l, i) => `${i + 1}. ${l}`).join('\n')}

Write a table, one row for each line, in this form and with nothing before or after it:
number | Chinese | Korean | Spanish | Vietnamese`;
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

/** What the narrator of each film says, in whole sentences, by the film's Stream ids. */
async function scriptsByFilm(sb: TypedClient): Promise<Map<string, string>> {
  const scripts = new Map<string, string>();
  for (const table of ['tour_assemblies', 'city_tour_assemblies'] as const) {
    for (let from = 0; ; from += 500) {
      const { data, error } = await sb
        .from(table)
        .select('id, cf_stream_uid, body_stream_uid, segments:narration->segments')
        .eq('status', 'ready')
        .not('cf_stream_uid', 'is', null)
        .order('id')
        .range(from, from + 499);
      if (error) throw new Error(error.message);
      for (const row of data ?? []) {
        const said = segmentsSchema.safeParse(row.segments);
        if (!said.success) continue;
        const script = said.data.map((s) => s.text).join('\n');
        for (const uid of [row.cf_stream_uid, row.body_stream_uid])
          if (uid) scripts.set(uid, script);
      }
      if ((data ?? []).length < 500) break;
    }
  }
  return scripts;
}

async function main() {
  // Read after the environment above: these build their clients from it.
  const { askClaude, claudeSpent } = await import('../../apps/web/lib/ai/claude.js');
  const { geminiGenerate } = await import('../../apps/web/lib/ai/gemini.js');
  const { fetchCityDetail } = await import('../../apps/web/lib/cities/detail.js');
  const { fetchCommunityAround } = await import('../../apps/web/lib/communities/around.js');
  const { filmLinesProblem, filmSource, sha, strangeWord, tooWide } = await import(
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
    const scripts = await scriptsByFilm(sb);
    const jobs = new Map<
      string,
      { lang: Other; source: string; script: string; subtitles: FilmSubtitle[] }
    >();
    const films = await filmsWithWords();
    for (const [uid, subtitles] of films) {
      const source = filmSource(subtitles);
      for (const lang of missing(source)) {
        jobs.set(`${lang} ${source}`, {
          lang,
          source,
          subtitles,
          script: scripts.get(uid) ?? source,
        });
      }
    }
    const todo = [...jobs.values()].slice(0, LIMIT);
    console.log(`films: ${films.size} with subtitles, ${todo.length} translations to make`);
    if (APPLY) {
      let done = 0;
      await each(todo, async ({ lang, source, script, subtitles }) => {
        let wrong: string | null = null;
        for (let turn = 0; turn < 2; turn++) {
          if (claudeSpent() - spentBefore >= CAP_USD) return;
          const answer = await askClaude(filmPrompt(lang, script, subtitles, wrong), {
            model: MODEL,
            label: 'translate film',
            maxTokens: 12_000,
          });
          if (!answer.ok) {
            wrong = answer.error;
            break;
          }
          const lines = filmLines(answer.text, subtitles.length);
          const wide = tooWide(lines);
          if (wide.length > 0) {
            const shorter = await askClaude(
              shorterPrompt(
                lang,
                wide.map((l) => l[2]),
              ),
              {
                model: MODEL,
                label: 'translate film, shorter',
                maxTokens: 4_000,
              },
            );
            for (const row of (shorter.ok ? shorter.text : '').split('\n')) {
              const [n, text] = row.split('|').map((c) => c.trim());
              const line = wide[Number(n) - 1];
              if (line && text) line[2] = text;
            }
          }
          const slip =
            lang === 'zh' || lang === 'ko'
              ? strangeWord(`${source}\n${script}`, lines.map((l) => l[2]).join(' '))
              : null;
          wrong = slip
            ? `"${slip}" is not a word of the English`
            : filmLinesProblem(subtitles.length, lines);
          if (wrong === null) {
            await write([{ lang, kind: 'film', source, value: lines, model: MODEL }]);
            break;
          }
        }
        if (wrong !== null) {
          console.warn(
            `film "${subtitles[0]?.text}" left in English for ${LANG_NAMES[lang]}: ${wrong}`,
          );
        }
        done += 1;
        if (done % 40 === 0) {
          console.log(`  ${done}/${todo.length}, $${(claudeSpent() - spentBefore).toFixed(2)}`);
        }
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
      ['page lines', pages, LINES_MODEL],
      ['notes on places', notes, LINES_MODEL],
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
          if (claudeSpent() - spentBefore >= CAP_USD) return;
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
              generationConfig: { maxOutputTokens: 24_000, thinkingConfig: { thinkingBudget: 0 } },
            },
            { label: 'translate notes', timeoutMs: 180_000, retries: 3 },
          );
          if (a.ok) text = a.text;
          else console.warn(a.status, a.body);
        }
        const said = table(text ?? '');
        refused += batch.filter((_, i) => !said.has(i + 1)).length;
        await write(
          batch.flatMap((source, i) =>
            missing(source).flatMap((lang) => {
              const words = said.get(i + 1)?.[lang];
              const slip = lang === 'zh' || lang === 'ko' ? strangeWord(source, words ?? '') : null;
              return words && !slip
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
  const spent = claudeSpent() - spentBefore;
  console.log(`Claude: $${spent.toFixed(2)}`);
  if (spent >= CAP_USD)
    console.warn(`stopped at the run's cap of $${CAP_USD}; run again for the rest`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
