/**
 * Shared server-side fetcher for browse cards.
 *
 * Both `/browse` (grid) and `/browse/feed` (swipe) call this to assemble
 * a list of `BrowseCard` rows from Supabase. Lifted out of the previous
 * `app/(public)/browse/page.tsx` (where it lived inline) so the grid
 * page and feed page share a single source of truth.
 *
 * grid-first browse pivot. Card type extended with
 * `description` (joined from `listings.description text[]`) so the swipe
 * feed can render a longer caption at the bottom (Xiaohongshu-style).
 *
 * `/nearby` reuses the same card shape via
 * `fetchNearbyCards({ lat, lng, radius })` so the Nearby grid is visually
 * identical to Explore (Pinterest-style, click → swipe feed). Distance is
 * the only additive, optional field on the returned card.
 */

import type { BrowseCard } from '@/lib/feed/browse-card';
import { webVideoUid } from '@/lib/feed/video-uid';
import { haversineMiles, latLngBoundingBox } from '@/lib/geo/distance';
import { remotePhotoRows } from '@/lib/listings/remote-photos';
import { type TypedClient, createClient } from '@/lib/supabase/server';
import {
  COMMUNITY_VIDEO_CATEGORIES,
  type CommunityVideoCategoryId,
} from '@/lib/zod/community-video-categories';

// removed the old `FEED_LIMIT = 30` cap.
// Both the grid and the swipe feed now request the full active-listing
// set in one shot (bounded by PostgREST's default 1000-row ceiling).
// The 30-card window was leftover from the pre-grid pivot when /browse
// itself was the swipe feed and lazy-loaded pages of 30. Post-pivot,
// deep-linking from the grid into the feed with `?start=<id>` broke
// whenever the target listing sat beyond position 30 — findIndex
// returned -1 and the feed silently opened on card 0 (a different
// home). The API route `/api/browse/feed` still paginates for the
// client-side "append as you swipe" path; that page size is intentional
// and stays local to the route.
const NEARBY_MAX_ROWS = 200;

type ListingRow = {
  id: string;
  slug: string;
  address: string;
  city: string;
  state: string;
  zip: string | null;
  price: number | null;
  beds: number | null;
  baths: number | null;
  sqft: number | null;
  year_built: number | null;
  /** `{style, confidence, ...}` from the vision tagger; absent in selects that don't ask for it. */
  ai_style?: { style?: unknown; confidence?: unknown } | null;
  description: string[] | null;
  community_id: string | null;
  agent_id: string | null;
  // cover_url joins the projection so the grid
  // thumbnail can honour the agent's "Set as cover" pick (photo or
  // video) regardless of mediaKind.
  cover_url: string | null;
  lat?: number | null;
  lng?: number | null;
  map_url?: string | null;
  // external attribution for FMLS-imported listings.
  external_agent_name: string | null;
  external_agent_phone: string | null;
  external_office: string | null;
  source: string | null;
  source_id: string | null;
  mls_number: string | null;
  created_at: string;
  fmls_synced_at: string | null;
  /** `home_details.status` — the feed's `StandardStatus` at the last refresh. */
  fmls_status: string | null;
  /** An FMLS home's whole gallery (`GALLERY`), or its first photo (`COVER`). */
  remote_photos?: unknown;
  remote_cover?: unknown;
  bgm_path?: string | null;
};

/**
 * An FMLS home's gallery rides on its listing row, not in `listing_photos`
 * (`lib/listings/remote-photos.ts`). `GALLERY` reads all of it — for the
 * phone's deck of one community's homes, which draws every photo, and for a
 * named set. `COVER` reads its first photo only, for the web's lists: 580
 * homes' galleries is a 4 MB read to draw one photo of each, and a home's own
 * page reads its gallery itself.
 */
const GALLERY = ', remote_photos, bgm_path';
const COVER = ', remote_cover:remote_photos->0, bgm_path';

/**
 * `.in()` batch size. An id is 37 characters of URL, and a request for 400
 * of them fails outright (measured 2026-12-08: "fetch failed" after 8 s) —
 * silently, as an empty answer, which cost every listing its film and photos.
 */
const IN_CHUNK = 150;

/** `read` over `ids` a batch at a time, the answers joined in order. */
async function inChunks<T>(
  ids: string[],
  read: (batch: string[]) => PromiseLike<{ data: T[] | null }>,
): Promise<{ data: T[] }> {
  const batches: string[][] = [];
  for (let i = 0; i < ids.length; i += IN_CHUNK) batches.push(ids.slice(i, i + IN_CHUNK));
  const answers = await Promise.all(batches.map((batch) => read(batch)));
  return { data: answers.flatMap((a) => a.data ?? []) };
}

/**
 * The tagger's style call, when it is worth ranking on. `ai_style` rows are
 * `{style, confidence, reason|error}` (scripts/render-worker/photo_tagger.py);
 * the failure rows carry `confidence: 0`, so the threshold screens them out
 * along with the genuinely unsure calls.
 */
const STYLE_MIN_CONFIDENCE = 0.5;

function styleTagFrom(ai: ListingRow['ai_style']): string | null {
  if (!ai || typeof ai.style !== 'string' || ai.style === '') return null;
  if (typeof ai.confidence !== 'number' || ai.confidence < STYLE_MIN_CONFIDENCE) return null;
  return ai.style;
}

type AgentRow = {
  id: string;
  slug: string;
  name: string;
  email: string | null;
  phone: string | null;
};

type ListingVideoRow = {
  listing_id: string;
  cf_video_id: string | null;
  cf_video_id_landscape: string | null;
  cf_video_id_square: string | null;
  external_url: string | null;
  title: string | null;
  kind: string;
  sort_order: number;
};

type ListingPhotoRow = {
  listing_id: string;
  storage_path: string;
  /** Real-ESRGAN ×2 file, preferred over the original — see `preferredPhotoPath`. */
  enhanced_path: string | null;
  enhanced_status: string | null;
  sort_order: number;
  width: number | null;
  height: number | null;
};

type CommunityVideoRow = {
  community_id: string;
  cf_video_id: string;
  title: string | null;
  kind: string;
  category: string | null;
  school_id: string | null;
};

type CommunityRow = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  city: string | null;
  county: string | null;
  state: string | null;
};

/**
 * Internal helper: given a pre-filtered batch of listings, fan out the
 * joined queries (agents, videos, photos, community context) and assemble
 * `BrowseCard[]`. Distance is passed in by the caller (`/nearby` only —
 * `/browse` passes `undefined`).
 *
 * extracted from `fetchBrowseCards()` so `fetchNearbyCards()`
 * can reuse the join + assembly without duplicating ~150 LOC.
 */
async function assembleCards(
  listings: ListingRow[],
  supabase: TypedClient,
  distanceById?: Map<string, number>,
): Promise<BrowseCard[]> {
  if (listings.length === 0) return [];

  const listingIds = listings.map((l) => l.id);
  const agentIds = Array.from(
    new Set(listings.map((l) => l.agent_id).filter((x): x is string => !!x)),
  );
  const communityIds = Array.from(
    new Set(listings.map((l) => l.community_id).filter((x): x is string => !!x)),
  );

  const [
    listingVidsResp,
    listingPhotosResp,
    agentsResp,
    commVidsResp,
    communitiesResp,
    listingCountResp,
    listingBucketVidsResp,
  ] = await Promise.all([
    inChunks<ListingVideoRow>(listingIds, (batch) =>
      supabase
        .from('listing_videos')
        .select(
          'listing_id, cf_video_id, cf_video_id_landscape, cf_video_id_square, external_url, title, kind, sort_order',
        )
        .in('listing_id', batch)
        .eq('status', 'ready')
        .order('sort_order', { ascending: true }),
    ),
    // photos parallel for photo-only fallback. If migration 0011
    // hasn't run yet, supabase-js returns { data: null, error } rather than
    // throwing — `.then` second arg is belt-and-suspenders against future
    // client revisions that throw.
    inChunks<ListingPhotoRow>(listingIds, (batch) =>
      supabase
        .from('listing_photos')
        .select(
          'listing_id, storage_path, enhanced_path, enhanced_status, sort_order, width, height',
        )
        .in('listing_id', batch)
        .eq('status', 'ready')
        .order('sort_order', { ascending: true })
        .then(
          (r: { data: ListingPhotoRow[] | null }) => r,
          () => ({ data: [] }),
        ),
    ),
    supabase.from('agents').select('id, slug, name, email, phone').in('id', agentIds),
    communityIds.length > 0
      ? supabase
          .from('community_videos')
          // `poi_id` was dropped from this table on 2026-07-14; asking for it
          // failed the whole read, and the Nearby pool came back empty.
          .select('community_id, cf_video_id, title, kind, category, school_id')
          .in('community_id', communityIds)
          .eq('status', 'ready')
          .eq('visibility', 'public')
          // skip history renders.
          .eq('is_primary', true)
      : Promise.resolve({ data: [] }),
    communityIds.length > 0
      ? supabase
          .from('communities')
          .select('id, name, slug, description, city, county, state')
          .in('id', communityIds)
          .eq('status', 'active')
      : Promise.resolve({ data: [] }),
    // listingCount per community for the sheet header.
    // Counts ALL published listings, not just the ones in this card batch —
    // the user opens the sheet expecting "homes in this community", not
    // "homes in current page".
    communityIds.length > 0
      ? supabase
          .from('listings')
          .select('community_id')
          .in('community_id', communityIds)
          .eq('status', 'active')
      : Promise.resolve({ data: [] }),
    // listing-scoped nearby bucket videos so
    // community-less listings (external FMLS imports) still surface the
    // Nearby rail on /browse/feed. Mirrors `lib/listings/feed-load.ts`.
    inChunks(listingIds, (batch) =>
      supabase
        .from('generated_videos')
        .select('listing_id, cf_stream_uid, intent_bucket, narrative')
        .in('listing_id', batch)
        .eq('scope', 'listing_intent_bucket')
        .eq('status', 'ready'),
    ),
  ]);

  const listingVideos = (listingVidsResp.data ?? []) as ListingVideoRow[];
  // A home has its photos one way or the other: rows in `listing_photos`, or
  // the feed's own on its listing row.
  const listingPhotos: ListingPhotoRow[] = [
    ...((listingPhotosResp.data ?? []) as ListingPhotoRow[]),
    ...listings.flatMap((l) =>
      remotePhotoRows(l.id, l.remote_photos ?? (l.remote_cover ? [l.remote_cover] : null)),
    ),
  ];
  const agents = (agentsResp.data ?? []) as AgentRow[];
  const commVideos = (commVidsResp.data ?? []) as CommunityVideoRow[];
  const communities = (communitiesResp.data ?? []) as CommunityRow[];
  const listingCountRows = (listingCountResp.data ?? []) as Array<{ community_id: string }>;
  const listingCountByCommunity = new Map<string, number>();
  for (const row of listingCountRows) {
    listingCountByCommunity.set(
      row.community_id,
      (listingCountByCommunity.get(row.community_id) ?? 0) + 1,
    );
  }

  const heroByListing = new Map<string, ListingVideoRow>();
  for (const v of listingVideos) {
    if (!heroByListing.has(v.listing_id)) heroByListing.set(v.listing_id, v);
  }
  const heroPhotoByListing = new Map<string, ListingPhotoRow>();
  const photosByListing = new Map<string, ListingPhotoRow[]>();
  for (const p of listingPhotos) {
    if (!heroPhotoByListing.has(p.listing_id)) heroPhotoByListing.set(p.listing_id, p);
    const arr = photosByListing.get(p.listing_id) ?? [];
    arr.push(p);
    photosByListing.set(p.listing_id, arr);
  }
  const agentsById = new Map(agents.map((a) => [a.id, a] as const));
  const communitiesById = new Map(communities.map((c) => [c.id, c] as const));

  const commVidsByCommunity = new Map<string, CommunityVideoRow[]>();
  for (const v of commVideos) {
    const arr = commVidsByCommunity.get(v.community_id) ?? [];
    arr.push(v);
    commVidsByCommunity.set(v.community_id, arr);
  }

  // listing-scoped bucket videos (community-less listings).
  const listingBucketRows = (listingBucketVidsResp.data ?? []) as Array<{
    listing_id: string;
    cf_stream_uid: string | null;
    intent_bucket: string | null;
    narrative: { title?: string } | null;
  }>;
  const bucketVidsByListing = new Map<string, CommunityVideoRow[]>();
  for (const r of listingBucketRows) {
    if (!r.cf_stream_uid) continue;
    const arr = bucketVidsByListing.get(r.listing_id) ?? [];
    arr.push({
      community_id: '',
      cf_video_id: r.cf_stream_uid,
      title: r.narrative?.title ?? null,
      kind: 'poi',
      category: null,
      school_id: null,
    });
    bucketVidsByListing.set(r.listing_id, arr);
  }

  const { photoPublicUrl, preferredPhotoPath } = await import('@/lib/supabase/storage');

  const cards: BrowseCard[] = [];
  for (const l of listings) {
    const hero = heroByListing.get(l.id);
    const heroPhoto = heroPhotoByListing.get(l.id);
    // agent can be null for external (FMLS) listings.
    // Synthesise a placeholder agent shape from external_agent_name / office
    // so downstream card rendering stays identical; caption card decides
    // whether to link or render plain text based on `agent.isExternal`.
    const aid = l.agent_id;
    const placeholderAgent = {
      id: '',
      slug: '',
      name: l.external_agent_name ?? 'FMLS Agent',
      email: null,
      phone: l.external_agent_phone,
      office: l.external_office,
      isExternal: true,
    } as AgentRow & { office: string | null; isExternal: true };
    // A missing agent no longer costs the listing its card.
    //
    // The null case was already handled — external FMLS imports have no
    // agent_id and get the placeholder above. What was not handled is an
    // agent_id that points at a row this query did not return: deleted, or
    // filtered by a policy. That fell to `if (!agent) continue`, and a listing
    // with photos, a video and an active status vanished from the feed with
    // nothing logged. Owner 2026-08-21: "still show if agent is missing".
    //
    // The card carries the agent's name and contact and nothing else depends
    // on it, so the placeholder degrades one line of the caption rather than
    // the whole card.
    const agent = (aid ? agentsById.get(aid) : undefined) ?? placeholderAgent;
    const isExternal = !aid || !agentsById.has(aid);
    if (!hero && !heroPhoto) continue;

    const community = l.community_id ? (communitiesById.get(l.community_id) ?? null) : null;
    const cVids = l.community_id ? (commVidsByCommunity.get(l.community_id) ?? []) : [];
    // union listing-scoped nearby videos so community-less listings
    // (external FMLS imports) still expose a Nearby rail. Dedupe by cf_video_id
    // in case a listing is somehow attached to both scopes.
    const bucketVids = bucketVidsByListing.get(l.id) ?? [];
    if (bucketVids.length > 0) {
      const seen = new Set(cVids.map((v) => v.cf_video_id));
      for (const bv of bucketVids) {
        if (!seen.has(bv.cf_video_id)) {
          cVids.push(bv);
          seen.add(bv.cf_video_id);
        }
      }
    }

    const categoryMetaById = new Map(COMMUNITY_VIDEO_CATEGORIES.map((m) => [m.id, m] as const));

    /**
     * single Nearby pool. Merges the old
     * schools / pois / neighborhood splits into one feed of community
     * videos, each tagged with its 12-category metadata. The right rail
     * has a single "Nearby" entry; tapping it enters this pool, and
     * each video's category label + blurb is shown as a pill above the
     * caption (read on the client from COMMUNITY_VIDEO_CATEGORIES).
     *
     * Backward-compat: if a row has no `category` (pre- data),
     * we synthesise one from the legacy `kind` so the pool stays
     * non-empty for older listings.
     */
    const categoryVideos = cVids.map((v) => {
      let categoryId: CommunityVideoCategoryId | null = null;
      if (v.category && categoryMetaById.has(v.category as CommunityVideoCategoryId)) {
        categoryId = v.category as CommunityVideoCategoryId;
      } else {
        // Legacy fallback — mirrors categoryForLegacyKind(): never null.
        switch (v.kind.toUpperCase()) {
          case 'SCHOOL':
            categoryId = 'school_run';
            break;
          case 'NEIGHBORHOOD':
            categoryId = 'walk_the_block';
            break;
          default:
            categoryId = 'eating_out';
        }
      }
      const meta = categoryMetaById.get(categoryId);
      // line1 = category label (e.g. "School Run"), line2 = blurb. The
      // overlay-pill on the client reads category from the meta lookup
      // again so it can render a different shape if we want — line1/2
      // also keep the existing source-overlay code path working.
      return {
        cfVideoId: v.cf_video_id,
        line1: meta?.label ?? v.title ?? 'Nearby',
        line2: meta?.blurb,
        category: categoryId,
      };
    });

    const card: BrowseCard = {
      id: hero ? (webVideoUid(hero) ?? `ext:${l.id}`) : `photo:${l.id}`,
      mediaKind: hero ? 'video' : 'photo',
      hero: {
        cfVideoId: webVideoUid(hero) ?? '',
        cfVideoIdLandscape: hero?.cf_video_id_landscape ?? null,
        externalUrl: hero?.external_url ?? null,
      },
      heroPhotoUrl: hero
        ? undefined
        : photoPublicUrl(preferredPhotoPath(heroPhoto as ListingPhotoRow)),
      // fill full photo carousel for photo-only
      // listings so PhotoCard's swipe indicator shows N/N and horizontal
      // swipe cycles through every photo. Prior to this the grid loader
      // only set `heroPhotoUrl`, so listings entered via `/browse` had a
      // total of 1 (indicator hidden, swipe no-op) while the same listing
      // entered via `/v/[agent]/[slug]` (buildListingCards) worked. Order
      // matches `listing_photos.sort_order` (query above).
      photos: hero
        ? undefined
        : (photosByListing.get(l.id) ?? []).map((p) => photoPublicUrl(preferredPhotoPath(p))),
      // Count is set even for video-led listings (unlike `photos` above), because
      // the redline's hero pill shows "N Photos" on every listing card.
      ...(photosByListing.has(l.id)
        ? { photoCount: (photosByListing.get(l.id) as ListingPhotoRow[]).length }
        : {}),
      ...(photosByListing.has(l.id)
        ? {
            gallery: (photosByListing.get(l.id) as ListingPhotoRow[]).map((p) => ({
              url: photoPublicUrl(preferredPhotoPath(p)),
              w: p.width,
              h: p.height,
            })),
          }
        : {}),
      // grid thumbnail honours the agent's
      // explicit `cover_url`. Grid consumers prefer this over the
      // mediaKind-derived hero. We fall through to undefined when
      // cover_url is null so callers default to the existing
      // mediaKind branch (no behavioural change for un-set covers).
      gridCoverUrl: l.cover_url ?? undefined,
      categoryVideos,
      listing: {
        id: l.id,
        slug: l.slug,
        address: l.address,
        city: l.city,
        state: l.state,
        zip: l.zip,
        price: l.price,
        beds: l.beds,
        baths: l.baths,
        sqft: l.sqft,
        year_built: l.year_built ?? null,
        styleTag: styleTagFrom(l.ai_style),
        lat: l.lat ?? null,
        lng: l.lng ?? null,
        mapUrl: l.map_url ?? null,
        description: (l.description ?? []).filter((s) => s && s.trim().length > 0),
        source: l.source,
        sourceId: l.source_id,
        mlsNumber: l.mls_number,
        // FMLS rows are written once, by the import, so creation is the last update from FMLS.
        fmlsUpdatedAt: l.mls_number ? (l.fmls_synced_at ?? l.created_at) : null,
        fmlsStatus: l.mls_number ? l.fmls_status : null,
        bgmPath: l.bgm_path ?? null,
      },
      agent: {
        slug: agent.slug,
        name: agent.name,
        email: agent.email,
        phone: agent.phone,
        office: (agent as { office?: string | null }).office ?? null,
        isExternal,
      },
    };
    if (community) {
      // surface community on the card so BrowseFeed
      // can render a top-left chip; tapping the chip opens CommunitySheet
      // (L1) — does NOT navigate. videoCount is the fan-out community-video
      // pool size and seeds the sheet's "COMMUNITY VIDEOS · N" header.
      card.community = {
        slug: community.slug,
        name: community.name,
        city: community.city,
        county: community.county,
        state: community.state ?? '',
        description: community.description,
        videoCount: cVids.length,
        listingCount: listingCountByCommunity.get(community.id) ?? 0,
      };
    }
    if (distanceById?.has(l.id)) {
      card.distance = distanceById.get(l.id);
    }
    cards.push(card);
  }
  return cards;
}

/**
 * How many of Explore's cards follow a home on its own page. The page hands
 * them to the browser whole: all of Explore was right at a dozen listings and
 * is a megabyte at six hundred (phase783).
 */
export const EXPLORE_TAIL = 30;

/**
 * One place a listing page can be narrowed to — the mobile feed's focus
 * (phase404, `lib/feed/pool-focus.ts`). A city is matched on the listing's own
 * postal `city` + `state`, exactly as `city_geo_units` joins its listing
 * count, so the homes a focused city returns are the homes its card counted;
 * a community on `community_id`, which `match_community` fills.
 */
export type ListingPlaceFilter = { city: string; state: string } | { communityId: string };

export async function fetchBrowseCards(
  offset = 0,
  limit = 1000,
  place?: ListingPlaceFilter,
): Promise<BrowseCard[]> {
  const supabase = await createClient();

  let query = supabase
    .from('listings')
    .select(
      `id, slug, address, city, state, zip, price, beds, baths, sqft, year_built, ai_style, description, community_id, agent_id, cover_url, external_agent_name, external_agent_phone, external_office, source, source_id, mls_number, created_at, fmls_synced_at, fmls_status:home_details->>status, lat, lng, map_url${place && 'communityId' in place ? GALLERY : COVER}`,
    )
    .eq('status', 'active');
  if (place && 'communityId' in place) query = query.eq('community_id', place.communityId);
  else if (place) query = query.eq('city', place.city).eq('state', place.state);

  const { data: rawListings } = (await query
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1)) as { data: ListingRow[] | null };

  const listings = rawListings ?? [];
  return assembleCards(listings, supabase);
}

/**
 * A `listing_videos` row that plays, as a PostgREST `or` (with `status` =
 * ready). Square counts too: omitting it hid every square-only listing from
 * /browse entirely (the videosOnly page), not just its player.
 */
export const PLAYABLE_LISTING_VIDEO =
  'cf_video_id.not.is.null,cf_video_id_landscape.not.is.null,cf_video_id_square.not.is.null,external_url.not.is.null';

/**
 * Mobile dev variant: return only listings that have at least one
 * playable `listing_videos` row (real `cf_video_id`, landscape variant,
 * or `external_url`). Same card shape as `fetchBrowseCards` so the mobile
 * projector doesn't care. Wired behind `?videosOnly=1` on
 * `/api/mobile/feed` — production percho.co doesn't have this route yet;
 * this exists so Expo Go hitting a cloudflared tunnel can skip the ~200
 * newest listings whose render pipeline hasn't caught up.
 */
export async function fetchBrowseCardsVideosOnly(
  offset = 0,
  limit = 1000,
  place?: ListingPlaceFilter,
): Promise<BrowseCard[]> {
  const supabase = await createClient();

  const { data: vidRows } = (await supabase
    .from('listing_videos')
    .select('listing_id')
    .eq('status', 'ready')
    .or(PLAYABLE_LISTING_VIDEO)) as {
    data: Array<{ listing_id: string }> | null;
  };

  const ids = Array.from(new Set((vidRows ?? []).map((r) => r.listing_id)));
  if (ids.length === 0) return [];

  let query = supabase
    .from('listings')
    .select(
      `id, slug, address, city, state, zip, price, beds, baths, sqft, year_built, ai_style, description, community_id, agent_id, cover_url, external_agent_name, external_agent_phone, external_office, source, source_id, mls_number, created_at, fmls_synced_at, fmls_status:home_details->>status, lat, lng, map_url${place && 'communityId' in place ? GALLERY : COVER}`,
    )
    .in('id', ids)
    .eq('status', 'active');
  if (place && 'communityId' in place) query = query.eq('community_id', place.communityId);
  else if (place) query = query.eq('city', place.city).eq('state', place.state);

  const { data: rawListings } = (await query
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1)) as { data: ListingRow[] | null };

  const listings = rawListings ?? [];
  return assembleCards(listings, supabase);
}

/**
 * community-scoped browse feed. Used when the
 * buyer taps a tile on `/c/[slug]` — they should land in a swipe feed
 * filtered to active listings inside that single community. We resolve
 * the community by slug, then fan out the same join as the global
 * fetcher so every BrowseCard renders identically (right-rail Nearby
 * pool, agent card, etc.). Returns [] for unknown slug — the caller
 * falls back to global feed.
 */
export async function fetchBrowseCardsByCommunitySlug(slug: string): Promise<BrowseCard[]> {
  const supabase = await createClient();

  const { data: community } = (await supabase
    .from('communities')
    .select('id')
    .eq('slug', slug)
    .eq('status', 'active')
    .maybeSingle()) as { data: { id: string } | null };
  if (!community) return [];

  const { data: rawListings } = (await supabase
    .from('listings')
    .select(
      `id, slug, address, city, state, zip, price, beds, baths, sqft, year_built, ai_style, description, community_id, agent_id, cover_url, external_agent_name, external_agent_phone, external_office, source, source_id, mls_number, created_at, fmls_synced_at, fmls_status:home_details->>status, lat, lng, map_url${COVER}`,
    )
    .eq('status', 'active')
    .eq('community_id', community.id)
    .order('created_at', { ascending: false })) as { data: ListingRow[] | null };

  return assembleCards(rawListings ?? [], supabase);
}

/**
 * fetch BrowseCards for a specific id set,
 * preserving the input order. Used by `/saved` to render the buyer's
 * saved listings via the same grid card shape as `/browse`. Filters
 * out non-published listings (e.g. archived after save).
 */
export async function fetchBrowseCardsByIds(ids: string[]): Promise<BrowseCard[]> {
  if (ids.length === 0) return [];
  const supabase = await createClient();

  const { data: rawListings } = (await supabase
    .from('listings')
    .select(
      `id, slug, address, city, state, zip, price, beds, baths, sqft, year_built, ai_style, description, community_id, agent_id, cover_url, external_agent_name, external_agent_phone, external_office, source, source_id, mls_number, created_at, fmls_synced_at, fmls_status:home_details->>status, lat, lng, map_url${GALLERY}`,
    )
    .in('id', ids)
    .eq('status', 'active')) as { data: ListingRow[] | null };

  const cards = await assembleCards(rawListings ?? [], supabase);
  // Preserve caller order (saves are sorted newest-first).
  const byId = new Map(cards.map((c) => [c.listing.id, c]));
  return ids.map((id) => byId.get(id)).filter((c): c is BrowseCard => Boolean(c));
}

/**
 * nearby-aware cards. bbox prefilter (b-tree on lat/lng) +
 * exact haversine in JS, sorted ascending by distance. Returns the same
 * `BrowseCard` shape as `fetchBrowseCards()` so the grid renders
 * identically; an additive `distance` field is attached for the overlay
 * line. Resilient to migration 0011 not being applied (try/catch on the
 * lat/lng query).
 */
export async function fetchNearbyCards(args: {
  lat: number;
  lng: number;
  radius: number;
}): Promise<BrowseCard[]> {
  const supabase = await createClient();
  const bbox = latLngBoundingBox(args.lat, args.lng, args.radius);

  let raw: ListingRow[] = [];
  try {
    const r = (await supabase
      .from('listings')
      .select(
        `id, slug, address, city, state, zip, price, beds, baths, sqft, year_built, ai_style, description, community_id, agent_id, cover_url, external_agent_name, external_agent_phone, external_office, source, source_id, mls_number, created_at, fmls_synced_at, fmls_status:home_details->>status, lat, lng, map_url${COVER}`,
      )
      .eq('status', 'active')
      .not('lat', 'is', null)
      .not('lng', 'is', null)
      .gte('lat', bbox.minLat)
      .lte('lat', bbox.maxLat)
      .gte('lng', bbox.minLng)
      .lte('lng', bbox.maxLng)
      .limit(NEARBY_MAX_ROWS)) as { data: ListingRow[] | null };
    raw = r.data ?? [];
  } catch {
    raw = [];
  }

  const center = { lat: args.lat, lng: args.lng };
  const withDistance = raw
    .filter(
      (l): l is ListingRow & { lat: number; lng: number } =>
        typeof l.lat === 'number' && typeof l.lng === 'number',
    )
    .map((l) => ({
      row: l as ListingRow,
      distance: haversineMiles(center, { lat: l.lat, lng: l.lng }),
    }))
    .filter((x) => x.distance <= args.radius)
    .sort((a, b) => a.distance - b.distance);

  const distanceById = new Map(withDistance.map((x) => [x.row.id, x.distance] as const));
  const ordered = withDistance.map((x) => x.row);
  const cards = await assembleCards(ordered, supabase, distanceById);
  // `assembleCards` preserves input order → cards already sorted by distance.
  return cards;
}
