/**
 * A city for the apps (phase327): which film each city card plays, and the
 * city page's content.
 *
 * Two readers. The mobile feed asks `fetchCityFilms` which geo units have a
 * film, and gives those units their `videoUrl` — a city card with no film is
 * not shown on the phone, whose deck is films only. The city page asks
 * `fetchCityDetail` for the fundamentals in `cities.profile` plus the film and
 * the credits for the photographs it is cut from.
 *
 * A city's film is its newest `ready` assembly, the rule communities follow
 * (`lib/feed/vertical-videos.ts`).
 *
 * Service role for the assemblies and the photo attributions, as in
 * `vertical-videos.ts` and `film-credits.ts`: RLS lets only admins read
 * `city_tour_assemblies` and only agents read `poi_photos`. What leaves this
 * module is a stream uid turned into a URL, and the photographers' public
 * names. The `cities` row itself is public and is read as anon.
 *
 * The film SCRIPT (`profile.film`) never leaves: it is photo ids and editing
 * notes, of no use to a reader.
 */

import { basicPlace, coverPhoto, readStills } from '@/lib/basic-cards/stills';
import { moreCommunities } from '@/lib/basic-cards/within';
import { clipPhotoIds, googleAuthorNames } from '@/lib/communities/film-credits';
import { fetchCityFilmPhotos } from '@/lib/communities/photos';
import { filmSubtitles } from '@/lib/feed/film-subtitles';
import { photoCredits } from '@/lib/feed/photo-credits';
import { type TourSegment, tourSegments } from '@/lib/feed/tour-segments';
import { streamManifestUrl, streamPosterUrl } from '@/lib/feed/vertical-videos';
import {
  type TypedClient,
  createServiceClient,
  createUncachedAnonClient,
  createUncachedServiceClient,
} from '@/lib/supabase/server';
import { cardCityProfileSchema, parseCityProfile } from '@/lib/zod/city-profile';
import type { CityDetailDTO, CityFilmCredits, CityFundamentals } from '@percho/shared/city';
import type { FilmSubtitle } from '@percho/shared/subtitles';
import { readFoundLinks } from '../communities/found-links';
import { countyForce, policeCrimeOf } from '../communities/police';
import { fetchCityReviews } from '../communities/reviews';
import { parseCommunityProfile } from '../zod/community-profile';
import { basicFundamentals, basicZip } from './basics';
import { bySection } from './chapters';
import { fetchCityFacts } from './facts';
import { cityForecast } from './forecasts';
import { fetchPriceTrend } from './home-prices';
import { cityPlace, zipPlace } from './home-values';
import {
  articleLinks,
  cityCrime,
  cityEveryday,
  cityHazards,
  cityLinks,
  citySchools,
  cityViolentCrime,
  schoolSite,
} from './links';
import { fetchCityCommunities, fetchCityPeers } from './peers';
import { cityPeople, withPeopleStat } from './population';
import { STATE_NAMES } from './state-fips';
import { readCityWork } from './work';

export interface CityFilm {
  slug: string;
  videoUrl: string;
  posterUrl: string;
  /** One per place the film shows — the card's place label. */
  segments: TourSegment[];
  /** The film's subtitles (phase990); empty when it has none. */
  subtitles: FilmSubtitle[];
  /** Who took each Google photo, on the frame (phase1067); empty when none. */
  frameCredits: FilmSubtitle[];
  /** What the card's glance is built from (`lib/feed/glance.ts`, phase378). */
  place: {
    name: string;
    state: string | null;
    county: string | null;
    lat: number | null;
    lng: number | null;
    profile: Pick<
      CityFundamentals,
      'compare' | 'education' | 'gettingAround' | 'locationNote'
    > | null;
    /** Every scored school in and around the city — the card's schools letter. */
    schools: CityDetailDTO['allSchools'];
    /** The city's own middle sale (`city_home_facts`, phase1101) — the card's price. */
    price?: CityDetailDTO['price'];
    /** How many people live there (`cityPeople`, phase1113) — the card's people figure. */
    people?: number | undefined;
  };
}

interface PhotoRow {
  id: string;
  source: string;
  attribution: unknown;
}

/**
 * Credits for the photographs a film shows, in film order, without repeats.
 *
 * Google's Places policy asks for the author's name wherever a photo is
 * displayed. A Commons file under CC BY asks for the author, the licence and a
 * link to the file; public-domain and CC0 files ask for nothing, and are
 * credited the same way because a reader cannot tell which is which.
 */
export function cityFilmCredits(
  rows: readonly PhotoRow[],
  ids: readonly string[],
): CityFilmCredits {
  const at = (id: string) => {
    const i = ids.indexOf(id);
    return i < 0 ? Number.MAX_SAFE_INTEGER : i;
  };
  const commons: CityFilmCredits['commons'] = [];
  const seen = new Set<string>();
  for (const row of [...rows].sort((a, b) => at(a.id) - at(b.id))) {
    if (row.source !== 'wikimedia_commons') continue;
    const a = row.attribution as {
      author?: unknown;
      licence?: unknown;
      source_page?: unknown;
    } | null;
    const url = typeof a?.source_page === 'string' ? a.source_page : '';
    if (!url || seen.has(url)) continue;
    seen.add(url);
    commons.push({
      author: typeof a?.author === 'string' && a.author.trim() ? a.author.trim() : 'Unknown author',
      licence: typeof a?.licence === 'string' ? a.licence : '',
      url,
    });
  }
  return { google: googleAuthorNames(rows, ids), commons };
}

type AssemblyRow = {
  city_id: string;
  cf_stream_uid: string | null;
  /** The same film without its end card (phase678); null on older cuts. */
  body_stream_uid?: string | null;
  ordered_clips?: unknown;
  /** `narration.cues`, the subtitles of what was said (phase990), read alone. */
  cues?: unknown;
};

/**
 * The cut without the end card — every city's film ends on the page after it
 * (phase714; for all since phase807), drawn where the card was. Null for a cut
 * that has no such copy.
 */
function bodyUid(row: AssemblyRow): string | null {
  return row.body_stream_uid ?? null;
}

/** Fewer homes sold in two years have no middle: one sale stood as Lovejoy's. As in `sold-line.ts`. */
const MIN_SALES = 5;

/**
 * Each city's middle sale (phase1101), by city id. Service role: the table
 * has no policies. Empty, never thrown, when it cannot be read — the card and
 * the page then print the census figure as before.
 */
export async function cityPriceById(
  supabase: TypedClient,
  /** One city's alone; every city's without. */
  cityId?: string,
): Promise<Map<string, NonNullable<CityDetailDTO['price']>>> {
  const read = supabase.from('city_home_facts').select('city_id, sales, price');
  const { data, error } = await (cityId ? read.eq('city_id', cityId) : read);
  if (error) {
    console.warn('[city] prices unavailable', error);
    return new Map();
  }
  return new Map(
    (data ?? []).flatMap((r) => {
      const mid = (r.price as { mid?: unknown } | null)?.mid;
      return typeof mid === 'number' && r.sales >= MIN_SALES
        ? [[r.city_id, { mid, sales: r.sales }] as const]
        : [];
    }),
  );
}

/**
 * The census row of a city's comparison with the state, named as one
 * (phase1101): beside the card's and the Cost sheet's "median price" —
 * what homes sold for — it is what owners said their home was worth.
 */
function censusNamed(fundamentals: CityFundamentals): CityFundamentals {
  return {
    ...fundamentals,
    compare: {
      ...fundamentals.compare,
      rows: fundamentals.compare.rows.map((r) =>
        /^median home value/i.test(r.label) && !/census/i.test(r.label)
          ? { ...r, label: r.label.replace(/^median home value/i, 'Median home value (Census)') }
          : r,
      ),
    },
  };
}

/** Geo-unit id → the film of the city that unit is. Never throws: a film is an enhancement. */
export async function fetchCityFilms(
  /** Route handlers pass an uncached client, so a re-cut film reaches the phone (phase312). */
  supabase: TypedClient = createServiceClient(),
  /** One city's alone, by its geo unit (phase1129); every city's without. */
  unitId?: string,
  /** False: without the films' segments, subtitles and credits (phase1593). */
  words = true,
): Promise<Map<string, CityFilm>> {
  const films = new Map<string, CityFilm>();
  const active = supabase
    .from('cities')
    // Of the profile and the page's data, only what `place` below is made of (phase1590).
    .select(
      'id, slug, geo_unit_id, name, state, county, lat, lng, compare:profile->compare, education:profile->education, gettingAround:profile->gettingAround, locationNote:profile->locationNote, schools:page_data->schools, schoolSites:page_data->places->schoolSites',
    )
    .eq('status', 'active')
    .not('geo_unit_id', 'is', null);
  // Each city's newest ready cut and no other (phase1590): every ready one was
  // read with its shot list, 392 on 2026-12-31 for 88 cities.
  const cuts = supabase
    .from('city_cuts_in_use')
    .select(
      words
        ? 'city_id, cf_stream_uid, body_stream_uid, ordered_clips, cues'
        : 'city_id, cf_stream_uid, body_stream_uid',
    );
  const [cities, assemblies, prices] = await Promise.all([
    unitId ? active.eq('geo_unit_id', unitId) : active,
    unitId ? cuts.eq('geo_unit_id', unitId) : cuts,
    cityPriceById(supabase),
  ]);
  if (cities.error || assemblies.error) {
    console.warn('[city] films unavailable', cities.error ?? assemblies.error);
    return films;
  }
  const newest = new Map(
    ((assemblies.data ?? []) as unknown as AssemblyRow[]).map((r) => [r.city_id, r]),
  );
  for (const city of cities.data ?? []) {
    const film = newest.get(city.id);
    if (!film?.cf_stream_uid || !city.geo_unit_id) continue;
    // The card plays the body cut where it draws its own last page, and its
    // place labels are measured on that cut.
    const body = bodyUid(film);
    const cut = tourSegments(film.ordered_clips, undefined, body !== null);
    films.set(city.geo_unit_id, {
      slug: city.slug,
      videoUrl: streamManifestUrl(body ?? film.cf_stream_uid),
      posterUrl: streamPosterUrl(film.cf_stream_uid),
      // The community card's place label reads these; a city's shots are
      // named for the place they show (`lib/cities/film.ts`).
      segments: cut.map(({ name, endFraction }) => ({ name, endFraction })),
      subtitles: filmSubtitles(film.cues, film.ordered_clips, body !== null),
      frameCredits: photoCredits(film.ordered_clips, body !== null),
      place: {
        name: city.name,
        state: city.state,
        county: city.county,
        lat: city.lat,
        lng: city.lng,
        profile: cardCityProfileSchema.safeParse(city).data ?? null,
        schools: citySchools(city.slug, {
          schools: city.schools,
          places: { schoolSites: city.schoolSites },
        }),
        ...(prices.has(city.id) ? { price: prices.get(city.id) } : {}),
        people: cityPeople(city.slug)?.people,
      },
    });
  }
  return films;
}

/**
 * The city page, or null when there is no such active city or it has no profile yet.
 *
 * Both reads are uncached (phase312's trap, again): through Next's fetch cache
 * this page kept the profile it first read, and when the profile's schema grew
 * a field the stale copy no longer parsed — the page answered 404 for a city
 * whose row was fine (2026-11-15).
 */
/**
 * A month of holding the typical home in the city, read off one of the city's
 * own community profiles rather than computed a second time.
 *
 * `profile-build.ts` prices it from the city's Zillow value and the county's
 * tax and utility figures, so every computed profile in a city carries the
 * same block, named for the city ("a month to hold the typical Cumming
 * home"). A researched profile may be drawn for a ZIP instead; those are
 * passed over by checking the block is the city's.
 */
async function cityHolding(
  anon: ReturnType<typeof createUncachedAnonClient>,
  cityName: string,
): Promise<CityDetailDTO['holding'] | undefined> {
  const { data, error } = await anon
    .from('communities')
    .select('profile')
    .eq('city', cityName)
    .eq('status', 'active')
    .not('profile', 'is', null)
    .order('id')
    .limit(8);
  if (error) throw new Error(`holding read failed: ${error.message}`);
  for (const row of data ?? []) {
    const value = parseCommunityProfile(row.profile)?.homeValue;
    if (value?.holding && value.area === cityName) return value.holding;
  }
  return undefined;
}

/** What the city's county taxes a home at, in percent; nothing where no sourced rate is kept. */
async function countyTax(
  anon: ReturnType<typeof createUncachedAnonClient>,
  city: { state: string; county: string | null },
): Promise<number | undefined> {
  if (!city.county) return undefined;
  const { data, error } = await anon
    .from('area_metrics')
    .select('value')
    .eq('area_kind', 'county')
    .eq('state', city.state)
    .eq('area_name', city.county)
    .eq('metric', 'property_tax_rate_pct')
    .eq('estimated', false)
    .maybeSingle();
  if (error) throw new Error(`property tax read failed: ${error.message}`);
  return data?.value;
}

export async function fetchCityDetail(
  slug: string,
  /** A city whose first film is not on show yet too, for the pipeline alone (phase1218). */
  opts: {
    offShow?: boolean;
    /** A city with no film, by its basic card, for the app and the page of a shared link (phase1554). */
    basic?: boolean;
  } = {},
): Promise<CityDetailDTO | null> {
  const anon = createUncachedAnonClient();
  const read = async (offShow: boolean) => {
    const { data, error } = await (offShow ? createUncachedServiceClient() : anon)
      .from('cities')
      .select('id, slug, name, state, county, geo_unit_id, lat, lng, website, profile, page_data')
      .eq('slug', slug)
      .in('status', offShow ? ['active', 'inactive'] : ['active'])
      .maybeSingle();
    if (error) throw new Error(`city read failed: ${error.message}`);
    return data;
  };
  const onShow = await read(opts.offShow ?? false);
  const researched = parseCityProfile(onShow?.profile);
  // A city with a basic card is found in Search, so its page opens, on show or
  // not: its sections are those that have something to say (phase1554).
  const basic =
    !researched && opts.basic
      ? await basicPlace(createUncachedServiceClient(), 'city', slug)
      : null;
  const city = onShow ?? (basic ? await read(true) : null);
  const profile =
    researched ?? (basic ? { ...basicFundamentals(city?.page_data), film: undefined } : null);
  if (!city || !profile) return null;

  // Everything but the script. Typed as the shared shape, so a profile field
  // the apps do not know about fails here rather than on a phone.
  const { film: _film, ...fundamentals } = profile;
  const named = censusNamed(fundamentals);
  // The card's people figure, on the page too (phase1113).
  const shared: CityFundamentals = {
    ...named,
    stats: withPeopleStat(named.stats, cityPeople(city.slug, city.page_data)),
    // The state is named on other sections too ("among Georgia public schools"),
    // and a place too small for the Census has no comparison to name it (Tate).
    compare: {
      ...named.compare,
      against: named.compare.against || (STATE_NAMES[city.state] ?? city.state),
    },
  };

  // None of these reads needs another's answer but `peers`, which waits for
  // the prices alone: they start before the film's and run beside it
  // (phase1552). One after another they were most of the page's time.
  const service = createUncachedServiceClient();
  const pricing = cityPriceById(service);
  const reading = Promise.all([
    pricing,
    // Every city's price, for where this one stands among its area's (phase1551).
    fetchCityPeers(service, city, pricing).catch((err) => {
      console.warn('[city] peers unavailable', err);
      return {};
    }),
    fetchCityCommunities(service, city)
      .then(async (communities) => {
        // A city with no film has few filmed communities, or none: the rest of its row.
        const more = basic ? await moreCommunities(service, city, communities) : undefined;
        return {
          ...(communities ? { communities } : {}),
          ...(more?.length ? { moreCommunities: more } : {}),
        };
      })
      .catch((err) => {
        console.warn('[city] communities unavailable', err);
        return {};
      }),
    // Read with the anon client on purpose: RLS hands it approved rows only.
    fetchCityReviews(anon, city.id).catch((err) => {
      console.warn('[city] reviews unavailable', err);
      return null;
    }),
    cityHolding(anon, city.name).catch((err) => {
      console.warn('[city] holding cost unavailable', err);
      return undefined;
    }),
    countyTax(anon, city).catch((err) => {
      console.warn('[city] property tax unavailable', err);
      return undefined;
    }),
    fetchCityFacts(service, city.id).catch((err) => {
      console.warn('[city] facts unavailable', err);
      return undefined;
    }),
    readFoundLinks(service, city).catch((err) => {
      console.warn('[city] found links unavailable', err);
      return {};
    }),
    fetchPriceTrend(service, [
      cityPlace(city.name, city.state),
      // Zillow has no line for a few cities: their ZIP's, by its name (phase1686).
      ...basicZip(city.page_data).map(zipPlace),
    ]),
  ]);

  let video: { videoUrl: string; posterUrl: string } | undefined;
  let poster: string | undefined;
  let bodyCut: Pick<CityDetailDTO, 'bodyVideoUrl' | 'bodyTourSegments'> = {};
  let segments: CityDetailDTO['tourSegments'] = [];
  let subtitles: CityDetailDTO['subtitles'] = [];
  let frameCredits: CityDetailDTO['frameCredits'] = [];
  let credits: CityFilmCredits = { google: [], commons: [] };
  let stills: CityDetailDTO['photos'] = [];
  try {
    // A film the owner has not put on show is no part of a basic card's page.
    const { data: assembly } = basic
      ? { data: null }
      : await service
          .from('city_tour_assemblies')
          .select('city_id, cf_stream_uid, body_stream_uid, ordered_clips, cues:narration->cues')
          .eq('city_id', city.id)
          .eq('status', 'ready')
          .not('cf_stream_uid', 'is', null)
          .order('created_at', { ascending: false })
          .limit(1)
          .maybeSingle();
    const row = assembly as AssemblyRow | null;
    if (row?.cf_stream_uid) {
      video = {
        videoUrl: streamManifestUrl(row.cf_stream_uid),
        posterUrl: streamPosterUrl(row.cf_stream_uid),
      };
      const pageSegments = (body: boolean): CityDetailDTO['tourSegments'] =>
        bySection(tourSegments(row.ordered_clips, undefined, body)).map(
          ({ name, endFraction, bucket, bucketLabel }) => ({
            name,
            endFraction,
            ...(bucket ? { bucket } : {}),
            ...(bucketLabel ? { bucketLabel } : {}),
          }),
        );
      segments = pageSegments(false);
      const body = bodyUid(row);
      // Percho's films carry no end card, so the whole cut and the body are one length.
      subtitles = filmSubtitles(row.cues, row.ordered_clips, body !== null);
      frameCredits = photoCredits(row.ordered_clips, body !== null);
      if (body) {
        bodyCut = { bodyVideoUrl: streamManifestUrl(body), bodyTourSegments: pageSegments(true) };
      }
      const ids = clipPhotoIds(row.ordered_clips);
      if (ids.length > 0) {
        const { data: photos } = await service
          .from('poi_photos')
          .select('id, source, attribution')
          .in('id', ids);
        credits = cityFilmCredits((photos ?? []) as PhotoRow[], ids);
      }
      stills = await fetchCityFilmPhotos(row.ordered_clips);
    } else {
      // No film: the cover of its basic card.
      const card = (await readStills(service, 'city', [city.id])).get(city.id) ?? [];
      stills = coverPhoto(card);
      if (card[0]) poster = card[0].url;
    }
  } catch (err) {
    // The page is worth showing without its film; a credit line must not take it down.
    console.warn('[city] film unavailable', err);
  }

  const [prices, among, communities, reviews, holding, propertyTaxPct, facts, found, priceTrend] =
    await reading;
  const price = prices.get(city.id);
  const forecast = cityForecast(city.county);
  const hazards = cityHazards(city.slug, city.page_data);
  const crime = cityCrime(city.slug);
  const violentCrime = cityViolentCrime(city.slug) ?? policeCrimeOf(countyForce(city.page_data));
  const work = readCityWork(city.page_data);
  const allSchools = citySchools(city.slug, city.page_data);
  const everyday = cityEveryday(city.slug, city.page_data);
  return {
    id: city.id,
    ...(price ? { price } : {}),
    ...(priceTrend ? { priceTrend } : {}),
    slug: city.slug,
    name: city.name,
    state: city.state,
    ...(city.county ? { county: city.county } : {}),
    ...(city.geo_unit_id ? { geoUnitId: city.geo_unit_id } : {}),
    ...(video ?? (poster ? { posterUrl: poster } : {})),
    tourSegments: segments,
    ...(subtitles && subtitles.length > 0 ? { subtitles } : {}),
    ...(frameCredits && frameCredits.length > 0 ? { frameCredits } : {}),
    ...bodyCut,
    ...(stills && stills.length > 0 ? { photos: stills } : {}),
    ...shared,
    // What the page draws from beside the profile; the map's licence asks to be named.
    sources: [
      ...shared.sources,
      ...(priceTrend?.area ? [{ name: 'Zillow Home Value Index' }] : []),
      ...(everyday || shared.gettingAround.length > 0
        ? [{ name: 'OpenStreetMap', url: 'https://www.openstreetmap.org/copyright' }]
        : []),
    ],
    education: {
      ...shared.education,
      schools: shared.education.schools.map((s) => {
        const site = schoolSite(city.slug, s.name, city.page_data);
        return site ? { ...s, site } : s;
      }),
    },
    credits,
    ...(facts ? { facts } : {}),
    ...(crime ? { crime } : {}),
    ...(violentCrime ? { violentCrime } : {}),
    ...(hazards ? { hazards } : {}),
    ...(everyday ? { everyday } : {}),
    ...(reviews ? { reviews } : {}),
    ...(forecast ? { forecast } : {}),
    ...(holding ? { holding } : {}),
    ...(propertyTaxPct ? { propertyTaxPct } : {}),
    ...(allSchools ? { allSchools } : {}),
    ...among,
    ...communities,
    ...(work ? { work } : {}),
    links: [
      ...cityLinks(
        {
          name: city.name,
          state: city.state,
          county: city.county,
          lat: city.lat,
          lng: city.lng,
          website: city.website,
        },
        found,
      ),
      ...articleLinks(shared),
    ],
  };
}
