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
import type { SearchPlaceDTO } from '@/lib/listings/search-place';

/** A city or a community with a film on show. A city's `city` is null. */
export interface FilmedPlace {
  name: string;
  city: string | null;
}

/** A community's or a city's open board, by the states of `film_boards`. */
export interface OpenBoard {
  id: string;
  state: string;
}

export type SearchAnswer =
  /** The same words find it now. */
  | { kind: 'found'; name: string }
  /** It has a film, but these words do not reach it. */
  | { kind: 'missed'; name: string }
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

/** The search's own name match (`nameLike`): the words in order, anything between. */
function namedBy(q: string, name: string): boolean {
  const text = name.toLowerCase();
  let from = 0;
  for (const word of q.split(' ')) {
    const at = text.indexOf(word, from);
    if (at < 0) return false;
    from = at + word.length;
  }
  return true;
}

const squash = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

/**
 * What can be said from the filmed places alone, or null when the communities
 * table has to be asked. `q` is `mobileSearchQuerySchema`'s output.
 */
export function answerFromFilms(q: string, filmed: readonly FilmedPlace[]): SearchAnswer | null {
  const hit = filmed.find((p) => namedBy(q, p.name) || p.city?.toLowerCase().includes(q));
  if (hit) return { kind: 'found', name: namedBy(q, hit.name) ? hit.name : (hit.city ?? hit.name) };
  // "riverwalk johns creek" is River Walk in Johns Creek.
  const joined = filmed.find((p) => squash(`${p.name}${p.city ?? ''}`).includes(squash(q)));
  if (joined) return { kind: 'missed', name: placeName(joined) };
  if (/^\d+ [a-z]/.test(q)) return { kind: 'address' };
  if (/^\d{6,}$/.test(q)) return { kind: 'listing_number' };
  return null;
}

/** The rest, from what the words name in the communities table (`resolveSearchPlace`). */
export function answerFromPlace(
  q: string,
  place: SearchPlaceDTO | null,
  schools: number,
  filmed: readonly FilmedPlace[],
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

const placeName = (p: FilmedPlace) => (p.city ? `${p.name} · ${p.city}` : p.name);
