/**
 * Mobile search (phase D, store launch) — the first real entity search on
 * the Search tab. Until now that tab could only filter the 109 city units
 * client-side and its "For sale" chip was a decoration that searched
 * nothing.
 *
 * One query hits two tables the buyer can actually open:
 *   listings     — address / city / state / zip / neighborhood / FMLS number,
 *                  active only
 *   communities  — name / city, active (`place-match.ts`)
 *
 * Communities are map DOTS: one mark per row at its centroid. `boundary` is
 * deliberately NOT selected by any query in this file. It was shipped and
 * drawn twice — as a city-wide outline layer (2026-09-09 to 09-12) and as a
 * street-zoom layer under the dots (09-13 to 09-14) — and the owner rejected
 * both on the same grounds: the shapes are real but wildly uneven, and a
 * field of them reads as mess. The rule and its two dates live in
 * `apps/mobile/app/(tabs)/search.tsx`'s header. The true shape still renders
 * on the community's own page, where it is one figure in a frame.
 *
 * ── The cover gate is BACK, as a content gate (2026-09-12) ──────────────────
 * Removed 2026-09-10 while hits were map outlines (a shape needs no photo);
 * re-added when the owner saw what that let through: "No need to show
 * communities just with a name." A full scan of the 22,730 active rows found
 * 14,052 that are a name and a location and NOTHING else — no photo, no
 * video, no demographics, no resident content. And the 8,678 rows with a
 * cover are EXACTLY the rows with any of those (every community with stats
 * or a video also has a cover), so `cover_storage_path is not null` is not a
 * photo preference, it is the precise "this page has something on it" test
 * the data offers. Scan: DEVLOG 2026-09-12 phase277.5.
 *
 * ── Narrowed to communities with a video (2026-11-14) ───────────────────────
 * Owner: "for neighborhood, 只显示有视频的". The gate is now the web grid's
 * set — `fetchCommunityListCards()`, every active community with an uploaded
 * video or a film — instead of `cover_storage_path is not null`. A community
 * with a film but no cover photo (Northbrooke) is in; one with photos and no
 * video is out. Search and the map read the same set, so they still agree.
 *
 * ── Matched here, not in the database (2026-12-25, phase1284) ───────────────
 * That set is read whole and kept a minute, so a search and the map pick from
 * it in memory. They used to send its ids back to the database in one request:
 * 464 films on that day, and one is refused past 600-odd. The misspelling step
 * asked for a hundred of them and never saw the rest.
 *
 * Communities therefore get their own, much higher ceiling. It is still a
 * ceiling: a city like Atlanta has 731 communities and this returns the first
 * `COMMUNITY_LIMIT` of them by name. True full coverage needs a viewport query
 * (`st_intersects` against the map's bounds, refetched on pan) rather than a
 * bigger number here — see the DEVLOG entry for phase268.
 *
 * `ilike '%q%'` on a few thousand homes is fine; the query string has
 * already been folded to `[a-z0-9 -]` by `lib/zod/mobile-search.ts` so it
 * can be interpolated into PostgREST's `.or()` DSL safely. Same projection
 * rule as `detail.ts`: absent means the key is OMITTED.
 */

import {
  type BasicFound,
  type BasicMatches,
  basicCitiesAndAreas,
  basicInBounds,
  closeBasic,
  searchBasic,
} from '@/lib/basic-cards/search';
import { fetchCityFilms } from '@/lib/cities/detail';
import { publicCoverImageUrl } from '@/lib/communities/cover';
import { type CommunityListCard, fetchCommunityListCards } from '@/lib/communities/list';
import { streamPosterUrl } from '@/lib/feed/vertical-videos';
import { nameLike, namesPlace, withoutMetro } from '@/lib/listings/place-match';
import {
  type SearchCandidateDTO,
  type SearchPlaceDTO,
  resolveSearchPlace,
} from '@/lib/listings/search-place';
import { createUncachedAnonClient, createUncachedServiceClient } from '@/lib/supabase/server';
import { fuzzyMatches } from '@percho/shared/fuzzy-name';

const SEARCH_LIMIT = 24;
/**
 * Communities are map DOTS, not a result list, so they get a ceiling sized
 * for covering a city rather than for filling a sheet. A hundred name+centroid
 * rows is a few KB on the wire; the next honest step past this ceiling is a
 * viewport query, not a bigger constant.
 */
const COMMUNITY_LIMIT = 100;

export interface SearchListingDTO {
  id: string;
  slug: string;
  address: string;
  city: string;
  state: string;
  zip?: string;
  price?: number;
  beds?: number;
  baths?: number;
  sqft?: number;
  coverUrl?: string;
  lat?: number;
  lng?: number;
  /** FMLS listing number, FMLS listings only (IDX rule 13.7.b). */
  mlsNumber?: string;
}

export interface SearchCommunityDTO {
  id: string;
  slug: string;
  name: string;
  city: string;
  state: string;
  heroUrl?: string;
  lat?: number;
  lng?: number;
}

/** A city with a film — what `/city/[slug]` opens. */
export interface SearchCityDTO {
  slug: string;
  name: string;
  state: string;
  county?: string;
  posterUrl: string;
  lat?: number;
  lng?: number;
  /** The median price; only from `mapBasic` (phase1602). */
  price?: number;
}

/** A metro area — what `/area/[slug]` opens (phase1554). */
export type SearchAreaDTO = Omit<SearchCityDTO, 'county'> & {
  /** Its Census Bureau name, which names its main cities; only from `mapBasic` (phase1602). */
  also?: string;
};

/** A school (phase410); the app flies the map to it at street zoom. */
export interface SearchSchoolDTO {
  id: string;
  name: string;
  level?: string;
  city?: string;
  zip?: string;
  lat: number;
  lng: number;
}

export interface SearchResultDTO {
  q: string;
  /** Added 2026-11-27 (phase409): "search里搜不到city". */
  cities: SearchCityDTO[];
  /** The metro areas the words name; only for the app that asks for basic cards (phase1554). */
  areas?: SearchAreaDTO[];
  /** Added 2026-11-27 (phase410), by name or by ZIP. */
  schools: SearchSchoolDTO[];
  listings: SearchListingDTO[];
  communities: SearchCommunityDTO[];
  /**
   * Only when no city and no community came back (phase508): the city or
   * community the words named, so the app can say "Request this city" —
   * `search-place.ts`.
   */
  place?: SearchPlaceDTO;
  /**
   * The words name nothing we know, and `cities` and `communities` are the
   * filmed names closest to them (phase1500; the misspelling step is
   * phase657): the app says so, and asks whether it was none of them.
   */
  close?: true;
  /**
   * With no city and no community, and words that were not a city
   * (phase625): the communities they may have meant, nearest name first.
   */
  candidates?: SearchCandidateDTO[];
}

type ListingRow = {
  id: string;
  slug: string;
  address: string;
  city: string;
  state: string | null;
  zip: string | null;
  price: number | null;
  beds: number | null;
  baths: number | null;
  sqft: number | null;
  cover_url: string | null;
  lat: number | null;
  lng: number | null;
  mls_number?: string | null;
};

/** A filmed community, of the set Search and the map read — see the header. */
type FilmedCommunity = Pick<
  CommunityListCard,
  'id' | 'slug' | 'name' | 'city' | 'state' | 'coverPath' | 'zip' | 'lat' | 'lng'
>;

function coord(lat: number | null, lng: number | null): { lat: number; lng: number } | undefined {
  return lat != null && lng != null && Number.isFinite(lat) && Number.isFinite(lng)
    ? { lat, lng }
    : undefined;
}

export function projectSearchListings(rows: ListingRow[]): SearchListingDTO[] {
  return rows.map((r) => ({
    id: r.id,
    slug: r.slug,
    address: r.address,
    city: r.city,
    state: r.state ?? 'GA',
    ...(r.zip ? { zip: r.zip } : {}),
    ...(r.price != null && r.price > 0 ? { price: r.price } : {}),
    ...(r.beds != null ? { beds: r.beds } : {}),
    ...(r.baths != null ? { baths: r.baths } : {}),
    ...(r.sqft != null && r.sqft > 0 ? { sqft: r.sqft } : {}),
    ...(r.cover_url ? { coverUrl: r.cover_url } : {}),
    ...(coord(r.lat, r.lng) ?? {}),
    ...(r.mls_number?.trim() ? { mlsNumber: r.mls_number.trim() } : {}),
  }));
}

export function projectSearchCommunities(rows: FilmedCommunity[]): SearchCommunityDTO[] {
  return rows.map((r) => ({
    id: r.id,
    slug: r.slug,
    name: r.name,
    city: r.city ?? '',
    state: r.state ?? 'GA',
    ...(r.coverPath ? { heroUrl: publicCoverImageUrl(r.coverPath) } : {}),
    ...(coord(r.lat, r.lng) ?? {}),
  }));
}

/**
 * Every city with a film, by name: the same set the feed shows, so a hit
 * always opens a page. Until phase409 the app matched cities itself against
 * the feed pool's `geoUnits`, which the pool stopped sending — so no city
 * could be found by name.
 *
 * The service client is the films' own (`fetchCityFilms`, as the feed route
 * uses it): assemblies are not readable with the anon key. It reads only
 * published films' ids and names — nothing a buyer cannot already see.
 */
async function filmedCities(): Promise<SearchCityDTO[]> {
  const films = await fetchCityFilms(createUncachedServiceClient());
  return [...films.values()]
    .sort((a, b) => a.place.name.localeCompare(b.place.name))
    .map((f) => ({
      slug: f.slug,
      name: f.place.name,
      state: f.place.state ?? 'GA',
      ...(f.place.county ? { county: f.place.county } : {}),
      posterUrl: f.posterUrl,
      ...(coord(f.place.lat, f.place.lng) ?? {}),
    }));
}

/** The metro areas on show whose name, main city or Census name holds the words. */
async function filmedAreas(q: string): Promise<SearchAreaDTO[]> {
  const like = nameLike(q);
  const { data, error } = await createUncachedServiceClient()
    .from('metro_areas')
    .select('slug, name, state, lat, lng, metro_area_tour_assemblies!inner(cf_stream_uid)')
    .eq('status', 'active')
    .or(`name.ilike.${like},core_city.ilike.${like},census_name.ilike.${like}`)
    .eq('metro_area_tour_assemblies.status', 'ready')
    .not('metro_area_tour_assemblies.cf_stream_uid', 'is', null)
    .order('created_at', { referencedTable: 'metro_area_tour_assemblies', ascending: false })
    .limit(1, { referencedTable: 'metro_area_tour_assemblies' })
    .limit(AREA_LIMIT);
  if (error) throw new Error(`search: areas read failed: ${error.message}`);
  return data.flatMap((a) => {
    const uid = a.metro_area_tour_assemblies[0]?.cf_stream_uid;
    return uid
      ? [
          {
            slug: a.slug,
            name: a.name,
            state: a.state,
            posterUrl: streamPosterUrl(uid),
            ...(coord(a.lat, a.lng) ?? {}),
          },
        ]
      : [];
  });
}
const AREA_LIMIT = 5;

/** A place with a basic card, as Search sends one with a film. */
const basicCity = (c: BasicFound): SearchCityDTO => ({
  slug: c.slug,
  name: c.name,
  state: c.state,
  ...(c.county ? { county: c.county } : {}),
  posterUrl: c.photo,
  ...(coord(c.lat, c.lng) ?? {}),
  ...(c.price ? { price: c.price } : {}),
});
const basicArea = ({ county: _county, ...a }: BasicFound): SearchAreaDTO => ({
  ...basicCity({ ...a, county: null }),
  ...(a.also ? { also: a.also } : {}),
});
const basicCommunity = (c: BasicFound): SearchCommunityDTO => ({
  id: c.id,
  slug: c.slug,
  name: c.name,
  // A row whose city was never filled in still says where it is.
  city: c.city ?? (c.county ? `${c.county} County` : ''),
  state: c.state,
  heroUrl: c.photo,
  ...(coord(c.lat, c.lng) ?? {}),
});

/** A five-digit query is a ZIP (phase410): it matches `zip` exactly, not names. */
export function isZipQuery(q: string): boolean {
  return /^\d{5}$/.test(q);
}

/** A school list is short when it answers a name, longer for a whole ZIP. */
const SCHOOL_LIMIT = { name: 10, zip: 40 } as const;

type SchoolRow = {
  id: string;
  name: string;
  level: string | null;
  city: string | null;
  zip: string | null;
  lat: number | null;
  lng: number | null;
};

export function projectSearchSchools(rows: SchoolRow[]): SearchSchoolDTO[] {
  return rows.flatMap((r) => {
    const at = coord(r.lat, r.lng);
    if (!at) return [];
    return [
      {
        id: r.id,
        name: r.name,
        ...(r.level ? { level: r.level } : {}),
        ...(r.city ? { city: r.city } : {}),
        ...(r.zip ? { zip: r.zip } : {}),
        ...at,
      },
    ];
  });
}

/**
 * Georgia's only, as the map's school pins are: the list holds Washington's
 * too since phase1515, and ten rows by name would be filled with those.
 */
function schoolSearch(supabase: ReturnType<typeof createUncachedAnonClient>, q: string) {
  const read = supabase
    .from('k12_schools')
    .select('id, name, level, city, zip, lat, lng')
    .eq('state', 'GA');
  return (isZipQuery(q) ? read.eq('zip', q) : read.ilike('name', `%${q}%`))
    .not('lat', 'is', null)
    .order('name', { ascending: true })
    .limit(isZipQuery(q) ? SCHOOL_LIMIT.zip : SCHOOL_LIMIT.name);
}

/** The communities a buyer may see, by name: those with a video — see the header. */
async function filmedCommunities(): Promise<FilmedCommunity[]> {
  return [...(await fetchCommunityListCards())].sort((a, b) => a.name.localeCompare(b.name));
}

/** An empty listing read, for the communities-only app (phase308). */
const NO_LISTINGS = Promise.resolve({ data: [] as ListingRow[], error: null });

/** A listing number, as FMLS writes one ("7866306"): the home by it, and nothing by address. */
function isListingNumber(q: string): boolean {
  return /^\d{6,8}$/.test(q);
}

function listingSearch(supabase: ReturnType<typeof createUncachedAnonClient>, q: string) {
  const like = `%${q}%`;
  return supabase
    .from('listings')
    .select(
      'id, slug, address, city, state, zip, price, beds, baths, sqft, cover_url, lat, lng, mls_number',
    )
    .eq('status', 'active')
    .or(
      isListingNumber(q)
        ? `mls_number.eq.${q}`
        : `address.ilike.${like},city.ilike.${like},state.ilike.${like},zip.ilike.${like},neighborhood.ilike.${like}`,
    )
    .order('created_at', { ascending: false })
    .limit(SEARCH_LIMIT);
}

function listingsInBounds(
  supabase: ReturnType<typeof createUncachedAnonClient>,
  bounds: { minLat: number; maxLat: number; minLng: number; maxLng: number },
) {
  return supabase
    .from('listings')
    .select(
      'id, slug, address, city, state, zip, price, beds, baths, sqft, cover_url, lat, lng, mls_number',
    )
    .eq('status', 'active')
    .gte('lat', bounds.minLat)
    .lte('lat', bounds.maxLat)
    .gte('lng', bounds.minLng)
    .lte('lng', bounds.maxLng)
    .order('created_at', { ascending: false })
    .limit(MAP_LISTING_LIMIT);
}

/**
 * `typed` MUST already be the sanitised output of `mobileSearchQuerySchema`.
 * `listings: false` (the communities-only app, phase308) skips the listing
 * read entirely rather than filtering its result.
 */
export async function searchEntities(
  typed: string,
  opts: {
    listings: boolean;
    /** The places with a basic card too, and metro areas (phase1554): the app that has their card asks. */
    basic?: boolean;
  } = { listings: true },
): Promise<SearchResultDTO> {
  const supabase = createUncachedAnonClient();
  const q = withoutMetro(typed);
  const zip = isZipQuery(q);
  const films = filmedCommunities();
  const [allCities, filmed, basic, areasOnShow, listingRes, schoolRes] = await Promise.all([
    zip ? Promise.resolve([] as SearchCityDTO[]) : filmedCities(),
    films,
    opts.basic ? searchBasic(createUncachedServiceClient(), q, films) : NO_BASIC,
    opts.basic && !zip ? areasOrNone(q) : [],
    opts.listings ? listingSearch(supabase, q) : NO_LISTINGS,
    schoolSearch(supabase, q),
  ]);

  if (listingRes.error)
    throw new Error(`search: listings read failed: ${listingRes.error.message}`);
  if (schoolRes.error) throw new Error(`search: schools read failed: ${schoolRes.error.message}`);

  let cities = allCities.filter((c) => namesPlace(q, { ...c, city: null }));
  // A ZIP is the community's own (`backfill-community-zip.ts`, from the
  // Census's ZIP areas), so 30024 finds Suwanee's communities exactly.
  let communities = filmed
    .filter((c) => (zip ? c.zip === q : namesPlace(q, c)))
    .slice(0, COMMUNITY_LIMIT);

  // Nothing with a film: what the words name in the whole table (phase508).
  // Only words that name nothing there are a misspelling (phase657) — a
  // community without a film, typed right, is never answered with another of
  // a like name.
  let place: SearchPlaceDTO | null = null;
  let close = false;
  // A place with a basic card is found as one with a film is, after those.
  let extra = basic;
  const none = () =>
    cities.length + communities.length + areasOnShow.length === 0 &&
    extra.city.length + extra.community.length + extra.area.length === 0;
  if (none()) {
    place = await placeOrNull(q);
    if (!zip && !place) {
      cities = fuzzyMatches(q, allCities, (c) => c.name).slice(0, FUZZY_LIMIT);
      communities = fuzzyMatches(q, filmed, (c) => c.name).slice(0, FUZZY_LIMIT);
      if (opts.basic) extra = await closeBasic(createUncachedServiceClient(), q);
      close = !none();
    }
  }

  return {
    q: typed,
    cities: [...cities, ...extra.city.map(basicCity)],
    ...(opts.basic ? { areas: [...areasOnShow, ...extra.area.map(basicArea)] } : {}),
    schools: projectSearchSchools((schoolRes.data ?? []) as SchoolRow[]),
    listings: projectSearchListings((listingRes.data ?? []) as ListingRow[]),
    communities: [...projectSearchCommunities(communities), ...extra.community.map(basicCommunity)],
    ...(place ? { place } : {}),
    ...(close ? { close } : {}),
  };
}

const NO_BASIC: BasicMatches = { community: [], city: [], area: [] };

/** Extra, as a basic card is: a failed read leaves the search without metro areas. */
async function areasOrNone(q: string): Promise<SearchAreaDTO[]> {
  try {
    return await filmedAreas(q);
  } catch (err) {
    console.warn('[mobile-search] areas read failed', err instanceof Error ? err.message : err);
    return [];
  }
}

/** Most places one misspelling may bring back; the nearest come first. */
const FUZZY_LIMIT = 8;

/** What the words named is extra: a failed read leaves the search as it was. */
async function placeOrNull(q: string): Promise<SearchPlaceDTO | null> {
  try {
    return await resolveSearchPlace(q);
  } catch (err) {
    console.warn('[mobile-search] place read failed', err instanceof Error ? err.message : err);
    return null;
  }
}

/** What one viewport read may carry. Communities reuse `COMMUNITY_LIMIT`;
 *  homes get their own ceiling because `SEARCH_LIMIT` (24) sizes a result
 *  LIST and a viewport is not a list — there are ~260 active listings in
 *  total, so in practice this is "all of them in frame". */
const MAP_LISTING_LIMIT = 100;

/**
 * The zoom-band map's viewport read (phase281): every contentful community
 * and active home whose POINT lies in the given bounds. No text, no drill —
 * the phone re-asks this on every settled pan/zoom past the city band.
 *
 * Same projections and the same content gate as `searchEntities`, so a
 * community looks identical whether it arrived by viewport or by typing.
 * Plain lat/lng range filters, deliberately: the marks draw at centroids,
 * so PostGIS adds nothing here that two btree comparisons don't.
 */
export async function mapEntities(
  bounds: {
    minLat: number;
    maxLat: number;
    minLng: number;
    maxLng: number;
  },
  opts: { listings: boolean } = { listings: true },
): Promise<Omit<SearchResultDTO, 'q' | 'cities' | 'schools'>> {
  const supabase = createUncachedAnonClient();
  const [listingRes, filmed] = await Promise.all([
    opts.listings ? listingsInBounds(supabase, bounds) : NO_LISTINGS,
    // No `boundary`: the map does not draw community shapes at any zoom —
    // see the rule in `apps/mobile/app/(tabs)/search.tsx`'s header.
    filmedCommunities(),
  ]);
  if (listingRes.error) throw new Error(`map: listings read failed: ${listingRes.error.message}`);

  const inBounds = (c: FilmedCommunity) =>
    c.lat !== null &&
    c.lng !== null &&
    c.lat >= bounds.minLat &&
    c.lat <= bounds.maxLat &&
    c.lng >= bounds.minLng &&
    c.lng <= bounds.maxLng;
  return {
    listings: projectSearchListings((listingRes.data ?? []) as ListingRow[]),
    communities: projectSearchCommunities(filmed.filter(inBounds).slice(0, COMMUNITY_LIMIT)),
  };
}

/**
 * The places with a basic card on the map (phase1566): inside a view, its
 * communities; without one, every city and metro area. A read of its own, so
 * the places with a film (`mapEntities`) never wait for it.
 */
export async function mapBasic(
  bounds?: Parameters<typeof basicInBounds>[1],
): Promise<Partial<Pick<SearchResultDTO, 'communities' | 'cities' | 'areas'>>> {
  const sb = createUncachedServiceClient();
  if (bounds) {
    const communities = await basicInBounds(sb, bounds, filmedCommunities());
    return { communities: communities.map(basicCommunity) };
  }
  const { city, area } = await basicCitiesAndAreas(sb);
  return { cities: city.map(basicCity), areas: area.map(basicArea) };
}

/** One live place on the zoomed-out map: a filmed community or a filmed city. */
export interface MapPlaceDTO {
  kind: 'community' | 'city';
  slug: string;
  name: string;
  lat: number;
  lng: number;
  /** A city's alone: what its card on the map says and shows (phase1468). */
  state?: string;
  county?: string;
  posterUrl?: string;
}

/**
 * Every live place, nationwide, as a point (phase531). Past the metro the map
 * shows where Percho has films — "缩小以后 应该能看到全美哪些地方有已经
 * activated 的 community 或者 city" — and the buyer zooms in for the rest.
 * The viewport query above cannot serve that (its bounds are capped at 2°),
 * and the set is small: the filmed communities (the same gate as
 * `mapEntities`) and the filmed cities (the same service read as
 * `filmedCities`, names and points only).
 */
export async function mapPlaces(): Promise<MapPlaceDTO[]> {
  const [filmed, films] = await Promise.all([
    filmedCommunities(),
    fetchCityFilms(createUncachedServiceClient()),
  ]);

  const places: MapPlaceDTO[] = [];
  for (const c of filmed) {
    const at = coord(c.lat, c.lng);
    if (at) places.push({ kind: 'community', slug: c.slug, name: c.name, ...at });
  }
  for (const f of films.values()) {
    const at = coord(f.place.lat, f.place.lng);
    if (!at) continue;
    places.push({
      kind: 'city',
      slug: f.slug,
      name: f.place.name,
      ...at,
      ...(f.place.state ? { state: f.place.state } : {}),
      ...(f.place.county ? { county: f.place.county } : {}),
      posterUrl: f.posterUrl,
    });
  }
  return places;
}
