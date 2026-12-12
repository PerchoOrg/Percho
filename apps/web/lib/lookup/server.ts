import { cityUnitId } from '@/lib/feed/pool-focus';
/**
 * Which community a home is in (phase977) — the reads behind
 * `/api/mobile/lookup`. Owner, 2026-12-12, on `/demos/address-lookup-v2`:
 * 「1a … 开始」, 「buyer 搜索房子地址要有支持」, and of a community with no film
 * 「没片子就用附近的替代 然后给request/spotlight选项和搜不到一致」.
 *
 *   words or a link → an address (`@percho/shared/lookup`) → a house's point
 *   (`./geocode.ts`) → `match_community` (inside a boundary, or within 250 m
 *   of one) → that community's card when it is filmed; the filmed
 *   communities nearest the house and the city's film, to stand in when it
 *   is not.
 *
 * Nothing is said about the house itself beyond what the feed carries for an
 * Active FMLS home there — price, rooms, the listing brokerage — and no model
 * reads it (FMLS licence §3.7).
 */
import { loadCatalogue } from '@/lib/feed/ranked/catalogue';
import {
  type PickHome,
  type PickTile,
  activeHomes,
  communityTiles,
  filmedCities,
} from '@/lib/picks/server';
import { createUncachedServiceClient } from '@/lib/supabase/server';
import { lookupInput } from '@percho/shared/lookup';
import { type FeedHome, fetchFeedHome } from './fmls-home';
import { geocodeAddress } from './geocode';
import { nearest, sameHouse } from './rules';

/** Every filmed community, as the agent's picks see them. */
const AGENT_STAGE = 4;
/** Filmed communities offered in place of one without a film. */
const NEARBY = 3;

export type LookupResult = {
  q: string;
  /** The address was read out of a portal link. */
  fromLink: boolean;
  /** Null when the words were not an address or no house was found there. */
  address: { line: string; place: string; lat: number; lng: number } | null;
  /** The community the house is in; null when it is in none we know. */
  community: {
    id: string;
    slug: string;
    name: string;
    city: string;
    state: string;
    filmed: boolean;
  } | null;
  /** Its card, when it has a film. */
  card: PickTile | null;
  /** The house itself, when it is an Active home in `listings` there (it has a page in the app). */
  home: PickHome | null;
  /**
   * The house itself from the FMLS feed, live, wherever it is (phase981) —
   * also for a home outside every filmed community. A separate field so the
   * app released before it, which reads `home` as a `listings` row, is not
   * handed a home it cannot open.
   */
  forSale: FeedHome | null;
  /** Active homes on the feed in that community, the house included. */
  homesHere: number;
  /** The filmed communities nearest the house, nearest first. */
  nearby: (PickTile & { miles: number })[];
  /** The film of the city the house is in, when there is one. */
  city: PickTile | null;
};

const NOTHING: Omit<LookupResult, 'q' | 'fromLink'> = {
  address: null,
  community: null,
  card: null,
  home: null,
  forSale: null,
  homesHere: 0,
  nearby: [],
  city: null,
};

export async function lookupHome(q: string, opts: { listings: boolean }): Promise<LookupResult> {
  const input = lookupInput(q);
  if (!input) return { q, fromLink: false, ...NOTHING };
  const house = await geocodeAddress(input.address);
  if (!house) return { q, fromLink: input.fromLink, ...NOTHING };
  const at = { lat: house.lat, lng: house.lng };

  const db = createUncachedServiceClient();
  const [{ data: matched, error }, catalogue] = await Promise.all([
    db.rpc('match_community', { p_lat: at.lat, p_lng: at.lng }),
    loadCatalogue({ stage: AGENT_STAGE, homes: false }),
  ]);
  if (error) throw new Error(`match_community: ${error.message}`);
  const m = matched?.[0] ?? null;
  const filmed = m ? catalogue.communities.some((c) => c.id === m.community_id) : false;

  const close = nearest(catalogue.communities, at, NEARBY, m?.community_id);
  const unit = m ? cityUnitId(m.city, m.state) : cityUnitId(house.locality, house.state);
  const [cards, nearbyTiles, cities, homes, forSale] = await Promise.all([
    filmed && m ? communityTiles([m.community_id]) : Promise.resolve([]),
    communityTiles(close.map((c) => c.place.id)),
    filmedCities(),
    opts.listings && filmed && m ? activeHomes([m.community_id]) : Promise.resolve([]),
    // The feed failing leaves the house out, never the answer.
    opts.listings
      ? fetchFeedHome(house).catch((err: unknown) => {
          console.warn(`[lookup] feed: ${err instanceof Error ? err.message : String(err)}`);
          return null;
        })
      : Promise.resolve(null),
  ]);
  const milesOf = new Map(close.map((c) => [c.place.id, Math.round(c.miles * 10) / 10]));

  return {
    q,
    fromLink: input.fromLink,
    address: { line: house.line, place: house.place, ...at },
    community: m
      ? { id: m.community_id, slug: m.slug, name: m.name, city: m.city, state: m.state, filmed }
      : null,
    card: cards[0] ?? null,
    home: homes.find((h) => sameHouse(h.address, house.line)) ?? null,
    forSale,
    homesHere: homes.length,
    nearby: nearbyTiles.map((t) => ({ ...t, miles: milesOf.get(t.id) ?? 0 })),
    city: cities.find((c) => c.id === unit) ?? null,
  };
}

/** One opened lookup, kept so the unfilmed communities asked about can be filmed next. */
export async function keepLookup(
  r: LookupResult,
  source: 'agent' | 'search',
  userId: string | null,
): Promise<void> {
  const { error } = await createUncachedServiceClient()
    .from('address_lookups')
    .insert({
      source,
      user_id: userId,
      q: r.q,
      from_link: r.fromLink,
      address: r.address ? `${r.address.line}, ${r.address.place}` : null,
      lat: r.address?.lat ?? null,
      lng: r.address?.lng ?? null,
      community_id: r.community?.id ?? null,
      filmed: r.community?.filmed ?? false,
    });
  if (error) console.warn(`[lookup] keep failed: ${error.message}`);
}
