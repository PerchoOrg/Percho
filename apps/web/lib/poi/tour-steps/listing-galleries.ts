/**
 * `listings` step — the community's own places, from FMLS listing galleries.
 *
 * A subdivision's pool, playground and entrance are not on Google Maps, and
 * many communities have no site of their own (a builder's sold-out page, or
 * nothing). The agents who sell homes there photograph the amenities anyway:
 * those shots sit in the listing's gallery, and the feed labels each photo
 * (`ImageOf`: Pool, Community, Aerial View, …).
 *
 * Owner 2026-12-03, after Suwanee Green's run stopped at `plan` with
 * `no_community_footage` and I asked whether to use the listing photos:
 * 「用fmls的照片 并把这个决定写进管线」. Before this it was done by hand, one
 * community at a time and on his word each time (Harvest Park, Vickery,
 * Hillbrooke — `ingest-community-photos.ts` with a listing's source note).
 *
 * THE source of a community's own footage, run for every community (owner
 * 2026-12-08: 「fmls里拿社区素材是必做步骤 主要内容来源 Google的有legal问题 我们有
 * fmls的数据access」). It was a fallback until then — only when the community's
 * own places had no photo (phase589), then fewer than ten (phase799) — and
 * Harvest Park's three Google photos kept out the ten FMLS shots of its pool,
 * clubhouse and green. Its photos land as `community_site`, which the plan
 * ranks ahead of Places photos (`handPicked` in `shots.ts`), so Google fills
 * only what FMLS leaves.
 *
 * Which photos is the feed's call, not a model's: `pickCommunityMedia` reads
 * `ImageOf`. Every photo lands `pending` on one synthetic place and goes
 * through `tag` like any other, so a single home or an interior that the
 * label let through is still dropped by `initialVerdict`.
 *
 * The source note starts "FMLS listing", which is what keeps these off the
 * Photos wall until a film uses them (`LISTING_MATERIAL`, phase572).
 */
import { createHash } from 'node:crypto';
import { normalizeSubdivision } from '@/lib/fmls-stats/build';
import { BridgeClient, hasBridgeCredentials } from '@/lib/mls/bridge-client';
import type { ResoMedia, ResoProperty } from '@/lib/mls/reso-types';
import { imageSizeOf } from '@/lib/poi/image-size';
import { storePoiPhoto } from '@/lib/poi/store-photo';
import { type RunRow, type TourDb, mustWrite, saveStep } from './shared';

/**
 * Newest listings always read. Agents reuse the same amenity set, so eight are
 * plenty when they show it; `pickAcrossListings` goes further back when not.
 */
const NEWEST_LISTINGS = 8;
/** Read from the feed before the name and the place are checked: other subdivisions share the words. */
const CANDIDATES = 200;
/** A listing further than this from the community is another place of the same name. */
const REACH_KM = 3;
const MAX_PER_LISTING = 12;
const MAX_PHOTOS = 40;
/** The same floor a site photo has to clear (`ingest-page-photos.ts`). */
const MIN_EDGE_PX = 400;

/**
 * The statuses Percho may display (FMLS review, 2026-12-01). A withdrawn or
 * expired listing's photos are not ours to show.
 */
const DISPLAYABLE = ['Active', 'Active Under Contract', 'Pending', 'Closed'];

/** `ImageOf` values that show the community rather than the home. */
const COMMUNITY_IMAGE =
  /\b(community|pool|aerial|playground|clubhouse|tennis|pickleball|park|lake|golf|trail|dock|marina)\b/i;

/** No label, or the feed's catch-all. */
const unlabelled = (m: ResoMedia) => !m.ImageOf || m.ImageOf === 'Other';

/**
 * The photos of a listing's gallery that show the community. PURE.
 *
 * A photo labelled for the community is taken. An unlabelled one is taken only
 * when the labelled photos on both sides of it are — the playground between
 * two pool shots (529 Suwanee Pass Ln, #45) — so the unlabelled bedrooms
 * elsewhere in the gallery are not.
 */
export function pickCommunityMedia(
  media: ResoMedia[],
  /**
   * The listing has a pool of its own (`PoolPrivateYN`, phase840): its "Pool"
   * photos are that pool, not the community's. On the contact sheets of
   * 2026-12-08/09, 31 of the 34 such photos were rejected by hand — River
   * Club's infinity pools, Rivermoore's and Governors' backyards.
   */
  privatePool = false,
): ResoMedia[] {
  const ordered = media
    .filter((m) => m.MediaURL && (m.MediaCategory ?? 'Photo') === 'Photo')
    .sort((a, b) => (a.Order ?? 0) - (b.Order ?? 0));
  const isCommunity = (m: ResoMedia | undefined) => !!m?.ImageOf && COMMUNITY_IMAGE.test(m.ImageOf);
  return ordered.filter((m, i) => {
    if (privatePool && /\bpool\b/i.test(m.ImageOf ?? '')) return false;
    if (isCommunity(m)) return true;
    if (!unlabelled(m)) return false;
    const before = ordered.slice(0, i).findLast((x) => !unlabelled(x));
    const after = ordered.slice(i + 1).find((x) => !unlabelled(x));
    return isCommunity(before) && isCommunity(after);
  });
}

/**
 * The community's photos across its listings, newest listing first: the newest
 * eight, then older ones for as long as there are too few to fill the place. PURE.
 *
 * Why (phase1202): only the newest eight were read. A builder's newest listings
 * hold a drawing and a floor plan, and Settingdown Farms was planned as a place
 * with no picture of its own while its pool sat in the nineteenth. Of 271
 * communities, nineteen had nothing in the newest eight; nine of those had
 * photos further back (Silverton 54, Alcovy Meadows 49).
 */
export function pickAcrossListings(
  listings: readonly ResoProperty[],
): Array<{ listing: ResoProperty; media: ResoMedia }> {
  const picked: Array<{ listing: ResoProperty; media: ResoMedia }> = [];
  for (const [i, listing] of listings.entries()) {
    if (i >= NEWEST_LISTINGS && picked.length >= MAX_PHOTOS) break;
    picked.push(
      ...pickCommunityMedia(listing.Media ?? [], listing.PoolPrivateYN === true)
        .slice(0, MAX_PER_LISTING)
        .map((media) => ({ listing, media })),
    );
  }
  return picked;
}

/** OData string literal. */
const quote = (v: string) => `'${v.replace(/'/g, "''")}'`;

/** The feed's listings in a subdivision, newest first. PURE. */
export function subdivisionFilter(name: string, city: string | null): string {
  const parts = [
    `tolower(SubdivisionName) eq ${quote(name.toLowerCase())}`,
    `PropertyType eq 'Residential'`,
    `(${DISPLAYABLE.map((s) => `StandardStatus eq ${quote(s)}`).join(' or ')})`,
  ];
  // Subdivision names repeat across the metro (Harvest Park is in Suwanee and
  // in Decatur).
  if (city) parts.push(`City eq ${quote(city)}`);
  return parts.join(' and ');
}

/**
 * The names a community's homes are listed under: its own, and the feed's
 * spellings the facts build has already counted as its (`fmls_names` — "Wild
 * Timber Ph 02", "The Gates at Old Atlanta", a hand-kept other name). One
 * spelling each (`normalizeSubdivision`). PURE.
 *
 * Why (phase1063.14): the step asked the feed for the row's name EXACTLY, in
 * the row's city. Six of twenty communities then read "0 FMLS listings" and
 * stopped for want of footage — a name with a trailing space (Bridleton), a
 * row filed under the next town (Reserve at Old Atlanta), the feed's own name
 * for the place (The Manor, Alcovy Place) — while the feed held their homes.
 */
export function subdivisionKeys(name: string, feedNames: readonly string[]): string[] {
  return [...new Set([name, ...feedNames].map(normalizeSubdivision).filter(Boolean))];
}

/** The feed's listings whose subdivision holds any of the keys, to be checked by `isOfCommunity`. PURE. */
export function subdivisionsFilter(
  name: string,
  keys: readonly string[],
  /**
   * The community's point: the feed is asked only around it, so a name the
   * metro has ten of (Creekside Landing, Harvest Park) does not spend the
   * candidates on the other nine.
   */
  at?: { lat: number | null; lng: number | null },
): string {
  // The name as written too: "St. Ives" does not hold its own key "st ives".
  const terms = [...new Set([name.trim().toLowerCase(), ...keys])].filter(Boolean);
  const lat = REACH_KM / 111;
  const lng = REACH_KM / 92;
  const n = (v: number) => v.toFixed(4);
  return [
    `(${terms.map((t) => `contains(tolower(SubdivisionName),${quote(t)})`).join(' or ')})`,
    ...(at && at.lat !== null && at.lng !== null
      ? [
          `Latitude ge ${n(at.lat - lat)} and Latitude le ${n(at.lat + lat)}`,
          `Longitude ge ${n(at.lng - lng)} and Longitude le ${n(at.lng + lng)}`,
        ]
      : []),
    `PropertyType eq 'Residential'`,
    `(${DISPLAYABLE.map((s) => `StandardStatus eq ${quote(s)}`).join(' or ')})`,
  ].join(' and ');
}

/**
 * The listing is this community's: its subdivision is one of the names, and
 * it stands within reach of the community where both carry a point —
 * subdivision names repeat across the metro (Harvest Park is in Suwanee and
 * in Decatur), which the city used to settle. PURE.
 */
export function isOfCommunity(
  p: Pick<ResoProperty, 'SubdivisionName' | 'Latitude' | 'Longitude'>,
  keys: readonly string[],
  at: { lat: number | null; lng: number | null },
): boolean {
  if (!keys.includes(normalizeSubdivision(p.SubdivisionName ?? null))) return false;
  if (at.lat === null || at.lng === null || p.Latitude === null || p.Longitude === null)
    return true;
  // Flat-earth is exact enough at 34°N over a few kilometres.
  return Math.hypot((p.Latitude - at.lat) * 111, (p.Longitude - at.lng) * 92) <= REACH_KM;
}

function sourceNote(p: ResoProperty): string {
  const address =
    p.UnparsedAddress ?? [p.StreetNumber, p.StreetName, p.StreetSuffix].filter(Boolean).join(' ');
  return `FMLS listing ${p.ListingId ?? p.ListingKey} — ${[address, p.ListOfficeName]
    .filter(Boolean)
    .join(', ')}`;
}

/**
 * Gallery photos onto one place, `pending`, each with the listing it came
 * from. Shared with a city's neighbourhoods (`city-homes.ts`, phase849).
 */
export async function storeGalleryPhotos(
  sb: TourDb,
  poiId: string,
  picked: ReadonlyArray<{ listing: ResoProperty; media: ResoMedia }>,
  max: number,
): Promise<{ added: number; used: Set<string> }> {
  // Agents hand the same amenity set from listing to listing.
  const { data: held } = await sb
    .from('poi_photos')
    .select('content_hash')
    .eq('poi_id', poiId)
    .not('content_hash', 'is', null);
  const known = new Set((held ?? []).map((r) => r.content_hash));

  let added = 0;
  const used = new Set<string>();
  for (const { listing, media } of picked) {
    if (added >= max) break;
    let bytes: Buffer;
    let contentType: string;
    try {
      const res = await fetch(media.MediaURL, {
        signal: AbortSignal.timeout(15_000),
      });
      if (!res.ok) continue;
      contentType = res.headers.get('content-type') ?? 'image/jpeg';
      bytes = Buffer.from(await res.arrayBuffer());
    } catch {
      continue;
    }
    const size = imageSizeOf(bytes);
    if (!size || size.width < MIN_EDGE_PX || size.height < MIN_EDGE_PX) continue;
    const contentHash = createHash('sha256').update(bytes).digest('hex');
    if (known.has(contentHash)) continue;
    known.add(contentHash);

    const stored = await storePoiPhoto(sb, poiId, {
      bytes,
      contentType,
      width: size.width,
      height: size.height,
      source: 'community_site',
      attribution: {
        source_note: sourceNote(listing),
        fmls: {
          listing_id: listing.ListingId ?? null,
          listing_key: listing.ListingKey,
          pool_private: listing.PoolPrivateYN ?? null,
          order: media.Order,
          image_of: media.ImageOf ?? null,
        },
      },
      contentHash,
    });
    // A failed upload skips the photo; a failed row stops the step, as before.
    if (!stored.ok) {
      if (stored.stage === 'upload') continue;
      throw new Error(`listings: poi_photos: ${stored.message}`);
    }
    added += 1;
    used.add(listing.ListingId ?? listing.ListingKey);
  }
  return { added, used };
}

export async function runListingGalleries(sb: TourDb, run: RunRow) {
  if (run.scope.kind !== 'community') {
    return {
      error: 'not_supported',
      message: 'Listing galleries are for communities only.',
    };
  }
  const done = async (result: Record<string, unknown>) => {
    await saveStep(sb, run, 'listings', result);
    return { ok: true, added: 0, listings: 0, ...result };
  };

  if (!hasBridgeCredentials()) return done({ skipped: 'no FMLS feed credentials' });

  const { data: community } = await sb
    .from('communities')
    .select('id, name, city, state, lat, lng')
    .eq('id', run.entity_id)
    .maybeSingle();
  if (!community) return { error: 'not_found', message: 'No such community.' };

  const { data: facts } = await sb
    .from('community_home_facts')
    .select('fmls_names')
    .eq('community_id', community.id)
    .maybeSingle();
  const keys = subdivisionKeys(community.name, facts?.fmls_names ?? []);
  const candidates = await new BridgeClient().listProperties(
    { raw: subdivisionsFilter(community.name, keys, community) },
    CANDIDATES,
    0,
    'ListingContractDate desc',
  );
  const listings = candidates.value.filter((p) => isOfCommunity(p, keys, community));
  const picked = pickAcrossListings(listings);
  if (picked.length === 0) {
    return done({
      listings: listings.length,
      skipped: `no community photo in ${listings.length} FMLS listing(s) of ${community.name}`,
    });
  }

  const { data: poi, error: poiErr } = await sb
    .from('pois')
    .upsert(
      {
        google_place_id: `percho:community:${community.id}:listing-galleries`,
        display_name: `${community.name} Community`,
        formatted_address: [community.city, community.state].filter(Boolean).join(', '),
        primary_type: 'community_amenity',
        types: ['community_amenity'],
      },
      { onConflict: 'google_place_id' },
    )
    .select('id')
    .single();
  if (poiErr || !poi) {
    return {
      error: 'poi_failed',
      message: poiErr?.message ?? 'Could not create the POI.',
    };
  }
  await mustWrite(
    'listings: community_pois',
    sb.from('community_pois').upsert(
      {
        community_id: community.id,
        poi_id: poi.id,
        intent_bucket: 'amenities',
        // The place is the community's; each photo is still judged by `tag`.
        status: 'approved',
        distance_m: 0,
      },
      { onConflict: 'community_id,poi_id' },
    ),
  );

  const { added, used } = await storeGalleryPhotos(sb, poi.id, picked, MAX_PHOTOS);

  return done({ added, listings: used.size, listing_ids: [...used] });
}
