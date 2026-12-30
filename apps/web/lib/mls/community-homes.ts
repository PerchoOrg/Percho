/**
 * The homes for sale in a filmed community, as Percho listings (phase783).
 *
 * Owner, 2026-12-07: 「现在把fmls 的listing全面接入communities」, then 「现场动 /
 * 只做有片子的小区」. Every Active home the feed files under a community with
 * a film becomes a listing on that community — which homes are a community's
 * is `rowsByCommunity` in `lib/fmls-stats/facts.ts`, the rules its price
 * range is read by. No film is rendered and no photo is copied: the app draws
 * the gallery itself (the home card's photo strip), from the feed's own URLs,
 * with a track chosen here playing under it.
 *
 * FMLS photos go through no model (licence §3.7): the gallery is the listing
 * agent's order and the music is chosen from the price and the year built.
 *
 * Pure — no Supabase, no network. The I/O is
 * `scripts/admin/refresh-fmls-listings.ts`.
 */

// Relative, not `@/`: the admin scripts import this file outside Next's alias.
import { type BgmCandidate, paletteForListing, pricePercentile, selectBgm } from '../bgm/select';
import type { RemotePhoto } from '../listings/remote-photos';
import type { BridgeListingRow } from './listing-refresh';

/**
 * The gallery to store: the feed's photos in the listing agent's order, each
 * with its pixel size where `sizes` has measured that URL.
 */
export function galleryFromMedia(
  media: BridgeListingRow['Media'],
  sizes: ReadonlyMap<string, { width: number; height: number }>,
): RemotePhoto[] {
  return (media ?? [])
    .flatMap((m) =>
      // The feed has photos with no address (2026-12-30): passed over.
      m.MediaCategory === 'Photo' && m.MediaURL?.startsWith('https://')
        ? [{ url: m.MediaURL, order: m.Order ?? 0 }]
        : [],
    )
    .sort((a, b) => a.order - b.order)
    .map(({ url }) => {
      const size = sizes.get(url);
      return { url, w: size?.width ?? null, h: size?.height ?? null };
    });
}

/**
 * Where the home is — written once, when the listing is made; a listing does
 * not move. Null when the feed gives no street address, city or state: such
 * a row is not brought in.
 */
export function placeFieldsFromBridge(row: BridgeListingRow): {
  address: string;
  city: string;
  state: string;
  zip: string | null;
  lat: number | null;
  lng: number | null;
} | null {
  const address = row.UnparsedAddress?.trim();
  if (!address || !row.City || !row.StateOrProvince) return null;
  return {
    address,
    city: row.City,
    state: row.StateOrProvince,
    zip: row.PostalCode,
    lat: row.Latitude,
    lng: row.Longitude,
  };
}

/**
 * The track under a home's photos, as a home tour chooses its own
 * (`chooseListingBgm`): the palette from the year built and from where the
 * price sits among the homes of its city — of all the homes when its city has
 * too few — then the least-used track of that palette. A community's homes
 * are swiped through one after another, so a track none of them has comes
 * first (phase1276). A home keeps the track it has while the library still
 * holds it and no neighbour's home need share it.
 */
export function homeBgmPath(input: {
  candidates: BgmCandidate[];
  home: { id: string; price: number | null; yearBuilt: number | null };
  cityPrices: readonly number[];
  allPrices: readonly number[];
  usage: Readonly<Record<string, number>>;
  /** How many of its community's other homes have each track. */
  near?: Readonly<Record<string, number>>;
  incumbent: string | null;
}): string | null {
  const { home } = input;
  const percentile =
    home.price === null
      ? null
      : (pricePercentile(home.price, input.cityPrices) ??
        pricePercentile(home.price, input.allPrices));
  const { vibe, energy } = paletteForListing({
    yearBuilt: home.yearBuilt,
    pricePercentile: percentile,
  });
  return (
    selectBgm({
      candidates: input.candidates,
      vibe,
      role: 'lead',
      energy,
      seed: home.id,
      incumbent: input.incumbent,
      usage: input.usage,
      near: input.near,
    })?.path ?? null
  );
}
