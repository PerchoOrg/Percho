/**
 * What the app is sent for one language (phase1123): every film's subtitles,
 * by the film's Stream id, and the pages' lines the app does not know itself
 * (`GET /api/mobile/lang/<lang>`, read by `apps/mobile/lib/lang/served.ts`).
 *
 * A film or a line without a translation is left out, and the app draws its
 * English.
 */
import { fetchCityFilms } from '@/lib/cities/detail';
import { fetchVerticalVideos } from '@/lib/feed/vertical-videos';
import { readAllPages } from '@/lib/supabase/paginate';
import { createUncachedServiceClient } from '@/lib/supabase/server';
import type { Lang } from '@percho/shared/lang';
import { type LangServed, filmUid } from '@percho/shared/lang-served';
import type { FilmSubtitle } from '@percho/shared/subtitles';
import { z } from 'zod';
import { filmLinesSchema, filmSource, putOnFilm, sha } from './film';

const lineSchema = z.object({ text: z.string().min(1) });

/** Every film on show that has subtitles, by the id the phone plays it under. */
export async function filmsWithWords(): Promise<Map<string, FilmSubtitle[]>> {
  const client = createUncachedServiceClient();
  const [communities, cities] = await Promise.all([
    fetchVerticalVideos(client),
    fetchCityFilms(client),
  ]);
  const films = new Map<string, FilmSubtitle[]>();
  for (const [id, subtitles] of communities.subtitlesByCommunity) {
    const uid = communities.byCommunity.get(id);
    if (uid) films.set(uid, subtitles);
  }
  for (const film of cities.values()) {
    const uid = filmUid(film.videoUrl);
    if (uid && film.subtitles.length > 0) films.set(uid, film.subtitles);
  }
  return films;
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
  const words: LangServed['words'] = {};
  for (const row of rows) {
    if (row.kind !== 'line') continue;
    const line = lineSchema.safeParse(row.value);
    if (line.success) words[row.source] = line.data.text;
  }
  const out: LangServed['films'] = {};
  for (const [uid, subtitles] of films) {
    const lines = filmLinesSchema.safeParse(byFilm.get(sha(filmSource(subtitles))));
    const placed = lines.success ? putOnFilm(subtitles, lines.data) : null;
    if (placed) out[uid] = placed;
  }
  return { words, films: out };
}
