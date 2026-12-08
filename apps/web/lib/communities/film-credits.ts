/**
 * Who took the photos a community film is cut from (phase308).
 *
 * Google's Places policies: "You must always credit the author when
 * displaying photos" — and a film made of Places photos displays them. The
 * feed card has no room, which the policy allows as long as a larger view
 * carries the full credit; the community page is that view.
 *
 * The film is found the way `fetchVerticalVideos` / `fetchCommunityDetail`
 * pick it, by the stream uid that won: an assembled tour (`tour_assemblies`,
 * photo ids in `ordered_clips`). Every one of those ids is a `poi_photos.id`.
 *
 * Service role, as in `vertical-videos.ts`: RLS lets only admins read
 * `tour_assemblies` and only agents read `poi_photos`. What leaves this
 * module is the authors' public display names and nothing else.
 */

import { createServiceClient } from '@/lib/supabase/server';

interface PhotoRow {
  id: string;
  source: string;
  attribution: unknown;
}

/**
 * Display names of the Google authors among `rows`, in the order the film
 * shows their photos (`ids`), without repeats. `community_site` photos carry
 * no author and add nothing. An agent's Spotlight photos (`agent_upload`,
 * phase435) carry their author the same way — the agent, or whoever
 * `ingest-agent-film.ts --authors` named — and are credited alike.
 */
export function googleAuthorNames(rows: readonly PhotoRow[], ids: readonly string[]): string[] {
  const at = (id: string) => {
    const i = ids.indexOf(id);
    return i < 0 ? Number.MAX_SAFE_INTEGER : i;
  };
  const names: string[] = [];
  const seen = new Set<string>();
  for (const row of [...rows].sort((a, b) => at(a.id) - at(b.id))) {
    if (row.source !== 'google_places' && row.source !== 'agent_upload') continue;
    const authors = (row.attribution as { authorAttributions?: unknown } | null)
      ?.authorAttributions;
    if (!Array.isArray(authors)) continue;
    for (const a of authors as { displayName?: unknown }[]) {
      const name = typeof a?.displayName === 'string' ? a.displayName.trim() : '';
      if (name && !seen.has(name)) {
        seen.add(name);
        names.push(name);
      }
    }
  }
  return names;
}

/** `ordered_clips[].photo_id`, in film order, without repeats. */
export function clipPhotoIds(orderedClips: unknown): string[] {
  if (!Array.isArray(orderedClips)) return [];
  const ids: string[] = [];
  for (const clip of orderedClips) {
    const id = (clip as { photo_id?: unknown } | null)?.photo_id;
    if (typeof id === 'string' && !ids.includes(id)) ids.push(id);
  }
  return ids;
}

async function filmPhotoIds(streamUid: string | undefined): Promise<string[]> {
  if (!streamUid) return [];
  const { data: assembly } = await createServiceClient()
    .from('tour_assemblies')
    .select('ordered_clips')
    .or(`cf_stream_uid.eq.${streamUid},body_stream_uid.eq.${streamUid}`)
    .limit(1)
    .maybeSingle();
  return assembly ? clipPhotoIds(assembly.ordered_clips) : [];
}

/**
 * The Google authors of the film this community shows. Empty when there is
 * no film, or none of its photos came from Google. Never throws: a credit
 * line must not take the page down.
 */
export async function fetchFilmPhotoCredits(streamUid: string | undefined): Promise<string[]> {
  try {
    const ids = await filmPhotoIds(streamUid);
    if (ids.length === 0) return [];
    const { data } = await createServiceClient()
      .from('poi_photos')
      .select('id, source, attribution')
      .in('id', ids);
    return googleAuthorNames((data ?? []) as PhotoRow[], ids);
  } catch (err) {
    console.warn('[community] film photo credits unavailable', err);
    return [];
  }
}
