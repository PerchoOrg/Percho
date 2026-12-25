/**
 * Where a search that found nothing stands TODAY (phase1283).
 *
 * Owner 2026-12-25: 「Searches that found nothing 很久都没变了 我需要知道
 * 最新的 最多的 以及我能做的」. Most of what was typed in early December has
 * a film by now, so the Dashboard asks again before it lists a search, and
 * says of each one left what is known of the place and what can be done.
 *
 * `answerFromFilms` and `answerFromPlace` are pure; the page does the reads
 * (the filmed places once, `resolveSearchPlace` for the few rows it shows).
 */
import { fuzzyMatches } from '@/lib/listings/fuzzy-name';
import { type NamedPlace, namesPlace } from '@/lib/listings/place-match';
import type { SearchPlaceDTO } from '@/lib/listings/search-place';

/** A community's or a city's open board, by the states of `film_boards`. */
export interface OpenBoard {
  id: string;
  state: string;
}

export type SearchAnswer =
  /** The same words find it now. */
  | { kind: 'found'; name: string }
  /** A film of a name spelt nearly so: a guess at what was meant. */
  | { kind: 'near'; name: string }
  | { kind: 'address' }
  | { kind: 'listing_number' }
  /** Percho holds the place without a film; `board` when one is being made. */
  | { kind: 'no_film'; what: 'city' | 'community'; name: string; board: OpenBoard | null }
  /** Several communities carry the words in their names. */
  | { kind: 'several' }
  /** The words found a school, which is what was asked for. */
  | { kind: 'school' }
  | { kind: 'unknown' };

/**
 * What can be said from the filmed places alone, or null when the communities
 * table has to be asked. `q` is `mobileSearchQuerySchema`'s output.
 */
export function answerFromFilms(q: string, filmed: readonly NamedPlace[]): SearchAnswer | null {
  const hit = filmed.find((p) => namesPlace(q, p));
  // "suwanee" is answered by a community there: the city is what was asked for.
  if (hit)
    return { kind: 'found', name: hit.city?.toLowerCase().includes(q) ? hit.city : hit.name };
  if (/^\d+ [a-z]/.test(q)) return { kind: 'address' };
  if (/^\d{6,}$/.test(q)) return { kind: 'listing_number' };
  return null;
}

/** The rest, from what the words name in the communities table (`resolveSearchPlace`). */
export function answerFromPlace(
  q: string,
  place: SearchPlaceDTO | null,
  schools: number,
  filmed: readonly NamedPlace[],
  boardOf: (place: SearchPlaceDTO) => OpenBoard | null,
): SearchAnswer {
  if (place?.name)
    return {
      kind: 'no_film',
      what: place.kind,
      name: place.city ? `${place.name} · ${place.city}` : place.name,
      board: boardOf(place),
    };
  if (place) return { kind: 'several' };
  if (schools > 0) return { kind: 'school' };
  const near = fuzzyMatches(q, [...filmed], (p) => p.name)[0];
  return near ? { kind: 'near', name: placeName(near) } : { kind: 'unknown' };
}

const placeName = (p: NamedPlace) => (p.city ? `${p.name} · ${p.city}` : p.name);
