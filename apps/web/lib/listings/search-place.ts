/**
 * What a search with no filmed place named — a city or a community
 * (phase508). Schools and homes may still have matched: "roswell" finds
 * Roswell High School.
 *
 * Owner 2026-12-01, on "Request this community" under every empty search:
 * 「有可能是city？ 要确认好了」. Search finds only places with a film (8
 * cities, the communities with a video), so "roswell" comes back empty
 * although 22,731 communities — and through their `city`, every Georgia
 * city we hold — are in the table. This reads that whole table to say what
 * the words were:
 *
 *   city       the words equal an active community's `city` ("roswell",
 *              "peachtree city"). Checked first: a city name is also inside
 *              many community names ("Enclave at East Roswell").
 *   community  the words are inside an active community's name. Bound to
 *              that community only when one is meant: a single match, or a
 *              name equal to the words. "oak" matches hundreds — the kind
 *              is known, the place is not.
 *   null       neither.
 *
 * `q` MUST be `mobileSearchQuerySchema`'s output — `[a-z0-9 -]`, so it is
 * safe inside `ilike` (no `%` / `_`).
 */
import { nameLike } from '@/lib/listings/search';
import { createUncachedAnonClient } from '@/lib/supabase/server';

export type SearchPlaceKind = 'city' | 'community';

export interface SearchPlaceDTO {
  kind: SearchPlaceKind;
  /** The city, or the one community meant. Absent when several are. */
  name?: string;
  /** A community's city. */
  city?: string;
  communityId?: string;
}

/** The search's own fold (`lib/zod/mobile-search.ts`), so "St. Ives" equals "st ives". */
function fold(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9 -]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

type NamedRow = { id: string; name: string; city: string | null };

export function pickSearchPlace(
  q: string,
  cityRows: { city: string | null }[],
  nameRows: NamedRow[],
): SearchPlaceDTO | null {
  const city = cityRows.find((r) => r.city)?.city;
  if (city) return { kind: 'city', name: city };

  if (nameRows.length === 0) return null;
  const exact = nameRows.filter((r) => fold(r.name) === q);
  const one = exact.length === 1 ? exact[0] : nameRows.length === 1 ? nameRows[0] : undefined;
  if (!one) return { kind: 'community' };
  return {
    kind: 'community',
    name: one.name,
    ...(one.city ? { city: one.city } : {}),
    communityId: one.id,
  };
}

/** Enough name rows to tell one match from several, and to find an exact one. */
const NAME_ROWS = 50;

export async function resolveSearchPlace(q: string): Promise<SearchPlaceDTO | null> {
  const supabase = createUncachedAnonClient();
  const active = () => supabase.from('communities').select('id, name, city').eq('status', 'active');
  const [cityRes, nameRes] = await Promise.all([
    active().ilike('city', q).limit(1),
    active().ilike('name', nameLike(q)).order('name', { ascending: true }).limit(NAME_ROWS),
  ]);
  if (cityRes.error) throw new Error(`search place: city read failed: ${cityRes.error.message}`);
  if (nameRes.error) throw new Error(`search place: name read failed: ${nameRes.error.message}`);
  return pickSearchPlace(q, cityRes.data ?? [], nameRes.data ?? []);
}
