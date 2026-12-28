/**
 * What a board says, in Chinese, for a reviewer who reads /review in Chinese
 * (phase1395; owner 2026-12-28: 「review里选择中文 那么台词和facts能显示中文吗？」).
 * Nothing is asked for here: it is read from what was already written.
 *
 *   facts   the app's own translations, by their English (`translations`).
 *   lines   what the script was put into when the board was made
 *           (`narration.zh`, `scripts/admin/board-chinese.ts`); for a film
 *           cut with the same words, its subtitles, which are what a buyer
 *           reads.
 *
 * The English is what is kept and answered with; a line with no Chinese is
 * shown in English.
 */
import { filmSubtitles } from '@/lib/feed/film-subtitles';
import { filmLinesProblem, filmLinesSchema, filmSource, sha } from '@/lib/lang/film';
import { type TourKind, assembliesTableOf, tourScopeOf } from '@/lib/poi/tour-steps/scope';
import type { TourDb } from '@/lib/poi/tour-steps/shared';
import type { FilmSubtitle } from '@percho/shared/subtitles';
import { z } from 'zod';

/** Hashes asked for at once: 64 characters each, under PostgREST's 8 KB header. */
const HASHES_A_READ = 60;

const lineSchema = z.object({ text: z.string().min(1) });
const spokenSchema = z.array(z.object({ text: z.string() }));

/** As a page's line is looked up (`lib/lang/lines.ts`). */
const asKept = (line: string) => line.replace(/\s+/g, ' ').trim();

/** The Chinese of these English texts, by the English; the ones that have none are left out. */
async function kept(
  sb: TourDb,
  kind: 'film' | 'line',
  sources: readonly string[],
): Promise<Map<string, unknown>> {
  const bySha = new Map(sources.map((s) => [sha(s), s]));
  const all = [...bySha.keys()];
  const out = new Map<string, unknown>();
  for (let i = 0; i < all.length; i += HASHES_A_READ) {
    const { data, error } = await sb
      .from('translations')
      .select('source_sha, value')
      .eq('lang', 'zh')
      .eq('kind', kind)
      .in('source_sha', all.slice(i, i + HASHES_A_READ));
    if (error) throw new Error(`translations: ${error.message}`);
    for (const r of data) out.set(bySha.get(r.source_sha) ?? '', r.value);
  }
  return out;
}

/** Page lines in Chinese, by their English. */
export async function chineseLines(
  sb: TourDb,
  lines: readonly string[],
): Promise<Map<string, string>> {
  const found = await kept(sb, 'line', [...new Set(lines.map(asKept))]);
  return new Map(
    lines.flatMap((line) => {
      const said = lineSchema.safeParse(found.get(asKept(line)));
      return said.success ? [[line, said.data.text] as const] : [];
    }),
  );
}

const wordsOf = (text: string) =>
  text
    .toLowerCase()
    .replace(/[’']/g, '')
    .match(/[a-z0-9]+/g) ?? [];

/**
 * Where in the script each subtitle comes from: its line and the sentence of
 * it, found by the words the two share, in order. Not by their times: a line's
 * start is where it was planned, and a voice runs ahead of it or behind. A
 * figure is spoken in words and shown in digits, so not every word is shared.
 */
function placesInScript(
  subtitles: readonly string[],
  script: readonly string[],
): Array<{ line: number; sentence: number }> {
  let sentence = -1;
  const said = script.flatMap((text, line) =>
    text.split(/(?<=[.!?])\s+/).flatMap((part) => {
      sentence += 1;
      return wordsOf(part).map((word) => ({ word, at: { line, sentence } }));
    }),
  );
  const shown = subtitles.flatMap((text, row) => wordsOf(text).map((word) => ({ word, row })));
  // The longest run of words the two have in common, from the end back.
  const width = said.length + 1;
  const best = new Uint16Array((shown.length + 1) * width);
  for (let i = shown.length - 1; i >= 0; i--)
    for (let k = said.length - 1; k >= 0; k--)
      best[i * width + k] =
        shown[i]?.word === said[k]?.word
          ? (best[(i + 1) * width + k + 1] ?? 0) + 1
          : Math.max(best[(i + 1) * width + k] ?? 0, best[i * width + k + 1] ?? 0);
  const found = new Map<number, { line: number; sentence: number }>();
  for (let i = 0, k = 0; i < shown.length && k < said.length; ) {
    const row = shown[i]?.row ?? 0;
    const at = said[k]?.at;
    if (shown[i]?.word === said[k]?.word) {
      if (at && !found.has(row)) found.set(row, at);
      i += 1;
      k += 1;
    } else if ((best[(i + 1) * width + k] ?? 0) >= (best[i * width + k + 1] ?? 0)) i += 1;
    else k += 1;
  }
  let last = { line: 0, sentence: 0 };
  return subtitles.map((_, row) => {
    last = found.get(row) ?? last;
    return last;
  });
}

/**
 * A film's spoken lines in Chinese, by their English: its subtitle rows put
 * together again, each under the line it is a piece of, a full stop where a
 * sentence of the script ends. PURE.
 */
export function linesFromSubtitles(
  subtitles: readonly FilmSubtitle[],
  script: readonly string[],
  value: unknown,
): Map<string, string> {
  const rows = filmLinesSchema.safeParse(value);
  if (!rows.success || filmLinesProblem(subtitles.length, rows.data) !== null) return new Map();
  const places = placesInScript(
    subtitles.map((s) => s.text),
    script,
  );
  // A row can be numbered a subtitle or two off (Dove Lake's last three lines):
  // the names in it, which stay in English, say which line it is of. It is of
  // the line it is numbered in unless a name of it is only in the next.
  const words = script.map((text) => new Set(wordsOf(text)));
  const has = (line: number, names: readonly string[]) =>
    names.filter((n) => words[line]?.has(n)).length;
  let line = 0;
  const lineOf = (numbered: number, text: string) => {
    const names = (text.match(/[A-Za-z0-9’']+/g) ?? []).flatMap(wordsOf);
    const from = Math.max(line, numbered);
    line = has(from + 1, names) > has(from, names) ? from + 1 : from;
    return line;
  };
  const stopped = (text: string) => (/[。！？…]$/.test(text) ? text : `${text}。`);
  const out = new Map<string, string>();
  let sentence = -1;
  for (const [first, , text] of rows.data) {
    const at = places[first];
    if (!at) continue;
    const spoken = script[lineOf(at.line, text)]?.trim();
    if (!spoken) continue;
    const said = out.get(spoken);
    out.set(
      spoken,
      said === undefined
        ? text
        : at.sentence === sentence
          ? `${said} ${text}`
          : stopped(said) + text,
    );
    sentence = at.sentence;
  }
  return new Map([...out].map(([line, said]) => [line, stopped(said)]));
}

/** The lines of these runs' films in Chinese, by run and by their English. */
export async function chineseOfRuns(
  sb: TourDb,
  kind: TourKind,
  runs: ReadonlyArray<{ id: string; lines: readonly string[]; zh?: Record<string, string> }>,
): Promise<Map<string, Map<string, string>>> {
  const out = new Map(runs.map((r) => [r.id, new Map(Object.entries(r.zh ?? {}))]));
  const without = runs.filter((r) => r.lines.some((l) => !out.get(r.id)?.has(l))).map((r) => r.id);
  if (without.length === 0) return out;
  const { data, error } = await sb
    .from(assembliesTableOf(tourScopeOf(kind)) as 'tour_assemblies')
    .select(
      'run_id, ordered_clips, body_stream_uid, cues:narration->cues, spoken:narration->segments',
    )
    .in('run_id', without)
    .eq('status', 'ready')
    .order('updated_at', { ascending: false });
  if (error) throw new Error(error.message);
  const films = data.flatMap((cut) => {
    const subtitles = filmSubtitles(cut.cues, cut.ordered_clips, cut.body_stream_uid !== null);
    const spoken = spokenSchema.safeParse(cut.spoken);
    return cut.run_id && spoken.success && subtitles.length > 0
      ? [{ run: cut.run_id, subtitles, script: spoken.data.map((s) => s.text) }]
      : [];
  });
  const rows = await kept(
    sb,
    'film',
    films.map((f) => filmSource(f.subtitles)),
  );
  // Newest first: a line an older cut said too keeps the newer cut's Chinese.
  for (const f of films) {
    const lines = out.get(f.run);
    for (const [line, said] of linesFromSubtitles(
      f.subtitles,
      f.script,
      rows.get(filmSource(f.subtitles)),
    ))
      if (lines && !lines.has(line)) lines.set(line, said);
  }
  return out;
}
