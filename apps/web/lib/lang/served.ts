/**
 * What the app is sent for one language (phase1123): every film's subtitles,
 * by the film's Stream id, and the pages' lines the app does not know itself
 * (`GET /api/mobile/lang/<lang>`, read by `apps/mobile/lib/lang/served.ts`).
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
import { type LangServed, filmUid } from '@percho/shared/lang-served';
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

export async function fetchLangServed(lang: Exclude<Lang, 'en'>): Promise<LangServed> {
  const [films, rows] = await Promise.all([
    filmsWithWords(),
    readAllPages((from, to) =>
      createUncachedServiceClient()
        .from('translations')
        .select('source_sha, kind, source, value')
        .eq('lang', lang)
        .order('source_sha')
        .range(from, to),
    ),
  ]);
  const byFilm = new Map(rows.filter((r) => r.kind === 'film').map((r) => [r.source_sha, r.value]));
  const words = wordsServed(rows);
  const out: LangServed['films'] = {};
  for (const [uid, subtitles] of films) {
    const lines = filmLinesSchema.safeParse(byFilm.get(sha(filmSource(subtitles))));
    const placed = lines.success ? putOnFilm(subtitles, lines.data) : null;
    // The phone breaks Chinese where the server says it may (phase1451).
    if (placed)
      out[uid] = lang === 'zh' ? placed.map(([a, b, text]) => [a, b, breakable(text)]) : placed;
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
