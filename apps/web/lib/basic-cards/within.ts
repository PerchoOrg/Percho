/**
 * The communities of a city that have a basic card: the deck its card opens
 * (phase1554) and, on the page of a city with no film, the row they fill after
 * the filmed ones (phase1686).
 *
 * Service role: the view and the photographs are closed to everyone else.
 */
import type { TypedClient } from '@/lib/supabase/server';
import type { CityDetailDTO } from '@percho/shared/city';
import { communityPrice } from '@percho/shared/community-profile';
import { withSold } from './card';
import { oneACommunity } from './found';
import { readSold, readStills } from './stills';

/** Most communities one city's deck holds: those with the most sales. */
const DECK = 20;

/** The communities of a city that have a basic card, the most sales first, each community once. */
export async function basicWithin(
  sb: TypedClient,
  city: { name: string; state: string },
  /** Those of the city listed already, by name. */
  taken: readonly string[] = [],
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
    taken.map((name) => ({ name, city: city.name, lat: null, lng: null })),
  )
    .slice(0, DECK)
    .map((r) => r.id);
}

/** The row's own length (`lib/cities/peers.ts`). */
const ROW = 12;

/** What follows a city's filmed communities in its row, until it is full; nothing where they fill it. */
export async function moreCommunities(
  sb: TypedClient,
  city: { name: string; state: string },
  filmed: CityDetailDTO['communities'],
): Promise<CityDetailDTO['moreCommunities']> {
  const room = ROW - (filmed?.rows.length ?? 0);
  if (room <= 0) return undefined;
  const ids = await basicWithin(sb, city, filmed?.rows.map((r) => r.name) ?? []);
  if (ids.length === 0) return undefined;
  const [rows, sold, stills] = await Promise.all([
    sb.from('communities').select('id, slug, name').in('id', ids),
    readSold(sb, ids),
    readStills(sb, 'community', ids),
  ]);
  if (rows.error) throw new Error(`communities of a city: ${rows.error.message}`);
  const byId = new Map(rows.data.map((r) => [r.id, r]));
  const shown = new Set<string>();
  const more = ids.flatMap((id) => {
    const r = byId.get(id);
    const photo = stills.get(id)?.[0]?.url;
    // One community by two names has one photograph ("Everton" in Peachtree City).
    if (!r || !photo || shown.has(photo)) return [];
    shown.add(photo);
    const profile = withSold(null, sold.get(id) ?? null, r.name);
    const price = profile ? communityPrice(profile) : null;
    return [{ slug: r.slug, name: r.name, photo, ...(price ? { mid: price.mid } : {}) }];
  });
  return more.slice(0, room);
}
