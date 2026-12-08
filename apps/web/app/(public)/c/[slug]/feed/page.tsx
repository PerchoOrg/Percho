/**
 * /c/[slug]/feed — buyer-facing community video swipe feed.
 *
 * Pure community-video feed: vertical swipe through every video that
 * belongs to this community (primary + extra memberships via the
 * community_video_membership view). No listing context, no agent CTA.
 * Save / Like target the community itself — the buyer is bookmarking
 * the neighborhood as a place to look for homes inside.
 *
 * `?start=<videoId>` — jump to a specific video (used when the buyer
 * taps a tile on `/c/[slug]`).
 */

import { LISTINGS_ON_WEB } from '@/lib/listings/listings-on-web';
import { remotePhotoRows } from '@/lib/listings/remote-photos';
import { createClient } from '@/lib/supabase/server';
import { photoPublicUrl } from '@/lib/supabase/storage';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import {
  type CommunityFeedVideo,
  type CommunityListingItem,
  CommunityVideoFeed,
} from './CommunityVideoFeed';

export const dynamic = 'force-dynamic';

interface CommunityRow {
  id: string;
  name: string;
  slug: string;
  city: string | null;
  state: string;
  created_by: string | null;
}

interface VideoRow {
  id: string;
  cf_video_id: string;
  title: string | null;
  category: string | null;
  created_at: string;
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  return {
    title: `${slug} · Percho`,
    description: 'Swipe through the neighborhood — schools, walks, food.',
  };
}

export default async function CommunityFeedPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ start?: string }>;
}) {
  const { slug } = await params;
  const { start } = await searchParams;
  const supabase = await createClient();

  const { data: community } = (await supabase
    .from('communities')
    .select('id, name, slug, city, state, created_by')
    .eq('slug', slug)
    .maybeSingle()) as { data: CommunityRow | null };

  if (!community) notFound();

  // community owner — Contact button on the
  // direct community feed routes leads to `communities.created_by` per
  // the owner rule. Legacy / unowned communities (created_by NULL) get
  // no Contact button (nobody to route to).
  //
  // legacy communities pre-phase-13 have
  // `created_by = NULL` but often still have an obvious owner — the
  // single agent who posted listings into them (peachtree-corners is
  // the canonical example). Falling back to "most recent published
  // listing's agent" is the closest unambiguous signal we have without
  // a backfill migration; it gives buyers a Contact target instead of
  // hiding the button. If nobody has posted a listing yet, owner stays
  // null and the button stays hidden — same as before.
  let ownerId: string | null = community.created_by;
  let ownerName: string | null = null;
  if (ownerId) {
    const { data: owner } = (await supabase
      .from('agents')
      .select('name')
      .eq('id', ownerId)
      .maybeSingle()) as { data: { name: string } | null };
    ownerName = owner?.name ?? null;
  }
  if (!ownerId || !ownerName) {
    const { data: fallbackListing } = (await supabase
      .from('listings')
      .select('agent_id')
      .eq('community_id', community.id)
      .eq('status', 'active')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()) as { data: { agent_id: string } | null };
    if (fallbackListing?.agent_id) {
      const { data: fallbackAgent } = (await supabase
        .from('agents')
        .select('id, name')
        .eq('id', fallbackListing.agent_id)
        .maybeSingle()) as { data: { id: string; name: string } | null };
      if (fallbackAgent) {
        ownerId = fallbackAgent.id;
        ownerName = fallbackAgent.name;
      }
    }
  }

  // Membership view: primary community_id UNION extra links.
  const { data: memberships } = (await supabase
    .from('community_video_membership')
    .select('video_id')
    .eq('community_id', community.id)) as { data: Array<{ video_id: string }> | null };

  const videoIds = (memberships ?? []).map((m) => m.video_id);

  let videos: VideoRow[] = [];
  if (videoIds.length > 0) {
    const { data: rows } = (await supabase
      .from('community_videos')
      .select('id, cf_video_id, title, category, created_at')
      .in('id', videoIds)
      .eq('status', 'ready')
      .eq('visibility', 'public')
      // only surface primary renders — history rows
      // (is_primary=false) are queryable but must not appear in the feed.
      .eq('is_primary', true)
      .order('created_at', { ascending: false })) as { data: VideoRow[] | null };
    videos = rows ?? [];
  }

  const feedVideos: CommunityFeedVideo[] = videos.map((v) => ({
    id: v.id,
    cfVideoId: v.cf_video_id,
    title: v.title,
    category: v.category,
  }));

  // Scenario B — bottom-left "homes here"
  // chip opens a listings sheet (L2) for the active community. Fetch the
  // full listing rows + hero video/photo here so the sheet has everything
  // it needs without round-tripping. Sorted newest-first. Skipped while
  // listings are off on the web (phase311) — no rows, so no chip.
  const { data: listingRows } = (
    LISTINGS_ON_WEB
      ? await supabase
          .from('listings')
          .select(
            'id, slug, address, city, state, zip, price, beds, baths, sqft, agent_id, created_at, fmls_synced_at, fmls_status:home_details->>status, mls_number, remote_cover:remote_photos->0',
          )
          .eq('community_id', community.id)
          .eq('status', 'active')
          .order('created_at', { ascending: false })
      : { data: [] }
  ) as {
    data: Array<{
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
      agent_id: string;
      created_at: string;
      fmls_synced_at: string | null;
      fmls_status: string | null;
      mls_number: string | null;
      /** An FMLS home's first photo, served by the feed (`lib/listings/remote-photos.ts`). */
      remote_cover: unknown;
    }> | null;
  };

  const listingIds = (listingRows ?? []).map((r) => r.id);

  // Hero video + hero photo per listing (parallel; same shape as browse-cards).
  const [{ data: lvRows }, { data: lpRows }] = await Promise.all([
    listingIds.length > 0
      ? supabase
          .from('listing_videos')
          .select('listing_id, cf_video_id, sort_order')
          .in('listing_id', listingIds)
          .eq('status', 'ready')
          .order('sort_order', { ascending: true })
      : Promise.resolve({ data: [] as Array<{ listing_id: string; cf_video_id: string }> }),
    listingIds.length > 0
      ? supabase
          .from('listing_photos')
          .select('listing_id, storage_path, sort_order')
          .in('listing_id', listingIds)
          .eq('status', 'ready')
          .order('sort_order', { ascending: true })
      : Promise.resolve({ data: [] as Array<{ listing_id: string; storage_path: string }> }),
  ]);

  const heroVideoByListing = new Map<string, string>();
  for (const v of lvRows ?? []) {
    // An external-URL video has no Stream id; the hero is the first that does.
    if (v.cf_video_id && !heroVideoByListing.has(v.listing_id)) {
      heroVideoByListing.set(v.listing_id, v.cf_video_id);
    }
  }
  const heroPhotoByListing = new Map<string, string>();
  for (const p of lpRows ?? []) {
    if (!heroPhotoByListing.has(p.listing_id)) heroPhotoByListing.set(p.listing_id, p.storage_path);
  }

  // resolve agent_id → slug for each listing so the
  // L3 carousel can build a Share URL (`/v/[agentSlug]/[listingSlug]`).
  const agentIdsForListings = Array.from(
    new Set((listingRows ?? []).map((r) => r.agent_id).filter((x): x is string => !!x)),
  );
  const agentSlugById = new Map<string, string>();
  if (agentIdsForListings.length > 0) {
    const { data: agentRows } = (await supabase
      .from('agents')
      .select('id, slug')
      .in('id', agentIdsForListings)) as {
      data: Array<{ id: string; slug: string }> | null;
    };
    for (const a of agentRows ?? []) agentSlugById.set(a.id, a.slug);
  }

  const listings: CommunityListingItem[] = (listingRows ?? [])
    .map((l) => {
      const heroCf = heroVideoByListing.get(l.id) ?? null;
      const heroPhotoPath =
        heroPhotoByListing.get(l.id) ??
        remotePhotoRows(l.id, l.remote_cover ? [l.remote_cover] : null)[0]?.storage_path ??
        null;
      // Per V1 buyer experience: only show listings that have media — a
      // home with no video and no photo can't be browsed visually.
      if (!heroCf && !heroPhotoPath) return null;
      return {
        id: l.id,
        slug: l.slug,
        address: l.address,
        city: l.city,
        state: l.state,
        zip: l.zip ?? null,
        price: l.price,
        beds: l.beds,
        baths: l.baths,
        sqft: l.sqft,
        heroCfVideoId: heroCf,
        heroPhotoUrl: heroPhotoPath ? photoPublicUrl(heroPhotoPath) : null,
        agentSlug: agentSlugById.get(l.agent_id) ?? null,
        mlsNumber: l.mls_number,
        // FMLS rows are written once, by the import: creation is the last update from FMLS.
        fmlsUpdatedAt: l.mls_number ? (l.fmls_synced_at ?? l.created_at) : null,
        fmlsStatus: l.mls_number ? l.fmls_status : null,
      };
    })
    .filter((x): x is CommunityListingItem => x !== null);

  // Resolve `start` (video id) → array index. Bad/missing falls to 0.
  let initialIndex = 0;
  if (start) {
    const idx = feedVideos.findIndex((v) => v.id === start);
    if (idx >= 0) initialIndex = idx;
  }

  return (
    <CommunityVideoFeed
      community={{
        id: community.id,
        name: community.name,
        slug: community.slug,
        city: community.city,
        state: community.state,
      }}
      owner={ownerId && ownerName ? { id: ownerId, name: ownerName } : null}
      videos={feedVideos}
      initialIndex={initialIndex}
      listings={listings}
    />
  );
}
