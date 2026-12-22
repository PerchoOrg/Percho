/**
 * The subtitles of the films on a list's web page, in its reader's language
 * (phase1134). Only the films the page plays: an agent's own Spotlight, which
 * has none, and a film cut again since the page's list of films was read are
 * told apart by the film's id. Never throws — a film plays without them.
 */
import { fetchCityFilms } from '@/lib/cities/detail';
import { fetchVerticalVideos } from '@/lib/feed/vertical-videos';
import { type FilmLines, fetchFilmLines } from '@/lib/lang/served';
import { createUncachedServiceClient } from '@/lib/supabase/server';
import type { Lang } from '@percho/shared/lang';
import { filmUid } from '@percho/shared/lang-served';
import type { FilmSubtitle } from '@percho/shared/subtitles';
import type { PickPagePlace } from './server';

/** Place id → its film's lines. */
export async function placeSubtitles(
  places: readonly Pick<PickPagePlace, 'id' | 'kind' | 'film'>[],
  lang: Lang,
): Promise<Map<string, FilmLines>> {
  const client = createUncachedServiceClient();
  const filmed = places.filter((p) => p.film);
  const communityIds = filmed.filter((p) => p.kind === 'community').map((p) => p.id);
  const units = filmed.filter((p) => p.kind === 'city').map((p) => p.id);
  try {
    const [communities, ...cities] = await Promise.all([
      communityIds.length > 0 ? fetchVerticalVideos(client, { communityIds }) : null,
      ...units.map((unit) => fetchCityFilms(client, unit)),
    ]);
    const spoken = new Map<string, FilmSubtitle[]>();
    for (const [id, subtitles] of communities?.subtitlesByCommunity ?? []) {
      const uid = communities?.byCommunity.get(id);
      if (uid) spoken.set(uid, subtitles);
    }
    for (const film of cities.flatMap((c) => [...c.values()])) {
      const uid = filmUid(film.videoUrl);
      if (uid) spoken.set(uid, film.subtitles);
    }
    const uidOf = new Map(filmed.map((p) => [p.id, filmUid(p.film?.url)]));
    const playing = new Set(uidOf.values());
    const lines = await fetchFilmLines(
      new Map([...spoken].filter(([uid]) => playing.has(uid))),
      lang,
    );
    return new Map(
      [...uidOf].flatMap(([id, uid]) => {
        const said = uid ? lines.get(uid) : undefined;
        return said ? [[id, said] as const] : [];
      }),
    );
  } catch (err) {
    console.warn('[picks] subtitles unavailable:', err instanceof Error ? err.message : err);
    return new Map();
  }
}
