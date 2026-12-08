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
 * A FALLBACK, not a second source: it runs only when the community's own
 * places hold no photo that is pending or approved — the site and Google gave
 * nothing, or `tag` rejected all of it. A community with footage of its own
 * never reaches the feed — unless a run asks for it by hand (`anyway`):
 * Palisades at Sawnee Village's own photos were a site plan and rows of
 * townhomes, so the step stood aside and the film had no pool, no playground
 * and no street of its own (owner 2026-12-03: 「pali这个没有社区的照片吗」).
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
import { BridgeClient, hasBridgeCredentials } from '@/lib/mls/bridge-client';
import type { ResoMedia, ResoProperty } from '@/lib/mls/reso-types';
import { POI_PHOTO_BUCKET } from '@/lib/poi/entity-scope';
import { imageSizeOf } from '@/lib/poi/image-size';
import { extensionFor } from '@/lib/poi/ingest-page-photos';
import { type RunRow, type TourDb, mustWrite, saveStep } from './shared';

/** Newest listings read. Agents reuse the same amenity set; eight is plenty. */
const MAX_LISTINGS = 8;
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
export function pickCommunityMedia(media: ResoMedia[]): ResoMedia[] {
  const ordered = media
    .filter((m) => m.MediaURL && (m.MediaCategory ?? 'Photo') === 'Photo')
    .sort((a, b) => (a.Order ?? 0) - (b.Order ?? 0));
  const isCommunity = (m: ResoMedia | undefined) => !!m?.ImageOf && COMMUNITY_IMAGE.test(m.ImageOf);
  return ordered.filter((m, i) => {
    if (isCommunity(m)) return true;
    if (!unlabelled(m)) return false;
    const before = ordered.slice(0, i).findLast((x) => !unlabelled(x));
    const after = ordered.slice(i + 1).find((x) => !unlabelled(x));
    return isCommunity(before) && isCommunity(after);
  });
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

function sourceNote(p: ResoProperty): string {
  const address =
    p.UnparsedAddress ?? [p.StreetNumber, p.StreetName, p.StreetSuffix].filter(Boolean).join(' ');
  return `FMLS listing ${p.ListingId ?? p.ListingKey} — ${[address, p.ListOfficeName]
    .filter(Boolean)
    .join(', ')}`;
}

/**
 * A community with fewer photos of its own than this also gets its FMLS
 * galleries (phase799). Until then the step ran only when it had none, and
 * Harvest Park's three photos kept it out: its re-plan held two shots of the
 * community where its listings had ten (owner 2026-12-08: 「小区内的素材从fmls里看到
 * 很多高质量的 这也是管线的一部分」). Their labels are not to be trusted — read the
 * contact sheet before planning (phase641).
 */
const OWN_PHOTOS_ENOUGH = 10;

export async function runListingGalleries(
  sb: TourDb,
  run: RunRow,
  { anyway = false }: { anyway?: boolean } = {},
) {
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

  const { data: links } = await sb
    .from('community_pois')
    .select('poi_id')
    .eq('community_id', run.entity_id)
    .eq('intent_bucket', 'amenities');
  const ownPoiIds = (links ?? []).map((l) => l.poi_id);
  if (ownPoiIds.length > 0 && !anyway) {
    const { count } = await sb
      .from('poi_photos')
      .select('id', { count: 'exact', head: true })
      .in('poi_id', ownPoiIds)
      .in('status', ['pending', 'approved']);
    if ((count ?? 0) >= OWN_PHOTOS_ENOUGH)
      return done({
        skipped: `the community has ${count} photo(s) of its own`,
      });
  }
  if (!hasBridgeCredentials()) return done({ skipped: 'no FMLS feed credentials' });

  const { data: community } = await sb
    .from('communities')
    .select('id, name, city, state')
    .eq('id', run.entity_id)
    .maybeSingle();
  if (!community) return { error: 'not_found', message: 'No such community.' };

  const feed = await new BridgeClient().listProperties(
    { raw: subdivisionFilter(community.name, community.city) },
    MAX_LISTINGS,
    0,
    'ListingContractDate desc',
  );
  const picked = feed.value.flatMap((p) =>
    pickCommunityMedia(p.Media ?? [])
      .slice(0, MAX_PER_LISTING)
      .map((m) => ({ listing: p, media: m })),
  );
  if (picked.length === 0) {
    return done({
      listings: feed.value.length,
      skipped: `no community photo in ${feed.value.length} FMLS listing(s) of ${community.name}`,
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

  // Agents hand the same amenity set from listing to listing.
  const { data: held } = await sb
    .from('poi_photos')
    .select('content_hash')
    .eq('poi_id', poi.id)
    .not('content_hash', 'is', null);
  const known = new Set((held ?? []).map((r) => r.content_hash));

  let added = 0;
  const used = new Set<string>();
  for (const { listing, media } of picked) {
    if (added >= MAX_PHOTOS) break;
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

    const storagePath = `poi/${poi.id}/${contentHash.slice(0, 32)}${extensionFor(contentType)}`;
    const { error: upErr } = await sb.storage
      .from(POI_PHOTO_BUCKET)
      .upload(storagePath, bytes, { contentType, upsert: true });
    if (upErr) continue;
    await mustWrite(
      'listings: poi_photos',
      sb.from('poi_photos').insert({
        poi_id: poi.id,
        source: 'community_site',
        storage_path: storagePath,
        content_hash: contentHash,
        width_px: size.width,
        height_px: size.height,
        bytes: bytes.length,
        attribution: {
          source_note: sourceNote(listing),
          fmls: {
            listing_id: listing.ListingId ?? null,
            listing_key: listing.ListingKey,
            order: media.Order,
            image_of: media.ImageOf ?? null,
          },
        },
        status: 'pending',
        enhanced_status: 'queued',
      }),
    );
    added += 1;
    used.add(listing.ListingId ?? listing.ListingKey);
  }

  return done({ added, listings: used.size, listing_ids: [...used] });
}
