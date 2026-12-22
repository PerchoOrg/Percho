/**
 * The subtitles of the films on a list, in its client's language (phase1134),
 * a list for each sentence so the page can fill its lines (phase1135). Only the
 * films the list plays: an agent's own Spotlight, which has none, and a film cut
 * again since the page's list of films was read are told apart by the film's id.
 * Never throws — a film plays without them.
 */
import { fetchCityFilms } from '@/lib/cities/detail';
import { fetchVerticalVideos } from '@/lib/feed/vertical-videos';
import { type SpokenFilm, fetchFilmSentences } from '@/lib/lang/served';
import { type TypedClient, createUncachedServiceClient } from '@/lib/supabase/server';
import type { Lang } from '@percho/shared/lang';
import { filmUid } from '@percho/shared/lang-served';
import type { SpokenLine } from '@percho/shared/subtitle-lines';
import type { FilmSubtitle } from '@percho/shared/subtitles';
import { z } from 'zod';
import type { PickPagePlace } from './server';

const scriptSchema = z.array(z.object({ text: z.string() }));

/** The script each film was voiced from, by the film's id — with its end card or without. */
async function scriptsOf(
  client: TypedClient,
  uids: readonly string[],
): Promise<Map<string, string[]>> {
  if (uids.length === 0) return new Map();
  const list = uids.join(',');
  const columns = 'cf_stream_uid, body_stream_uid, script:narration->segments';
  const either = `cf_stream_uid.in.(${list}),body_stream_uid.in.(${list})`;
  const [communities, cities] = await Promise.all([
    client.from('tour_assemblies').select(columns).or(either),
    client.from('city_tour_assemblies').select(columns).or(either),
  ]);
  const out = new Map<string, string[]>();
  for (const cut of [...(communities.data ?? []), ...(cities.data ?? [])]) {
    const script = scriptSchema.safeParse(cut.script);
    if (!script.success) continue;
    for (const uid of [cut.cf_stream_uid, cut.body_stream_uid]) {
      if (uid)
        out.set(
          uid,
          script.data.map((s) => s.text),
        );
    }
  }
  return out;
}

/** Place id → its film's lines, sentence by sentence. */
export async function placeSubtitles(
  places: readonly Pick<PickPagePlace, 'id' | 'kind' | 'film'>[],
  lang: Lang,
): Promise<Map<string, SpokenLine[][]>> {
  const client = createUncachedServiceClient();
  const filmed = places.flatMap((p) => {
    const uid = filmUid(p.film?.url);
    return uid ? [{ id: p.id, kind: p.kind, uid }] : [];
  });
  const communityIds = filmed.filter((p) => p.kind === 'community').map((p) => p.id);
  const units = filmed.filter((p) => p.kind === 'city').map((p) => p.id);
  try {
    const [scripts, communities, ...cities] = await Promise.all([
      scriptsOf(
        client,
        filmed.map((p) => p.uid),
      ),
      communityIds.length > 0 ? fetchVerticalVideos(client, { communityIds }) : null,
      ...units.map((unit) => fetchCityFilms(client, unit)),
    ]);
    const english = new Map<string, FilmSubtitle[]>();
    for (const [id, subtitles] of communities?.subtitlesByCommunity ?? []) {
      const uid = communities?.byCommunity.get(id);
      if (uid) english.set(uid, subtitles);
    }
    for (const film of cities.flatMap((c) => [...c.values()])) {
      const uid = filmUid(film.videoUrl);
      if (uid) english.set(uid, film.subtitles);
    }
    const films = new Map<string, SpokenFilm>();
    for (const { uid } of filmed) {
      const subtitles = english.get(uid);
      if (subtitles) films.set(uid, { subtitles, script: scripts.get(uid) ?? [] });
    }
    const said = await fetchFilmSentences(films, lang);
    return new Map(
      filmed.flatMap(({ id, uid }) => {
        const sentences = said.get(uid);
        return sentences ? [[id, sentences] as const] : [];
      }),
    );
  } catch (err) {
    console.warn('[picks] subtitles unavailable:', err instanceof Error ? err.message : err);
    return new Map();
  }
}
