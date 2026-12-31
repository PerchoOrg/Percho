/**
 * What the app is sent in one language (phase1123): the films' subtitles and
 * the pages' lines the app does not know itself.
 *
 * One answer's own, with that answer (`fetchInLang`, phase1593). An app from
 * before it asks for every page's and every film's at once, at each launch
 * (`fetchLangServed`, `GET /api/mobile/lang/<lang>`).
 *
 * A film or a line without a translation is left out, and the app draws its
 * English.
 */
import { fetchAreaUnits } from '@/lib/cities/area-detail';
import { fetchCityFilms } from '@/lib/cities/detail';
import { fetchVerticalVideos } from '@/lib/feed/vertical-videos';
import { readAllPages } from '@/lib/supabase/paginate';
import { createUncachedServiceClient } from '@/lib/supabase/server';
import type { Lang } from '@percho/shared/lang';
import { type InLang, type LangServed, filmUid } from '@percho/shared/lang-served';
import { plain } from '@percho/shared/lang-tx';
import type { SpokenLine } from '@percho/shared/subtitle-lines';
import type { FilmSubtitle } from '@percho/shared/subtitles';
import { z } from 'zod';
import {
  type FilmLine,
  filmLinesProblem,
  filmLinesSchema,
  filmSource,
  putOnFilm,
  sha,
} from './film';
import { breakable, sentenceStarts, sentencesOf } from './sentences';

const lineSchema = z.object({ text: z.string().min(1) });

/** Every film on show that has subtitles, by the id the phone plays it under. */
export async function filmsWithWords(): Promise<Map<string, FilmSubtitle[]>> {
  const client = createUncachedServiceClient();
  const [communities, cities, areas] = await Promise.all([
    fetchVerticalVideos(client),
    fetchCityFilms(client),
    fetchAreaUnits(client),
  ]);
  const films = new Map<string, FilmSubtitle[]>();
  for (const [id, subtitles] of communities.subtitlesByCommunity) {
    const uid = communities.byCommunity.get(id);
    if (uid) films.set(uid, subtitles);
  }
  for (const { videoUrl, subtitles } of [...cities.values(), ...areas]) {
    const uid = filmUid(videoUrl);
    if (uid && subtitles && subtitles.length > 0) films.set(uid, subtitles);
  }
  return films;
}

/**
 * The pages' lines, each under its English as the phone looks it up: with
 * straight quotes. Under the English as it was stored, a line with a curly
 * apostrophe was translated, sent and never found (phase1524). PURE.
 */
export function wordsServed(
  rows: readonly { kind: string; source: string; value: unknown }[],
): LangServed['words'] {
  const words: LangServed['words'] = {};
  for (const row of rows) {
    if (row.kind !== 'line') continue;
    const line = lineSchema.safeParse(row.value);
    if (line.success) words[plain(row.source)] = line.data.text;
  }
  return words;
}

/**
 * Where each part of a language's rows starts, by the hash they are kept in
 * order of. A hash falls anywhere alike, so the parts are of one size.
 */
export const PARTS = ['0', '2', '4', '6', '8', 'a', 'c', 'e'] as const;

/**
 * Every translation in a language, its parts read beside each other
 * (phase1528). One page after another, each skipping all the rows before it,
 * took 1 s for the first few thousand rows and 7 s for 49,000: with the films'
 * read, 11 s of the 20 the app waits.
 */
async function translationsIn(lang: Exclude<Lang, 'en'>) {
  const client = createUncachedServiceClient();
  const parts = await Promise.all(
    PARTS.map((from, i) =>
      readAllPages((first, last) => {
        const rows = client
          .from('translations')
          .select('source_sha, kind, source, value')
          .eq('lang', lang)
          .gte('source_sha', from);
        const next = PARTS[i + 1];
        return (next ? rows.lt('source_sha', next) : rows).order('source_sha').range(first, last);
      }),
    ),
  );
  return parts.flat();
}

/** A film's subtitles by its stored translation, or null when that is none or not this film's. PURE. */
export function filmIn(
  lang: Exclude<Lang, 'en'>,
  subtitles: readonly FilmSubtitle[],
  stored: unknown,
): LangServed['films'][string] | null {
  const lines = filmLinesSchema.safeParse(stored);
  const placed = lines.success ? putOnFilm(subtitles, lines.data) : null;
  // The phone breaks Chinese where the server says it may (phase1451).
  return placed && lang === 'zh' ? placed.map(([a, b, text]) => [a, b, breakable(text)]) : placed;
}

/** Hashes asked for at once: 64 characters each, under PostgREST's 8 KB header. */
const HASHES_A_READ = 60;

/** One answer's lines and its film's subtitles, in a language. */
export async function fetchInLang(
  lang: Exclude<Lang, 'en'>,
  { lines, subtitles }: { lines: readonly string[]; subtitles: readonly FilmSubtitle[] },
): Promise<InLang> {
  const film = subtitles.length > 0 ? sha(filmSource(subtitles)) : null;
  const hashes = [...new Set([...lines.map(sha), ...(film ? [film] : [])])];
  const client = createUncachedServiceClient();
  const reads: string[][] = [];
  for (let at = 0; at < hashes.length; at += HASHES_A_READ)
    reads.push(hashes.slice(at, at + HASHES_A_READ));
  const rows = (
    await Promise.all(
      reads.map(async (some) => {
        const { data, error } = await client
          .from('translations')
          .select('source_sha, kind, source, value')
          .eq('lang', lang)
          .in('source_sha', some);
        if (error) throw new Error(`translations: ${error.message}`);
        return data;
      }),
    )
  ).flat();
  const words = wordsServed(rows);
  const said = filmIn(lang, subtitles, rows.find((r) => r.source_sha === film)?.value);
  return {
    lang,
    ...(Object.keys(words).length > 0 ? { words } : {}),
    ...(said ? { subtitles: said.map(([from, to, text]) => ({ from, to, text })) } : {}),
  };
}

export async function fetchLangServed(lang: Exclude<Lang, 'en'>): Promise<LangServed> {
  const [films, rows] = await Promise.all([filmsWithWords(), translationsIn(lang)]);
  const byFilm = new Map(rows.filter((r) => r.kind === 'film').map((r) => [r.source_sha, r.value]));
  const words = wordsServed(rows);
  const out: LangServed['films'] = {};
  for (const [uid, subtitles] of films) {
    const said = filmIn(lang, subtitles, byFilm.get(sha(filmSource(subtitles))));
    if (said) out[uid] = said;
  }
  return { words, films: out };
}

/** A film's English lines, and the script they were cut from. */
export interface SpokenFilm {
  subtitles: readonly FilmSubtitle[];
  script: readonly string[];
}

/**
 * These films' subtitles in one language, a list for each sentence, by the
 * film's id (phase1134): what a page of a few films asks, where the app asks
 * for every film's at once. A film without them in that language is left out.
 */
export async function fetchFilmSentences(
  films: ReadonlyMap<string, SpokenFilm>,
  lang: Lang,
): Promise<Map<string, SpokenLine[][]>> {
  const spoken = [...films].filter(([, f]) => f.subtitles.length > 0);
  const sentences = (f: SpokenFilm, lines: readonly FilmLine[]) =>
    sentencesOf(
      f.subtitles,
      lines,
      sentenceStarts(
        f.subtitles.map((s) => s.text),
        f.script,
      ),
      lang,
    );
  if (lang === 'en') {
    return new Map(
      spoken.map(([uid, f]) => [
        uid,
        sentences(
          f,
          f.subtitles.map((s, i) => [i, i, s.text]),
        ),
      ]),
    );
  }
  if (spoken.length === 0) return new Map();
  const { data, error } = await createUncachedServiceClient()
    .from('translations')
    .select('source_sha, value')
    .eq('lang', lang)
    .eq('kind', 'film')
    .in(
      'source_sha',
      spoken.map(([, f]) => sha(filmSource(f.subtitles))),
    );
  if (error) throw new Error(`translations: ${error.message}`);
  const bySha = new Map(data.map((r) => [r.source_sha, r.value]));
  return new Map(
    spoken.flatMap(([uid, f]) => {
      const lines = filmLinesSchema.safeParse(bySha.get(sha(filmSource(f.subtitles))));
      if (!lines.success || filmLinesProblem(f.subtitles.length, lines.data) !== null) return [];
      return [[uid, sentences(f, lines.data)] as const];
    }),
  );
}
