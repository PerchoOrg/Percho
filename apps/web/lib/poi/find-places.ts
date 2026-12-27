/**
 * A place by its name, its number first (phase1348).
 *
 * Google asks nothing for the NUMBER of what a text search finds (a mask of
 * `places.id` alone) and 3.5¢ for the search with its answers. Of 197 names
 * fifteen runs resolved, 155 were places the library already held with a photo:
 * paid for again, each of them. So the number is asked first; a place we hold is
 * read from its own row, and only one we do not is bought, by its number, with
 * its rating (2¢).
 *
 * Owner 2026-12-27: 「那就用编号？然后旧方做fallback」. Whatever does not answer
 * by number — a refusal, nothing found, two places to buy where one search
 * costs less — is searched for as it always was, so a name finds what it found.
 *
 * A search that CHOOSES among its answers by their ratings (the best nearby, a
 * city's best known of a kind) is not this: it needs all of them, and stays
 * `searchText` / `searchNearby`.
 */
import {
  type PlaceResult,
  type TextBias,
  getPlaceDetails,
  searchText,
  searchTextIds,
} from './google-places';
import { storedPlacesById } from './stored-places';
import type { TourDb } from './tour-steps/shared';

export async function findPlaces(
  sb: TourDb,
  query: string,
  bias?: TextBias,
  opts: {
    /** How many of the answers are read; a name's is the first. */
    want?: number;
    /**
     * Whether an answer would be used. One that would must be held with a photo
     * (`storedPlacesById`); one that would not is only passed over by its name.
     */
    uses?: (place: PlaceResult) => boolean;
    /** How many photos the caller will fetch of a place, when it tops up what is held. */
    photos?: number;
    /** What this caller has already read, by number: several searches of one community overlap. */
    seen?: Map<string, PlaceResult>;
  } = {},
): Promise<PlaceResult[]> {
  const { want = 1, uses = () => true, photos, seen = new Map<string, PlaceResult>() } = opts;
  try {
    const ids = (await searchTextIds(query, bias)).slice(0, want);
    const unread = ids.filter((id) => !seen.has(id));
    for (const p of await storedPlacesById(sb, unread, uses, photos)) seen.set(p.id, p);
    const missing = ids.filter((id) => !seen.has(id));
    const [only] = missing;
    if (only && missing.length === 1) {
      const bought = await getPlaceDetails(only);
      // Under the number asked for: Google may answer with a newer one.
      if (bought) seen.set(only, bought);
    }
    const places = ids.flatMap((id) => seen.get(id) ?? []);
    if (ids.length > 0 && places.length === ids.length) return places;
  } catch (err) {
    console.warn('[find-places] not by number, searched in full', {
      query,
      error: (err as Error).message,
    });
  }
  const places = await searchText(query, bias);
  for (const p of places) seen.set(p.id, p);
  return places;
}
