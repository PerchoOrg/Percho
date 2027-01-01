import { publicCoverImageUrl } from '@/lib/communities/cover';
import { playingCuts, streamPosterSmallUrl } from '@/lib/feed/vertical-videos';
import type { createUncachedServiceClient } from '@/lib/supabase/server';
/**
 * Two things a city's page shows that are about other places (phase1551):
 * where its price stands among the cities of its metro area, and its own
 * communities that have a film. Both are read when the page is asked for and
 * neither may fail it: a read that goes wrong leaves its section off.
 */
import type { CityDetailDTO } from '@percho/shared/city';
import { communityPrice } from '@percho/shared/community-profile';
import { readAreaCard } from './area-figures';

type Service = ReturnType<typeof createUncachedServiceClient>;

/** Fewer cities than this is no line to stand on. */
const PEERS_AT_LEAST = 5;

/** How many communities the page's row shows; the count says how many there are. */
const COMMUNITIES_SHOWN = 12;

interface PeerCity {
  id: string;
  name: string;
  state: string;
  county: string | null;
}

interface PeerArea {
  name: string;
  states: readonly string[];
  counties: readonly string[];
}

/** As on the area's own page: the city's county is one of the area's (`areaCitySlugs`). */
const inArea = (c: PeerCity, a: PeerArea) =>
  c.county !== null &&
  a.states.includes(c.state) &&
  (a.counties.includes(`${c.county} County`) ||
    a.counties.includes(`${c.county} County, ${c.state}`));

/** The metro area a city is in; undefined where it is in none of these. PURE. */
export const areaOfCity = <A extends PeerArea>(city: PeerCity, areas: readonly A[]) =>
  areas.find((a) => inArea(city, a));

/**
 * The cities of the metro area this city is in, each with its middle sale,
 * lowest first. Undefined where the city is in no area that has its counties,
 * has no figure itself, or stands among too few. PURE.
 */
export function peersOf(
  city: PeerCity,
  areas: readonly PeerArea[],
  cities: readonly PeerCity[],
  prices: ReadonlyMap<string, { mid: number }>,
): CityDetailDTO['peers'] | undefined {
  const area = areaOfCity(city, areas);
  if (!area || !prices.has(city.id)) return undefined;
  const priced = cities.flatMap((c) => {
    const price = prices.get(c.id);
    return price && inArea(c, area) ? [{ name: c.name, mid: price.mid }] : [];
  });
  if (priced.length < PEERS_AT_LEAST) return undefined;
  return { area: area.name, cities: priced.sort((a, b) => a.mid - b.mid) };
}

const AREA_CUTS = 'metro_area_tour_assemblies';

/** Its peers, and the area itself, whose page the city's leads up to (phase1612). */
export async function fetchCityPeers(
  service: Service,
  city: PeerCity,
  /** Still being read: the two reads here do not wait for it. */
  pricing: Promise<ReadonlyMap<string, { mid: number }>>,
): Promise<Pick<CityDetailDTO, 'area' | 'peers'>> {
  const [areas, cities, prices] = await Promise.all([
    service
      .from('metro_areas')
      .select(`slug, name, states, page_data, ${AREA_CUTS}(cf_stream_uid)`)
      .eq('status', 'active')
      .eq(`${AREA_CUTS}.status`, 'ready')
      .not(`${AREA_CUTS}.cf_stream_uid`, 'is', null)
      .order('created_at', { referencedTable: AREA_CUTS, ascending: false })
      .limit(1, { referencedTable: AREA_CUTS }),
    service.from('cities').select('id, name, state, county').eq('status', 'active'),
    pricing,
  ]);
  if (areas.error || cities.error) {
    console.warn('[city] peers unavailable', areas.error ?? cities.error);
    return {};
  }
  const known = (areas.data ?? []).flatMap((a) => {
    const counties = readAreaCard(a.page_data)?.counties;
    const uid = a.metro_area_tour_assemblies[0]?.cf_stream_uid;
    const page = {
      slug: a.slug,
      name: a.name,
      ...(uid ? { photo: streamPosterSmallUrl(uid) } : {}),
    };
    return counties ? [{ name: a.name, states: a.states, counties, page }] : [];
  });
  const area = areaOfCity(city, known);
  const peers = peersOf(city, known, cities.data ?? [], prices);
  return {
    ...(area ? { area: area.page } : {}),
    ...(peers ? { peers } : {}),
  };
}

interface FilmedRow {
  slug: string;
  name: string;
  cover_storage_path: string | null;
  priceRange: unknown;
  cityPrice: unknown;
}

/**
 * The page's row of communities from the city's filmed ones: those whose
 * price is their own sales first, the most sales first, so the row leads with
 * the places most buyers ask after. PURE.
 */
export function communitiesOf(
  rows: readonly FilmedRow[],
): CityDetailDTO['communities'] | undefined {
  type Span = { basis?: string; mid?: number; count?: number };
  const seen = new Set<string>();
  const all = rows.flatMap((r) => {
    if (!r.cover_storage_path || seen.has(r.slug)) return [];
    seen.add(r.slug);
    const range = (r.priceRange ?? undefined) as Span | undefined;
    const own = range?.basis === 'sold' && typeof range.mid === 'number';
    const price = communityPrice({
      ...(own ? { priceRange: range as never } : {}),
      ...(r.cityPrice ? { cityPrice: r.cityPrice as never } : {}),
    });
    return [
      {
        slug: r.slug,
        name: r.name,
        photo: publicCoverImageUrl(r.cover_storage_path),
        ...(price ? { mid: price.mid } : {}),
        sales: own ? (range?.count ?? 0) : -1,
      },
    ];
  });
  if (all.length === 0) return undefined;
  return {
    count: all.length,
    rows: all
      .sort((a, b) => b.sales - a.sales || a.name.localeCompare(b.name))
      .slice(0, COMMUNITIES_SHOWN)
      .map(({ sales: _sales, ...row }) => row),
  };
}

/** The filmed communities of a city, as the feed has them: by Percho's film, or by an agent's that is on. */
export async function fetchCityCommunities(
  service: Service,
  city: { name: string; state: string },
): Promise<CityDetailDTO['communities'] | undefined> {
  const [{ data, error }, spotlights] = await Promise.all([
    service
      .from('communities')
      .select(
        'slug, name, cover_storage_path, priceRange:profile->priceRange, cityPrice:profile->cityPrice, tour_assemblies!inner(id, agent_film_id)',
      )
      .eq('city', city.name)
      .eq('state', city.state)
      .eq('status', 'active')
      .not('cover_storage_path', 'is', null)
      .eq('tour_assemblies.status', 'ready')
      .not('tour_assemblies.cf_stream_uid', 'is', null),
    service.from('agent_films').select('id, active, status, assembly_id'),
  ]);
  if (error) {
    console.warn('[city] communities unavailable', error);
    return undefined;
  }
  const playing = playingCuts(spotlights.data ?? []);
  const filmed = (data ?? []).filter((c) =>
    c.tour_assemblies.some((t) => !t.agent_film_id || playing.get(t.agent_film_id) === t.id),
  );
  return communitiesOf(filmed as unknown as FilmedRow[]);
}
