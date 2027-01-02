/**
 * The basic cards as the app asks for them (phase1554): a place with no film
 * on show, in the pool shape a film's card comes in, with one photograph where
 * the film would be. Which places have one is `basic_card_places`; what a
 * card says is `card.ts`; the photographs are found by
 * `scripts/admin/basic-card-photos.ts`, and which is the cover is `coverFirst`.
 *
 * Never part of the feed's own pool: owner 2026-12-30, 「暂时不进feed」. A card
 * is reached from Search, a link or another place's card.
 *
 * Service role throughout: a place with no film is often not `active` yet, and
 * the view and the photographs are closed to everyone else. What leaves here
 * is what the card shows.
 */
import { areaUnitId } from '@/lib/cities/area-detail';
import { areaFigureCells, readAreaCard } from '@/lib/cities/area-figures';
import { basicFundamentals } from '@/lib/cities/basics';
import { cityPriceById } from '@/lib/cities/detail';
import { citySchools } from '@/lib/cities/links';
import { areaOfCity } from '@/lib/cities/peers';
import { cityPeople, limitsPeople } from '@/lib/cities/population';
import { type PoolCommunityDTO, fetchHomesForSale } from '@/lib/feed/community-pool';
import type { GeoUnitDTO } from '@/lib/feed/geo-units';
import { cityGlance, communityGlance } from '@/lib/feed/glance';
import { cityUnitId } from '@/lib/feed/pool-focus';
import type { TypedClient } from '@/lib/supabase/server';
import { parseCommunityProfile } from '@/lib/zod/community-profile';
import { coverCard, withSold } from './card';
import { type BasicLevel, basicPlace, readSold, readStills } from './stills';
import { basicWithin } from './within';

/** A card with no film: a film's card with its cover in `stills` where the film would be. */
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
    const cover = stills.get(id)?.[0];
    if (!r || !cover) return [];
    const profile = withSold(parseCommunityProfile(r.profile), sold.get(id) ?? null, r.name);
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
        heroUrl: cover.url,
        ...(unit ? { geoUnitId: unit } : {}),
        ...(glance ? { glance } : {}),
        ...(profile?.homeFacts ? { homeFacts: profile.homeFacts } : {}),
        ...(profile?.priceRange ? { priceRange: profile.priceRange } : {}),
        ...(forSale ? { homesForSale: forSale } : {}),
        ...coverCard(cover),
      },
    ];
  });
}

async function cityCard(sb: TypedClient, id: string): Promise<BasicUnit | null> {
  const [row, stills, prices, areas] = await Promise.all([
    sb
      .from('cities')
      .select('id, slug, name, state, county, lat, lng, page_data')
      .eq('id', id)
      .single(),
    readStills(sb, 'city', [id]),
    cityPriceById(sb, id),
    sb.from('metro_areas').select('name, states, page_data').eq('status', 'active'),
  ]);
  if (row.error) throw new Error(`basic city: ${row.error.message}`);
  const c = row.data;
  const cover = stills.get(id)?.[0];
  if (!cover || c.lat === null || c.lng === null) return null;
  const within = await basicWithin(sb, c);
  const area = areaOfCity(
    c,
    (areas.data ?? []).map((a) => ({
      ...a,
      counties: readAreaCard(a.page_data)?.counties ?? [],
    })),
  );
  // What its page says of it (phase1686), so the card has the four figures too.
  const profile = basicFundamentals(c.page_data);
  const glance = cityGlance({
    ...c,
    profile,
    schools: citySchools(c.slug, c.page_data),
    price: prices.get(id),
    people: cityPeople(c.slug, c.page_data)?.people ?? limitsPeople(profile.stats, c.name),
  });
  return {
    id: `city:${c.slug}`,
    level: 'city',
    name: c.name,
    state: c.state,
    centroid: { lat: c.lat, lng: c.lng },
    heroUrl: cover.url,
    citySlug: c.slug,
    ...(area ? { areaName: area.name } : {}),
    ...(glance ? { glance } : {}),
    communityCount: within.length,
    sampleCommunityNames: [],
    stats: {},
    ...(within.length > 0 ? { basicCommunities: within.length } : {}),
    ...coverCard(cover),
  };
}

async function areaCard(sb: TypedClient, id: string): Promise<BasicUnit | null> {
  const [row, stills] = await Promise.all([
    sb.from('metro_areas').select('slug, name, state, lat, lng, page_data').eq('id', id).single(),
    readStills(sb, 'area', [id]),
  ]);
  if (row.error) throw new Error(`basic area: ${row.error.message}`);
  const a = row.data;
  const cover = stills.get(id)?.[0];
  if (!cover || a.lat === null || a.lng === null) return null;
  const card = readAreaCard(a.page_data);
  return {
    id: areaUnitId(a.slug),
    level: 'area',
    name: a.name,
    state: a.state,
    centroid: { lat: a.lat, lng: a.lng },
    heroUrl: cover.url,
    areaSlug: a.slug,
    glance: {
      place: { lead: a.name, rest: '' },
      cells: card ? areaFigureCells(card).map(({ source: _source, ...cell }) => cell) : [],
    },
    communityCount: 0,
    sampleCommunityNames: [],
    stats: {},
    ...coverCard(cover),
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
  const ids = await basicWithin(sb, data);
  return { ...NO_BASIC, communities: ids.length > 0 ? await communityCards(sb, ids) : [] };
}
