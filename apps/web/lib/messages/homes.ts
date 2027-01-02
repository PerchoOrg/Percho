/**
 * Homes in messages (phase1172; owner: 「这里应该允许能分享房子本身」): the ones a
 * thread's messages carry, and the ones an agent is offered first for a client
 * — for sale where that client put a heart.
 *
 * A home is said as the listing has it: photo, price, rooms, address, and the
 * brokerage and FMLS number the IDX rules ask for beside it. Nothing is said
 * about it.
 */
import { remotePhotosOf } from '@/lib/listings/remote-photos';
import { activeHomes, threadLists } from '@/lib/picks/server';
import { siteOrigin } from '@/lib/share/app-links';
import { readAllPages } from '@/lib/supabase/paginate';
import { createUncachedServiceClient } from '@/lib/supabase/server';
import { photoPublicUrl } from '@/lib/supabase/storage';
import type { ClientHome, MessageHome } from '@percho/shared/messages';

/** Homes offered at once. */
const OFFERED = 30;

/** These homes, by id; one that is gone is not in the map. */
export async function messageHomes(ids: readonly string[]): Promise<Map<string, MessageHome>> {
  if (ids.length === 0) return new Map();
  const db = createUncachedServiceClient();
  const { data, error } = await db
    .from('listings')
    .select(
      'id, price, beds, baths, sqft, address, mls_number, external_office, remote_photos, cover_url, communities(name)',
    )
    .in('id', [...ids]);
  if (error) throw new Error(`listings: ${error.message}`);
  const rows = data ?? [];
  // The first hand-imported homes have photo rows and no feed URLs.
  const bare = rows.filter((r) => remotePhotosOf(r.remote_photos).length === 0 && !r.cover_url);
  const firstPhoto = new Map<string, string>();
  if (bare.length > 0) {
    const { data: photos } = await db
      .from('listing_photos')
      .select('listing_id, storage_path, sort_order')
      .in(
        'listing_id',
        bare.map((r) => r.id),
      )
      .order('sort_order', { ascending: true });
    for (const p of photos ?? []) {
      if (!firstPhoto.has(p.listing_id)) {
        firstPhoto.set(p.listing_id, photoPublicUrl(p.storage_path));
      }
    }
  }
  return new Map(
    rows.map((r) => [
      r.id,
      {
        id: r.id,
        photo:
          remotePhotosOf(r.remote_photos)[0]?.url ?? r.cover_url ?? firstPhoto.get(r.id) ?? null,
        price: r.price,
        beds: r.beds,
        baths: r.baths,
        sqft: r.sqft,
        address: r.address,
        community: r.communities?.name ?? null,
        office: r.external_office,
        mls: r.mls_number,
      },
    ]),
  );
}

/**
 * Every home an agent may send (phase1177; owner, of the two ways Homes then
 * had, the hearted communities and an address: 「有没有别的办法搜比如加filtering
 * 和 map等」): the Active homes of the communities with a page, the newest
 * listed first, each marked where it is in a community of this client's lists
 * and where in one they put a heart on. The phone filters and maps them: some
 * two thousand rows on 2026-12-23, read whole.
 *
 * "Listed" is the listing's own date (`home_details.listedOn`), not the day the
 * row was made here: a community's homes all arrive on the day it gets a page.
 *
 * A home for sale here stays 'active' when it goes under contract: FMLS's own
 * word for what it is now goes with it, for the list to say (phase1676).
 */
export async function homesToSearch(pickIds: string[]): Promise<ClientHome[]> {
  const db = createUncachedServiceClient();
  const [lists, rows] = await Promise.all([
    threadLists({ ids: pickIds }),
    readAllPages((from, to) =>
      db
        .from('listings')
        .select(
          'id, price, beds, baths, sqft, address, mls_number, external_office, cover_url, created_at, lat, lng, community_id, source, source_id, first:remote_photos->0->>url, listed:home_details->>listedOn, state:home_details->>status, communities(name, city)',
        )
        .eq('status', 'active')
        .not('community_id', 'is', null)
        .order('id')
        .range(from, to),
    ),
  ]);
  const origin = siteOrigin();
  const picked = new Set(lists.flatMap((l) => l.places.map((p) => p.id)));
  const hearted = new Set(
    lists.flatMap((l) => l.answers.filter((a) => a.answer === 'like').map((a) => a.placeId)),
  );
  const homes = rows.map((r) => ({
    id: r.id,
    photo: (typeof r.first === 'string' && r.first) || r.cover_url || null,
    price: r.price,
    beds: r.beds,
    baths: r.baths,
    sqft: r.sqft,
    address: r.address,
    community: r.communities?.name ?? null,
    office: r.external_office,
    mls: r.mls_number,
    url:
      r.source === 'fmls_bridge' && r.source_id
        ? `${origin}/v/fmls/${encodeURIComponent(r.source_id)}`
        : null,
    city: r.communities?.city ?? null,
    lat: r.lat,
    lng: r.lng,
    listedAt: (typeof r.listed === 'string' && r.listed) || r.created_at,
    liked: r.community_id !== null && hearted.has(r.community_id),
    picked: r.community_id !== null && picked.has(r.community_id),
    status: typeof r.state === 'string' ? r.state : null,
  }));
  return homes.sort((a, b) => Date.parse(b.listedAt) - Date.parse(a.listedAt));
}

/** Whether this is a home that can be sent: one the app has a page for. */
export async function homeExists(id: string): Promise<boolean> {
  const { data, error } = await createUncachedServiceClient()
    .from('listings')
    .select('id')
    .eq('id', id)
    .maybeSingle();
  if (error) throw new Error(`listings: ${error.message}`);
  return data !== null;
}

/**
 * The homes for sale in the communities of these lists that the client put a
 * heart on, the newest listed first; with no heart yet, in every community of
 * the lists. `liked` says which.
 */
export async function homesForClient(
  pickIds: string[],
): Promise<{ homes: MessageHome[]; liked: boolean }> {
  const lists = await threadLists({ ids: pickIds });
  const names = new Map(lists.flatMap((l) => l.places.map((p) => [p.id, p.name] as const)));
  const hearted = new Set(
    lists.flatMap((l) => l.answers.filter((a) => a.answer === 'like').map((a) => a.placeId)),
  );
  const liked = hearted.size > 0;
  const homes = await activeHomes(liked ? [...hearted] : [...names.keys()]);
  return {
    liked,
    homes: homes
      .sort((a, b) => Date.parse(b.listedAt) - Date.parse(a.listedAt))
      .slice(0, OFFERED)
      .map((h) => ({
        id: h.id,
        photo: h.photo,
        price: h.price,
        beds: h.beds,
        baths: h.baths,
        sqft: h.sqft,
        address: h.address,
        community: names.get(h.communityId) ?? null,
        office: h.office,
        mls: h.mls,
      })),
  };
}
