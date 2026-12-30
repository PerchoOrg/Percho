import { publicCoverImageUrl } from '@/lib/communities/cover';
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

/**
 * The cities of the metro area this city is in, each with its middle sale,
 * lowest first. A city is in an area as on the area's own page: its county is
 * one of the area's (`areaCitySlugs`). Undefined where the city is in no area
 * that has its counties, has no figure itself, or stands among too few. PURE.
 */
export function peersOf(
  city: PeerCity,
  areas: ReadonlyArray<{ name: string; states: readonly string[]; counties: readonly string[] }>,
  cities: readonly PeerCity[],
  prices: ReadonlyMap<string, { mid: number }>,
): CityDetailDTO['peers'] | undefined {
  const inArea = (c: PeerCity, a: (typeof areas)[number]) =>
    c.county !== null &&
    a.states.includes(c.state) &&
    (a.counties.includes(`${c.county} County`) ||
      a.counties.includes(`${c.county} County, ${c.state}`));
  const area = areas.find((a) => inArea(city, a));
  if (!area || !prices.has(city.id)) return undefined;
  const priced = cities.flatMap((c) => {
    const price = prices.get(c.id);
    return price && inArea(c, area) ? [{ name: c.name, mid: price.mid }] : [];
  });
  if (priced.length < PEERS_AT_LEAST) return undefined;
  return { area: area.name, cities: priced.sort((a, b) => a.mid - b.mid) };
}

export async function fetchCityPeers(
  service: Service,
  city: PeerCity,
  /** Still being read: the two reads here do not wait for it. */
  pricing: Promise<ReadonlyMap<string, { mid: number }>>,
): Promise<CityDetailDTO['peers'] | undefined> {
  const [areas, cities, prices] = await Promise.all([
    service.from('metro_areas').select('name, states, page_data').eq('status', 'active'),
    service.from('cities').select('id, name, state, county').eq('status', 'active'),
    pricing,
  ]);
  if (areas.error || cities.error) {
    console.warn('[city] peers unavailable', areas.error ?? cities.error);
    return undefined;
  }
  return peersOf(
    city,
    (areas.data ?? []).flatMap((a) => {
      const counties = readAreaCard(a.page_data)?.counties;
      return counties ? [{ name: a.name, states: a.states, counties }] : [];
    }),
    cities.data ?? [],
    prices,
  );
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

export async function fetchCityCommunities(
  service: Service,
  city: { name: string; state: string },
): Promise<CityDetailDTO['communities'] | undefined> {
  const { data, error } = await service
    .from('communities')
    .select(
      'slug, name, cover_storage_path, priceRange:profile->priceRange, cityPrice:profile->cityPrice, tour_assemblies!inner(id)',
    )
    .eq('city', city.name)
    .eq('state', city.state)
    .eq('status', 'active')
    .not('cover_storage_path', 'is', null)
    .eq('tour_assemblies.status', 'ready')
    .not('tour_assemblies.cf_stream_uid', 'is', null)
    .is('tour_assemblies.agent_film_id', null);
  if (error) {
    console.warn('[city] communities unavailable', error);
    return undefined;
  }
  return communitiesOf((data ?? []) as unknown as FilmedRow[]);
}
