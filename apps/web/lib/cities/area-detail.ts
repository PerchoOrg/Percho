/**
 * A metro area for the apps (phase1461): its card in the feed and its page.
 *
 * Two readers, as a city has (`detail.ts`). The mobile feed asks
 * `fetchAreaUnits` for the areas on show, each a geo unit of level "area" sent
 * in the pool's `areas` field. The area's page asks `fetchAreaDetail` for the
 * film, the card's four figures with who says each, the area's Facts in their
 * eight groups and its parts as research divides it — and, as a city's page
 * has them (phase1467), what each figure opens, the film's photographs, the
 * centre for the map, its links and its approved reviews.
 *
 * An area is on show when its row is `active` (`putOnShow` makes it so with
 * its first film), it has a ready cut — the newest, as a city's — and its
 * card's figures are stored (`area-figures.ts`). Without the figures there is
 * no card: they are what the card says.
 *
 * Service role for the cuts, the runs and the facts: none of the three tables
 * has a policy. What leaves this module is a stream uid turned into a URL, the
 * photographers' public names, the facts in plain words that the page prints
 * and the parts' names. The `metro_areas` row is public while active and is
 * read as anon.
 */
import { basicPlace, coverPhoto, readStills } from '@/lib/basic-cards/stills';
import { publicCoverImageUrl } from '@/lib/communities/cover';
import { type AnyFactRow, newestAnswer, readFactsOf } from '@/lib/communities/facts-store';
import { fetchCityFilmPhotos } from '@/lib/communities/photos';
import { headOf } from '@/lib/communities/plain-facts';
import { fetchAreaReviews } from '@/lib/communities/reviews';
import { usSpelling } from '@/lib/communities/us-spelling';
import { filmSubtitles } from '@/lib/feed/film-subtitles';
import type { GeoUnitDTO } from '@/lib/feed/geo-units';
import { cityCardPrice } from '@/lib/feed/glance';
import { photoCredits } from '@/lib/feed/photo-credits';
import { type TourSegment, tourSegments } from '@/lib/feed/tour-segments';
import { streamManifestUrl, streamPosterUrl } from '@/lib/feed/vertical-videos';
import { haversineMiles } from '@/lib/geo/distance';
import { photoSizedUrl } from '@/lib/photos/sizes';
import {
  type TypedClient,
  createUncachedAnonClient,
  createUncachedServiceClient,
} from '@/lib/supabase/server';
import { cityProfileSchema } from '@/lib/zod/city-profile';
import {
  AREA_FACT_GROUPS,
  type AreaCityCard,
  type AreaDetailDTO,
  type AreaFactGroup,
  type AreaPart,
} from '@percho/shared/area';
import type { FilmSubtitle } from '@percho/shared/subtitles';
import { readAreaCosts } from './area-costs';
import { readAreaCrime } from './area-crime';
import {
  type AreaCardFigures,
  areaFigureCells,
  areaFigureDetail,
  readAreaCard,
} from './area-figures';
import { areaLinks } from './area-links';
import { type AreaPart as ResearchedPart, parseAreaResearch } from './area-research';
import { type PlacedCity, cityNamed, partRows } from './area-rows';
import { cityPriceById } from './detail';
import { fetchPriceTrend } from './home-prices';
import { areaPlace } from './home-values';
import { areaViolentCrime } from './links';
import { readAreaWork } from './work';

/** The feed's id for an area: what a save of its card is keyed on. */
export const areaUnitId = (slug: string) => `area:${slug}`;

interface CutRow {
  metro_area_id: string;
  run_id: string;
  cf_stream_uid: string | null;
  /** The same film without its end card; null on a cut that has no such copy. */
  body_stream_uid: string | null;
  ordered_clips: unknown;
  /** `narration.cues`, the subtitles of what was said, read alone. */
  cues: unknown;
}
const FILM_COLUMNS = 'metro_area_id, run_id, cf_stream_uid, body_stream_uid';
const CUT_COLUMNS = `${FILM_COLUMNS}, ordered_clips, cues:narration->cues` as const;

interface AreaFilm {
  videoUrl: string;
  posterUrl: string;
  segments: TourSegment[];
  subtitles: FilmSubtitle[];
  frameCredits: FilmSubtitle[];
}

/**
 * A cut as the card and the page play it: the body where there is one, and
 * the place labels, subtitles and credits measured on that cut — as a city's
 * card does (`fetchCityFilms`). Null for a cut with no video. PURE.
 */
export function areaFilm(cut: CutRow): AreaFilm | null {
  if (!cut.cf_stream_uid) return null;
  const body = cut.body_stream_uid !== null;
  return {
    videoUrl: streamManifestUrl(cut.body_stream_uid ?? cut.cf_stream_uid),
    posterUrl: streamPosterUrl(cut.cf_stream_uid),
    segments: tourSegments(cut.ordered_clips, undefined, body).map(({ name, endFraction }) => ({
      name,
      endFraction,
    })),
    subtitles: filmSubtitles(cut.cues, cut.ordered_clips, body),
    frameCredits: photoCredits(cut.ordered_clips, body),
  };
}

/** A city's row, as much of it as says whether it is in an area. */
interface AreaCityRow {
  slug: string;
  state: string;
  county: string | null;
  lat: number | null;
  lng: number | null;
}
const CITY_COLUMNS = 'slug, state, county, lat, lng';

/**
 * The area's cities that have a page on Percho, nearest its centre first
 * (phase1523): those in one of its counties, the Census Bureau's list of them.
 * Not the cities its parts name — research names the ones a mover hears of,
 * and Suwanee, Dunwoody and Sammamish were not among them. A county's name
 * carries its state only in an area of several states ("Bergen County, NJ").
 * None until the counties' names are stored (`pnpm area:figures`). PURE.
 */
export function areaCitySlugs(
  area: { states: readonly string[]; lat: number | null; lng: number | null },
  counties: readonly string[] | undefined,
  cities: readonly AreaCityRow[],
): string[] {
  const names = new Set(counties);
  const { lat, lng } = area;
  if (lat === null || lng === null) return [];
  return cities
    .flatMap((c) => {
      if (c.county === null || c.lat === null || c.lng === null) return [];
      if (!area.states.includes(c.state)) return [];
      const county = `${c.county} County`;
      if (!names.has(county) && !names.has(`${county}, ${c.state}`)) return [];
      return [{ slug: c.slug, miles: haversineMiles({ lat, lng }, { lat: c.lat, lng: c.lng }) }];
    })
    .sort((a, b) => a.miles - b.miles)
    .map((c) => c.slug);
}

/**
 * An area as a unit of the feed. It has `areaSlug` and never `citySlug`, and
 * its line is its name alone: an area is in no county, and is often in more
 * than one state. No communities are counted for it — the card's figures are
 * the area's own. Null without a centre: a unit has one. PURE.
 */
export function areaUnit(
  area: {
    slug: string;
    name: string;
    state: string;
    census_name?: string | null;
    lat: number | null;
    lng: number | null;
  },
  film: AreaFilm,
  card: AreaCardFigures,
  citySlugs: readonly string[],
): GeoUnitDTO | null {
  if (area.lat === null || area.lng === null) return null;
  return {
    id: areaUnitId(area.slug),
    level: 'area',
    name: area.name,
    state: area.state,
    centroid: { lat: area.lat, lng: area.lng },
    heroUrl: film.posterUrl,
    videoUrl: film.videoUrl,
    areaSlug: area.slug,
    ...(citySlugs.length > 0 ? { citySlugs: [...citySlugs] } : {}),
    ...(area.census_name ? { also: area.census_name } : {}),
    ...(film.segments.length > 0 ? { tourSegments: film.segments } : {}),
    ...(film.subtitles.length > 0 ? { subtitles: film.subtitles } : {}),
    ...(film.frameCredits.length > 0 ? { frameCredits: film.frameCredits } : {}),
    glance: {
      place: { lead: area.name, rest: '' },
      cells: areaFigureCells(card).map(({ source: _source, ...cell }) => cell),
    },
    communityCount: 0,
    sampleCommunityNames: [],
    stats: {},
  };
}

/**
 * Whether areas not yet on show are served too: only on a developer's own
 * machine (`AREAS_OFF_SHOW=1` and never in production), so that a card and a
 * page can be looked at in a simulator before the owner puts an area on show.
 */
export const areasOffShow = () =>
  process.env.NODE_ENV !== 'production' && process.env.AREAS_OFF_SHOW === '1';

/** The areas on show, as units of the feed. Never throws: an area's card is an addition to the feed. */
export async function fetchAreaUnits(
  /** Route handlers pass an uncached client, so a new film or figure reaches the phone. */
  supabase: TypedClient,
  /** False: without the films' segments, subtitles and credits (phase1593). */
  words = true,
): Promise<GeoUnitDTO[]> {
  const shown = areasOffShow() ? ['active', 'inactive'] : ['active'];
  const [areas, cuts, cities] = await Promise.all([
    supabase
      .from('metro_areas')
      .select('id, slug, name, state, states, census_name, lat, lng, page_data')
      .in('status', shown)
      .order('name'),
    supabase
      .from('metro_area_tour_assemblies')
      .select(`${words ? CUT_COLUMNS : FILM_COLUMNS}, metro_areas!inner(status)`)
      .eq('status', 'ready')
      .in('metro_areas.status', shown)
      .not('cf_stream_uid', 'is', null)
      .order('created_at', { ascending: false })
      .order('updated_at', { ascending: false }),
    supabase.from('cities').select(CITY_COLUMNS).eq('status', 'active'),
  ]);
  if (areas.error || cuts.error) {
    console.warn('[area] units unavailable', areas.error ?? cuts.error);
    return [];
  }
  // The card is worth dealing without the way to its cities.
  if (cities.error) console.warn('[area] cities unavailable', cities.error);
  // The newest by its date; of cuts with one date, the one made last.
  const newest = new Map<string, CutRow>();
  for (const row of (cuts.data ?? []) as unknown as CutRow[]) {
    if (!newest.has(row.metro_area_id)) newest.set(row.metro_area_id, row);
  }
  return (areas.data ?? []).flatMap((area) => {
    const cut = newest.get(area.id);
    const film = cut ? areaFilm(cut) : null;
    const card = readAreaCard(area.page_data);
    const unit =
      film && card
        ? areaUnit(area, film, card, areaCitySlugs(area, card.counties, cities.data ?? []))
        : null;
    return unit ? [unit] : [];
  });
}

/**
 * What the area's page prints of its newest answer, in the page's groups and
 * only the groups that have a fact: the facts in plain words that are in a
 * group, not left off the page and not marked by a reviewer — the rule the
 * film's writer is given them by (`areaPageFacts`). A fact's side is the one
 * its plain words were given, where they were given one. PURE.
 */
export function areaFactGroups(rows: readonly AnyFactRow[]): AreaFactGroup[] {
  const shown = newestAnswer(rows)
    .filter((r) => r.topic && r.left_out === null && !r.dropped_at && r.plain_line && r.plain_why)
    .sort((a, b) => a.place - b.place);
  return AREA_FACT_GROUPS.flatMap(({ topic }) => {
    const of = (side: 'good' | 'watch') =>
      shown
        .filter((r) => r.topic === topic && (r.plain_side ?? r.side) === side)
        .map((r) => ({
          line: usSpelling(r.plain_line as string),
          why: usSpelling(r.plain_why as string),
          source: r.source,
          ...headOf(r),
        }));
    const good = of('good');
    const watch = of('watch');
    return good.length + watch.length > 0 ? [{ topic, good, watch }] : [];
  });
}

/**
 * The area's parts as its page prints them. A city is given a `slug` only
 * where Percho has a page for it: an active city of that name in one of the
 * area's states — the area's own state first, where two states have one. PURE.
 */
export function areaParts(
  parts: readonly ResearchedPart[],
  area: { state: string; states: readonly string[] },
  cities: ReadonlyArray<{ slug: string; name: string; state: string }>,
  /** By city slug: its middle sale and its cover, where it has them (phase1551). */
  of: {
    mid?: ReadonlyMap<string, number>;
    photo?: ReadonlyMap<string, string>;
  } = {},
): AreaPart[] {
  return parts.map((p) => {
    const named = p.cities.map((name) => {
      const slug = cityNamed(name, area, cities)?.slug;
      const mid = slug ? of.mid?.get(slug) : undefined;
      return { name, ...(slug ? { slug } : {}), ...(mid ? { mid } : {}) };
    });
    // The part's picture is its first city's that has one.
    const photo = named.map((c) => (c.slug ? of.photo?.get(c.slug) : undefined)).find((u) => u);
    return { name: p.name, knownFor: p.known_for, cities: named, ...(photo ? { photo } : {}) };
  });
}

/** The parts in the research of the run a cut was made from; none when it cannot be read. */
async function researchedParts(service: TypedClient, runId: string): Promise<ResearchedPart[]> {
  const { data, error } = await service
    .from('metro_area_tour_runs')
    .select('area:step_results->agent_research->agents->gemini_a->parsed->area')
    .eq('id', runId)
    .maybeSingle();
  if (error) throw new Error(`research read failed: ${error.message}`);
  return parseAreaResearch((data as { area?: unknown } | null)?.area).parts;
}

/** A city of an area as its page reads it: an active one, with a film. */
interface FilmedCity extends PlacedCity {
  id: string;
  geo_unit_id: string | null;
}

interface PartCities {
  /** By city slug: its middle sale and its cover, for an app from before the rows. */
  mid: Map<string, number>;
  photo: Map<string, string>;
  /** By city slug: what its place in a row shows. */
  cards: Map<string, AreaCityCard>;
}

/**
 * What the parts' cities are shown with (phase1551, 1578): each one's price as
 * its card prints it, and its picture — the film's first photograph, or a
 * basic card's cover. The photograph and not a frame of the film: Redmond's
 * opens with a figure written over it. Never throws: a part without them is
 * the part as research names it.
 */
async function partCities(
  service: ReturnType<typeof createUncachedServiceClient>,
  filmed: readonly FilmedCity[],
  basics: ReadonlyArray<PlacedCity & { id: string }>,
): Promise<PartCities> {
  const out: PartCities = { mid: new Map(), photo: new Map(), cards: new Map() };
  if (filmed.length + basics.length === 0) return out;
  try {
    const ids = filmed.map((c) => c.id);
    const units = filmed.flatMap((c) => (c.geo_unit_id ? [c.geo_unit_id] : []));
    const [prices, heroes, films, stills] = await Promise.all([
      cityPriceById(service),
      service.from('city_geo_units').select('id, hero_storage_path').in('id', units),
      service
        .from('city_tour_assemblies')
        .select('city_id, cf_stream_uid, opening:ordered_clips->0->>photo_id')
        .in('city_id', ids)
        .eq('status', 'ready')
        .not('cf_stream_uid', 'is', null)
        .order('created_at', { ascending: false }),
      readStills(
        service,
        'city',
        basics.map((c) => c.id),
      ),
    ]);
    const film = new Map<string, { uid: string; opening: string | null }>();
    for (const f of films.data ?? []) {
      if (f.cf_stream_uid && !film.has(f.city_id)) {
        film.set(f.city_id, { uid: f.cf_stream_uid, opening: f.opening });
      }
    }
    // A city whose sales are not counted has the census figure on its card.
    const unpriced = ids.filter((id) => !prices.has(id));
    const [pictures, census] = await Promise.all([
      service
        .from('poi_photos')
        .select('id, storage_path, enhanced_path, enhanced_at')
        .in(
          'id',
          [...film.values()].flatMap((f) => (f.opening ? [f.opening] : [])),
        ),
      unpriced.length > 0
        ? service.from('cities').select('id, compare:profile->compare').in('id', unpriced)
        : null,
    ]);
    const picture = new Map(
      (pictures.data ?? []).flatMap((p) => {
        const path = p.enhanced_path ?? p.storage_path;
        const at = p.enhanced_path ? p.enhanced_at : null;
        return path ? [[p.id, photoSizedUrl(path, 'square', at)] as const] : [];
      }),
    );
    const compare = new Map(
      (census?.data ?? []).map((c) => [
        c.id,
        cityProfileSchema.shape.compare.safeParse(c.compare).data ?? null,
      ]),
    );
    const hero = new Map((heroes.data ?? []).map((u) => [u.id, u.hero_storage_path]));
    const card = (city: PlacedCity & { id: string }, photo: string | undefined) => {
      const price = cityCardPrice(prices.get(city.id), compare.get(city.id) ?? null);
      out.cards.set(city.slug, {
        slug: city.slug,
        name: city.name,
        ...(photo ? { photo } : {}),
        ...(price ? { price } : {}),
      });
    };
    for (const c of filmed) {
      const price = prices.get(c.id);
      if (price) out.mid.set(c.slug, price.mid);
      const path = c.geo_unit_id ? hero.get(c.geo_unit_id) : null;
      const its = film.get(c.id);
      const poster = its ? streamPosterUrl(its.uid) : undefined;
      const cover = path ? publicCoverImageUrl(path) : poster;
      if (cover) out.photo.set(c.slug, cover);
      card(c, (its?.opening ? picture.get(its.opening) : undefined) ?? poster);
    }
    for (const c of basics) card(c, stills.get(c.id)?.[0]?.thumbUrl);
  } catch (err) {
    console.warn('[area] part cities unavailable', err);
  }
  return out;
}

/** The cities with a basic card in these states; none when they cannot be read. */
async function basicCities(
  service: ReturnType<typeof createUncachedServiceClient>,
  states: readonly string[],
): Promise<Array<PlacedCity & { id: string }>> {
  const { data, error } = await service
    .from('basic_card_places')
    .select('place_id, slug, name, state, county, lat, lng')
    .eq('level', 'city')
    .in('state', states);
  if (error) {
    console.warn('[area] basic cities unavailable', error);
    return [];
  }
  return data.flatMap(({ place_id: id, slug, name, state, county, lat, lng }) =>
    id && slug && name && state ? [{ id, slug, name, state, county, lat, lng }] : [],
  );
}

/**
 * The area's page, or null when there is no such area on show.
 *
 * Every read is uncached, as the city page's are: a figure fetched again, a
 * fact a reviewer marked or a new cut is on the page with the next read.
 */
export async function fetchAreaDetail(
  slug: string,
  /** An area whose first film is not on show yet too, for checking it before it is. */
  opts: {
    offShow?: boolean;
    /** An area with no film, by its basic card, for the app and the page of a shared link (phase1554). */
    basic?: boolean;
  } = {},
): Promise<AreaDetailDTO | null> {
  const anon = createUncachedAnonClient();
  const service = createUncachedServiceClient();
  const read = async (offShow: boolean) => {
    const { data, error } = await (offShow ? service : anon)
      .from('metro_areas')
      .select('id, slug, name, state, states, lat, lng, website, page_data')
      .eq('slug', slug)
      .in('status', offShow ? ['active', 'inactive'] : ['active'])
      .maybeSingle();
    if (error) throw new Error(`area read failed: ${error.message}`);
    return data;
  };
  const onShow = await read(opts.offShow ?? false);
  // An area with a basic card is found in Search, so its page opens (phase1554).
  const basic = !onShow && opts.basic ? await basicPlace(service, 'area', slug) : null;
  const area = onShow ?? (basic ? await read(true) : null);
  if (!area) return null;

  const states = area.states.length > 0 ? area.states : [area.state];
  const activeCities = anon
    .from('cities')
    .select('id, slug, name, state, county, lat, lng, geo_unit_id')
    .eq('status', 'active')
    .in('state', states)
    .then((read) => read);
  // An area with no film has no parts, and asks for no city's basic card.
  const cityBasics = basic ? Promise.resolve([]) : basicCities(service, states);

  // None of these needs the film's reads or each other's, so they run beside
  // them, as a city's do (phase1552).
  const reading = Promise.all([
    readFactsOf(service, 'area', area.id)
      .then(areaFactGroups)
      .catch((err) => {
        console.warn('[area] facts unavailable', err);
        return [] as AreaFactGroup[];
      }),
    // Read with the anon client on purpose, as a city's are: RLS hands it
    // approved rows only. An area not on show has no reviews to read.
    fetchAreaReviews(anon, area.id).catch((err) => {
      console.warn('[area] reviews unavailable', err);
      return null;
    }),
    activeCities,
    fetchPriceTrend(service, [areaPlace(area.slug)]),
  ]);
  const card = readAreaCard(area.page_data);

  let film: AreaFilm | null = null;
  let parts: AreaPart[] = [];
  let photos: NonNullable<AreaDetailDTO['photos']> = [];
  let poster: string | undefined;
  try {
    if (basic) {
      const card = (await readStills(service, 'area', [basic])).get(basic) ?? [];
      photos = coverPhoto(card);
      poster = card[0]?.url;
      // No film to have been written from parts: the ones asked for alone (`pnpm area:parts`).
      const kept = parseAreaResearch({
        parts: (area.page_data as { parts?: unknown }).parts,
      }).parts;
      parts = areaParts(kept, area, (await activeCities).data ?? []);
    }
    // A film the owner has not put on show is no part of a basic card's page.
    const { data: cut } = basic
      ? { data: null }
      : await service
          .from('metro_area_tour_assemblies')
          .select(CUT_COLUMNS)
          .eq('metro_area_id', area.id)
          .eq('status', 'ready')
          .not('cf_stream_uid', 'is', null)
          .order('created_at', { ascending: false })
          // Off-air cuts all carry one date (`OFF_AIR_AT`): of those, the one made last.
          .order('updated_at', { ascending: false })
          .limit(1)
          .maybeSingle();
    const row = cut as unknown as CutRow | null;
    film = row ? areaFilm(row) : null;
    // An area's film is cut from the same photographs table as a city's, so
    // its stills are read the same way. Never throws.
    if (row && film) photos = await fetchCityFilmPhotos(row.ordered_clips);
    if (row) {
      // The parts the film itself was written from, so the page and the film name the same ones.
      const researched = await researchedParts(service, row.run_id);
      const [{ data: cities }, basics] = await Promise.all([activeCities, cityBasics]);
      const filmed = cities ?? [];
      const bySlug = new Map(filmed.map((c) => [c.slug, c]));
      const rows = partRows<FilmedCity | (PlacedCity & { id: string })>(
        researched.map((p) =>
          p.cities.flatMap((name) => cityNamed(name, area, [...filmed, ...basics]) ?? []),
        ),
        areaCitySlugs(area, card?.counties, filmed).flatMap((slug) => bySlug.get(slug) ?? []),
      );
      const inRows = new Set(rows.flat().map((c) => c.slug));
      const shown = await partCities(
        service,
        filmed.filter((c) => inRows.has(c.slug)),
        basics.filter((c) => inRows.has(c.slug)),
      );
      parts = areaParts(researched, area, filmed, shown).map((part, i) => ({
        ...part,
        cards: (rows[i] ?? []).flatMap((c) => shown.cards.get(c.slug) ?? []),
      }));
    }
  } catch (err) {
    // The page is worth showing without its film or its parts.
    console.warn('[area] film unavailable', err);
  }

  const [facts, reviews, { data: cities, error: citiesError }, priceTrend] = await reading;
  const detail = card ? areaFigureDetail(card) : undefined;
  const work = readAreaWork(area.page_data);
  const costs = readAreaCosts(area.page_data);
  if (citiesError) console.warn('[area] cities unavailable', citiesError);
  const citySlugs = areaCitySlugs(area, card?.counties, cities ?? []);
  const crime = areaViolentCrime(citySlugs) ?? readAreaCrime(area.page_data);
  const links = areaLinks(
    area,
    facts.flatMap((g) => [...g.good, ...g.watch].map((f) => f.source)),
  );
  return {
    id: area.id,
    slug: area.slug,
    name: area.name,
    state: area.state,
    geoUnitId: areaUnitId(area.slug),
    ...(film
      ? { videoUrl: film.videoUrl, posterUrl: film.posterUrl }
      : poster
        ? { posterUrl: poster }
        : {}),
    tourSegments: (film?.segments ?? []).map(({ name, endFraction }) => ({ name, endFraction })),
    ...(film && film.subtitles.length > 0 ? { subtitles: film.subtitles } : {}),
    ...(film && film.frameCredits.length > 0 ? { frameCredits: film.frameCredits } : {}),
    figures: card ? areaFigureCells(card) : [],
    facts,
    parts,
    ...(citySlugs.length > 0 ? { citySlugs } : {}),
    ...(detail ? { detail } : {}),
    ...(work ? { work } : {}),
    ...(crime ? { crime } : {}),
    ...(photos.length > 0 ? { photos } : {}),
    ...(area.lat !== null && area.lng !== null ? { center: { lat: area.lat, lng: area.lng } } : {}),
    ...(links.length > 0 ? { links } : {}),
    ...(reviews ? { reviews } : {}),
    ...(costs ? { costs } : {}),
    ...(priceTrend ? { priceTrend } : {}),
  };
}
