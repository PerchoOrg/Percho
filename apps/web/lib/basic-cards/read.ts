/**
 * The basic cards as the app asks for them (phase1553): a place with no film
 * on show, in the pool shape a film's card comes in, and the photographs its
 * Explore page opens on. Which places have one is `basic_card_places`; what a
 * card says is `card.ts`; the photographs are chosen by
 * `scripts/admin/basic-card-photos.ts`.
 *
 * Never part of the feed's own pool: owner 2026-12-30, 「暂时不进feed」. A card
 * is reached from Search, a link or another place's card.
 *
 * Service role throughout: a place with no film is often not `active` yet, and
 * the view and the photographs are closed to everyone else. What leaves here
 * is what the card shows.
 */
import { areaFactGroups, areaUnitId } from '@/lib/cities/area-detail';
import { areaFigureCells, readAreaCard } from '@/lib/cities/area-figures';
import { cityPriceById } from '@/lib/cities/detail';
import { fetchCityFacts } from '@/lib/cities/facts';
import { cityPeople, peopleShort } from '@/lib/cities/population';
import { readFactsOf } from '@/lib/communities/facts-store';
import { type PoolCommunityDTO, fetchHomesForSale } from '@/lib/feed/community-pool';
import type { GeoUnitDTO } from '@/lib/feed/geo-units';
import { cityGlance, communityGlance } from '@/lib/feed/glance';
import { cityUnitId } from '@/lib/feed/pool-focus';
import type { TypedClient } from '@/lib/supabase/server';
import { parseCommunityProfile } from '@/lib/zod/community-profile';
import { NO_FUNDAMENTALS, areaSizeLine, communityLines, timedStills, withSold } from './card';
import { oneACommunity } from './found';
import { type BasicLevel, basicPlace, readSold, readStills } from './stills';

/** A card of photographs: a film's card with `stills` where its film would be. */
export type BasicCommunity = PoolCommunityDTO & { stills: string[] };
export type BasicUnit = GeoUnitDTO & {
  stills: string[];
  /** How many communities with a basic card a city has: its "Communities" button. */
  basicCommunities?: number;
};
export interface BasicPool {
  geoUnits: BasicUnit[];
  communities: BasicCommunity[];
  areas: BasicUnit[];
}
export const NO_BASIC: BasicPool = { geoUnits: [], communities: [], areas: [] };

async function communityCards(sb: TypedClient, ids: readonly string[]): Promise<BasicCommunity[]> {
  const [rows, sold, stills, homes] = await Promise.all([
    sb
      .from('communities')
      .select('id, slug, name, city, state, county, lat, lng, profile')
      .in('id', [...ids]),
    readSold(sb, ids),
    readStills(sb, 'community', ids),
    fetchHomesForSale([...ids]),
  ]);
  if (rows.error) throw new Error(`basic communities: ${rows.error.message}`);
  const byId = new Map(rows.data.map((r) => [r.id, r]));
  return ids.flatMap((id) => {
    const r = byId.get(id);
    const shown = stills.get(id) ?? [];
    const [first] = shown;
    if (!r || !first) return [];
    const profile = withSold(parseCommunityProfile(r.profile), sold.get(id) ?? null);
    // A row whose city was never filled in still says where it is.
    const city = r.city ?? (r.county ? `${r.county} County` : '');
    const state = r.state ?? 'GA';
    const glance = communityGlance({ ...r, city, state, profile });
    const unit = cityUnitId(r.city, r.state);
    const forSale = homes.get(id);
    return [
      {
        id,
        slug: r.slug,
        name: r.name,
        city,
        state,
        ...(r.county ? { county: r.county } : {}),
        ...(r.lat !== null && r.lng !== null ? { lat: r.lat, lng: r.lng } : {}),
        heroUrl: first.url,
        ...(unit ? { geoUnitId: unit } : {}),
        ...(glance ? { glance } : {}),
        ...(profile?.homeFacts ? { homeFacts: profile.homeFacts } : {}),
        ...(profile?.priceRange ? { priceRange: profile.priceRange } : {}),
        ...(forSale ? { homesForSale: forSale } : {}),
        ...timedStills(shown, communityLines(profile ?? {})),
      },
    ];
  });
}

/** Most communities one city's deck holds: those with the most sales. */
const DECK = 20;

/** The communities of a city that have a basic card, the most sales first, each community once. */
async function communitiesOf(
  sb: TypedClient,
  city: { name: string; state: string },
): Promise<string[]> {
  const { data, error } = await sb
    .from('basic_card_places')
    .select('place_id, name, city, lat, lng')
    .eq('level', 'community')
    .eq('city', city.name)
    .eq('state', city.state)
    .order('size', { ascending: false, nullsFirst: false })
    .limit(DECK * 3);
  if (error) throw new Error(`basic card places: ${error.message}`);
  return oneACommunity(
    (data ?? []).flatMap((r) =>
      r.place_id && r.name ? [{ ...r, id: r.place_id, name: r.name }] : [],
    ),
    [],
  )
    .slice(0, DECK)
    .map((r) => r.id);
}

async function cityCard(sb: TypedClient, id: string): Promise<BasicUnit | null> {
  const [row, stills, facts, prices] = await Promise.all([
    sb.from('cities').select('slug, name, state, county, lat, lng').eq('id', id).single(),
    readStills(sb, 'city', [id]),
    fetchCityFacts(sb, id),
    cityPriceById(sb, id),
  ]);
  if (row.error) throw new Error(`basic city: ${row.error.message}`);
  const c = row.data;
  const shown = stills.get(id) ?? [];
  const [first] = shown;
  if (!first || c.lat === null || c.lng === null) return null;
  const within = await communitiesOf(sb, c);
  const glance = cityGlance({
    ...c,
    profile: NO_FUNDAMENTALS,
    price: prices.get(id),
    people: cityPeople(c.slug)?.people,
  });
  return {
    id: `city:${c.slug}`,
    level: 'city',
    name: c.name,
    state: c.state,
    centroid: { lat: c.lat, lng: c.lng },
    heroUrl: first.url,
    citySlug: c.slug,
    ...(glance ? { glance } : {}),
    communityCount: within.length,
    sampleCommunityNames: [],
    stats: {},
    ...(within.length > 0 ? { basicCommunities: within.length } : {}),
    ...timedStills(
      shown,
      (facts?.good ?? []).map((f) => f.line),
    ),
  };
}

async function areaCard(sb: TypedClient, id: string): Promise<BasicUnit | null> {
  const [row, stills, facts] = await Promise.all([
    sb
      .from('metro_areas')
      .select('slug, name, state, lat, lng, population, population_rank, page_data')
      .eq('id', id)
      .single(),
    readStills(sb, 'area', [id]),
    readFactsOf(sb, 'area', id).then(areaFactGroups),
  ]);
  if (row.error) throw new Error(`basic area: ${row.error.message}`);
  const a = row.data;
  const shown = stills.get(id) ?? [];
  const [first] = shown;
  if (!first || a.lat === null || a.lng === null) return null;
  const card = readAreaCard(a.page_data);
  return {
    id: areaUnitId(a.slug),
    level: 'area',
    name: a.name,
    state: a.state,
    centroid: { lat: a.lat, lng: a.lng },
    heroUrl: first.url,
    areaSlug: a.slug,
    glance: {
      place: { lead: a.name, rest: '' },
      cells: card ? areaFigureCells(card).map(({ source: _source, ...cell }) => cell) : [],
    },
    communityCount: 0,
    sampleCommunityNames: [],
    stats: {},
    ...timedStills(shown, [
      ...(a.population ? [areaSizeLine(peopleShort(a.population), a.population_rank)] : []),
      // One from each group first: the photographs are few.
      ...facts.flatMap((g) => g.good.slice(0, 1).map((f) => f.line)),
    ]),
  };
}

/** One place's basic card, as a pool holding it alone; empty for a place that has none. */
export async function fetchBasicCard(
  sb: TypedClient,
  level: BasicLevel,
  slug: string,
): Promise<BasicPool> {
  const id = await basicPlace(sb, level, slug);
  if (!id) return NO_BASIC;
  if (level === 'community') return { ...NO_BASIC, communities: await communityCards(sb, [id]) };
  const unit = await (level === 'city' ? cityCard(sb, id) : areaCard(sb, id));
  if (!unit) return NO_BASIC;
  return level === 'city' ? { ...NO_BASIC, geoUnits: [unit] } : { ...NO_BASIC, areas: [unit] };
}

/** A city's communities that have a basic card: the deck its card's "Communities" opens. */
export async function fetchBasicWithin(sb: TypedClient, citySlug: string): Promise<BasicPool> {
  const { data, error } = await sb
    .from('cities')
    .select('name, state')
    .eq('slug', citySlug)
    .maybeSingle();
  if (error) throw new Error(`basic city: ${error.message}`);
  if (!data) return NO_BASIC;
  const ids = await communitiesOf(sb, data);
  return { ...NO_BASIC, communities: ids.length > 0 ? await communityCards(sb, ids) : [] };
}
