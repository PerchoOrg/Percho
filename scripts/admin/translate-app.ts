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
 * English must still be there. A film that fails is asked for twice more,
 * then left in English and named here.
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

/**
 * The answer's table: `number | Chinese | Korean | Spanish | Vietnamese`, a row
 * for each English line. A table and not JSON: nothing has to be counted, and
 * counting is what made Opus think for longer than it wrote.
 */
function table(text: string): Map<number, Record<Other, string>> {
  const rows = new Map<number, Record<Other, string>>();
  for (const line of text.split('\n')) {
    const cells = line.split('|').map((c) => c.trim());
    const [n, zh, ko, es, vi] = cells;
    if (cells.length < 5 || !/^\d+$/.test(n ?? '')) continue;
    rows.set(Number(n), { zh: zh ?? '', ko: ko ?? '', es: es ?? '', vi: vi ?? '' });
  }
  return rows;
}

function filmPrompt(subtitles: readonly FilmSubtitle[], wrong: string | null): string {
  return `You translate the subtitles of a short film about a neighborhood or a city near Atlanta. The voice stays English; the viewer hears it and reads your line, one line at a time, over the picture.

${RULES}

The English subtitles, numbered. A sentence runs over several of them.
${subtitles.map((s, i) => `${i} ${s.text}`).join('\n')}

Write a table, one row for each English subtitle, in this form and with nothing before or after it. Write it straight through, without drafting:
number | Chinese | Korean | Spanish | Vietnamese
- Read each sentence whole, think how it is said in the language, then lay it over its rows. A row says about what its English line says. Within a sentence, move words between rows where the language needs it.
- Leave a cell empty where the line above should stay on the screen: a Chinese or Korean sentence often needs fewer lines. The first row is never empty.
- Keep each line short, no longer on the screen than its English. Do not count characters: a line that is too long is found and asked for again.
- A line is a phrase that reads on its own. No full stop or comma at its end.
${wrong ? `\nYour last table was refused: ${wrong}. Write the whole table again, all four languages, with shorter lines where one was too wide.\n` : ''}`;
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

async function main() {
  // Read after the environment above: these build their clients from it.
  const { askClaude, claudeSpent } = await import('../../apps/web/lib/ai/claude.js');
  const { geminiGenerate } = await import('../../apps/web/lib/ai/gemini.js');
  const { fetchCityDetail } = await import('../../apps/web/lib/cities/detail.js');
  const { fetchCommunityAround } = await import('../../apps/web/lib/communities/around.js');
  const { filmLinesProblem, filmSource, sha } = await import(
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
        if (claudeSpent() - spentBefore >= CAP_USD) return;
        let left = missing(source);
        let wrong: string | null = null;
        for (let turn = 0; turn < 3 && left.length > 0; turn++) {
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
          const rows = table(answer.text);
          for (const lang of left) {
            const lines: [number, number, string][] = [];
            for (const i of subtitles.keys()) {
              const text = rows.get(i)?.[lang];
              const last = lines.at(-1);
              if (text) lines.push([i, i, text]);
              else if (last) last[1] = i;
            }
            const problem = filmLinesProblem(subtitles.length, lines);
            if (problem === null) good.push({ lang, kind: 'film', source, value: lines, model: MODEL });
            else problems.push(`${lang}: ${problem}`);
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
              generationConfig: { maxOutputTokens: 24_000 },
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
  const spent = claudeSpent() - spentBefore;
  console.log(`Claude: $${spent.toFixed(2)}`);
  if (spent >= CAP_USD) console.warn(`stopped at the run's cap of $${CAP_USD}; run again for the rest`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
