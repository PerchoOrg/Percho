/**
 * Whether typed words name a place (phase1284) — one rule for Search and for
 * the Dashboard, which asks it again of the searches that found nothing.
 *
 * `q` is `mobileSearchQuerySchema`'s output (`[a-z0-9 -]`). Pure.
 */

/**
 * A NAME pattern that survives the fold (phase508.1): `mobileSearchQuerySchema`
 * turns "St. Ives" into "st ives", which `%st ives%` never finds in the name
 * "St. Ives". Any run of characters may stand between the words instead.
 */
export function nameLike(q: string): string {
  return `%${q.split(' ').join('%')}%`;
}

/**
 * The words without "metro area" or "metro" after them (phase1684): Greater
 * Boston is the name, and "greater boston metro area" found nothing. Only at
 * the end, after another word: Metro Acres is a community.
 */
export function withoutMetro(q: string): string {
  return q.replace(/ metro( area)?$/, '');
}

export interface NamedPlace {
  name: string;
  /** Null for a city itself. */
  city: string | null;
  state: string | null;
}

/** `name ilike nameLike(q)`, for a name in hand. */
function wordsInOrder(q: string, name: string): boolean {
  const text = name.toLowerCase();
  let from = 0;
  for (const word of q.split(' ')) {
    const at = text.indexOf(word, from);
    if (at < 0) return false;
    from = at + word.length;
  }
  return true;
}

const letters = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

/** Shorter than this, letters run together across words match by accident. */
const JOINED_MIN = 5;

/**
 * The place's name holds the words, or its city does, or name and city do
 * together, however they are spaced: on 2026-12-04 a buyer typed "RiverWalk
 * Johns Creek" and got nothing, though River Walk in Johns Creek was there.
 */
export function namesPlace(q: string, place: NamedPlace): boolean {
  if (wordsInOrder(q, place.name)) return true;
  if (place.city?.toLowerCase().includes(q)) return true;
  const typed = letters(q);
  if (typed.length < JOINED_MIN) return false;
  const name = letters(place.name);
  const city = letters(place.city ?? '');
  const state = letters(place.state ?? '');
  return `${name}${city}${state}`.includes(typed) || `${city}${name}`.includes(typed);
}
