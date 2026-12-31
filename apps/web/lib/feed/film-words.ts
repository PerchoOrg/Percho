/**
 * What a card draws over one film: its places, its subtitles, the names of its
 * photographers (`GET /api/mobile/film/<uid>`, phase1593).
 *
 * By the film's own id and not by its place's: a cut again is another film,
 * and an answer kept for this one stays true. It is read as the feed and the
 * pages read it (`vertical-videos.ts`, `cities/detail.ts`, `area-detail.ts`),
 * on the cut the id names: the one without the end card, or the whole.
 */
import { createUncachedServiceClient } from '@/lib/supabase/server';
import type { FilmWords } from '@percho/shared/lang-served';
import { filmSubtitles } from './film-subtitles';
import { photoCredits } from './photo-credits';
import { tourSegments } from './tour-segments';

export interface FilmCut {
  body_stream_uid: string | null;
  ordered_clips: unknown;
  cues: unknown;
  /** Set on an agent's Spotlight, which has no subtitles. */
  agent_film_id?: string | null;
}

/** `distances`: a community's label says how far; a city's and a metro area's is the name alone. PURE. */
export function filmWordsOf(cut: FilmCut, uid: string, distances: boolean): FilmWords {
  const body = cut.body_stream_uid === uid;
  return {
    segments: tourSegments(cut.ordered_clips, undefined, body).map(
      ({ name, endFraction, distance }) => ({
        name,
        endFraction,
        ...(distances && distance ? { distance } : {}),
      }),
    ),
    subtitles: cut.agent_film_id ? [] : filmSubtitles(cut.cues, cut.ordered_clips, body),
    frameCredits: photoCredits(cut.ordered_clips, body),
  };
}

const COLUMNS = 'body_stream_uid, ordered_clips, cues:narration->cues';

/** Null when no film has this id. `uid` is 32 hex digits: the route has checked it. */
export async function fetchFilmWords(uid: string): Promise<FilmWords | null> {
  const client = createUncachedServiceClient();
  const isIt = `body_stream_uid.eq.${uid},cf_stream_uid.eq.${uid}`;
  const [community, city, area] = await Promise.all([
    client.from('tour_assemblies').select(`${COLUMNS}, agent_film_id`).or(isIt).limit(1),
    client.from('city_tour_assemblies').select(COLUMNS).or(isIt).limit(1),
    client.from('metro_area_tour_assemblies').select(COLUMNS).or(isIt).limit(1),
  ]);
  if (community.error || city.error || area.error)
    throw new Error(
      `film ${uid}: ${(community.error ?? city.error ?? area.error)?.message ?? 'unread'}`,
    );
  const own = community.data[0];
  const cut = own ?? city.data[0] ?? area.data[0];
  return cut ? filmWordsOf(cut, uid, own !== undefined) : null;
}
