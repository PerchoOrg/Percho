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
 * Which community, when the words do not settle it, is the requester's to
 * say (phase625; owner 2026-12-03, after "rivewalk" arrived as a request
 * nobody could place): `searchCandidates` lists the communities whose name
 * is close to the words — a dropped letter included — and the app asks.
 *
 * `q` MUST be `mobileSearchQuerySchema`'s output — `[a-z0-9 -]`, so it is
 * safe inside `ilike` (no `%` / `_`).
 */
import { fetchCommunityListCards } from '@/lib/communities/list';
import { nameLike } from '@/lib/listings/place-match';
import { createUncachedAnonClient } from '@/lib/supabase/server';

export type SearchPlaceKind = 'city' | 'community';

export interface SearchPlaceDTO {
  kind: SearchPlaceKind;
  /** The city, or the one community meant. Absent when several are. */
  name?: string;
  /** A community's city. */
  city?: string;
  state?: string;
  communityId?: string;
  /**
   * Where it is (phase1500), so the app can put it on the map and list the
   * filmed places nearest it: the community's point, or for a city the point
   * of one of its communities.
   */
  lat?: number;
  lng?: number;
}

/** The search's own fold (`lib/zod/mobile-search.ts`), so "St. Ives" equals "st ives". */
function fold(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9 -]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

type Where = { state?: string | null; lat?: number | null; lng?: number | null };
type NamedRow = Where & { id: string; name: string; city: string | null };

function whereOf(r: Where): Pick<SearchPlaceDTO, 'state' | 'lat' | 'lng'> {
  return {
    ...(r.state ? { state: r.state } : {}),
    ...(r.lat != null && r.lng != null ? { lat: r.lat, lng: r.lng } : {}),
  };
}

export function pickSearchPlace(
  q: string,
  cityRows: (Where & { city: string | null })[],
  nameRows: NamedRow[],
): SearchPlaceDTO | null {
  const inCity = cityRows.filter((r) => r.city);
  const city = inCity.find((r) => r.lat != null) ?? inCity[0];
  if (city?.city) return { kind: 'city', name: city.city, ...whereOf(city) };

  if (nameRows.length === 0) return null;
  const exact = nameRows.filter((r) => fold(r.name) === q);
  const one = exact.length === 1 ? exact[0] : nameRows.length === 1 ? nameRows[0] : undefined;
  if (!one) return { kind: 'community' };
  return {
    kind: 'community',
    name: one.name,
    ...(one.city ? { city: one.city } : {}),
    communityId: one.id,
    ...whereOf(one),
  };
}

/** Enough rows of a city to find one that says where it is. */
const CITY_ROWS = 10;
/** Enough name rows to tell one match from several, and to find an exact one. */
const NAME_ROWS = 50;

export async function resolveSearchPlace(q: string): Promise<SearchPlaceDTO | null> {
  const supabase = createUncachedAnonClient();
  const active = () =>
    supabase.from('communities').select('id, name, city, state, lat, lng').eq('status', 'active');
  const [cityRes, nameRes] = await Promise.all([
    active().ilike('city', q).limit(CITY_ROWS),
    active().ilike('name', nameLike(q)).order('name', { ascending: true }).limit(NAME_ROWS),
  ]);
  if (cityRes.error) throw new Error(`search place: city read failed: ${cityRes.error.message}`);
  if (nameRes.error) throw new Error(`search place: name read failed: ${nameRes.error.message}`);
  return pickSearchPlace(q, cityRes.data ?? [], nameRes.data ?? []);
}

/** One community the words may have meant (phase625). */
export interface SearchCandidateDTO {
  id: string;
  name: string;
  city?: string;
  lat?: number;
  lng?: number;
  /** It has a film: the app opens it instead of offering a request. */
  slug?: string;
}

type CandidateRow = {
  id: string;
  name: string;
  city: string | null;
  lat: number | null;
  lng: number | null;
};

export function projectCandidates(
  rows: CandidateRow[],
  filmedSlugs: Map<string, string>,
): SearchCandidateDTO[] {
  return rows.map((r) => {
    const slug = filmedSlugs.get(r.id);
    return {
      id: r.id,
      name: r.name,
      ...(r.city ? { city: r.city } : {}),
      ...(r.lat !== null && r.lng !== null ? { lat: r.lat, lng: r.lng } : {}),
      ...(slug ? { slug } : {}),
    };
  });
}

/** What the app can list under "Which one do you mean?" without a scroll. */
const CANDIDATE_ROWS = 6;

/** `q` MUST be `mobileSearchQuerySchema`'s output, as for `resolveSearchPlace`. */
export async function searchCandidates(q: string): Promise<SearchCandidateDTO[]> {
  const [res, cards] = await Promise.all([
    createUncachedAnonClient().rpc('community_name_candidates', {
      p_q: q,
      p_limit: CANDIDATE_ROWS,
    }),
    fetchCommunityListCards(),
  ]);
  if (res.error) throw new Error(`search candidates: read failed: ${res.error.message}`);
  return projectCandidates(res.data ?? [], new Map(cards.map((c) => [c.id, c.slug])));
}
