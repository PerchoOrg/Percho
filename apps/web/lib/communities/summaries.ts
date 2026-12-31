/**
 * Communities by id, each as Saved writes it: its photograph, where it is, its
 * price and the figures above its card (phase1595). The communities' side of
 * `lib/listings/summaries.ts`.
 *
 * Saved asked for each place's whole Explore page to draw that, all at once at
 * every launch: 11 pages for 11 places, 2 to 4 s each and beside the feed's own
 * request. What is here is what the page says, by its rules (`detail.ts`).
 *
 * An id that is not in the answer has no page: the place is gone.
 */
import { withSold } from '@/lib/basic-cards/card';
import { readSold, readStills } from '@/lib/basic-cards/stills';
import { publicCoverImageUrl } from '@/lib/communities/cover';
import { communityGlance } from '@/lib/feed/glance';
import { fetchVerticalVideos } from '@/lib/feed/vertical-videos';
import { type TypedClient, createUncachedServiceClient } from '@/lib/supabase/server';
import { parseCommunityProfile } from '@/lib/zod/community-profile';
import type { CommunityProfile } from '@percho/shared/community-profile';
import type { PlaceGlance } from '@percho/shared/glance';

export interface CommunitySummaryDTO {
  id: string;
  slug: string;
  name: string;
  city: string;
  state: string;
  heroUrl?: string;
  center?: { lat: number; lng: number };
  glance?: PlaceGlance;
  priceRange?: CommunityProfile['priceRange'];
}

const COLUMNS =
  'id, slug, name, city, state, county, status, cover_storage_path, lat, lng, profile';

/** Which of these, none of them `active` yet, have a basic card: those have a page. */
async function withBasicCard(sb: TypedClient, ids: readonly string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  const { data, error } = await sb
    .from('basic_card_places')
    .select('place_id')
    .eq('level', 'community')
    .in('place_id', [...ids]);
  if (error) throw new Error(`basic card places: ${error.message}`);
  return new Set(data.flatMap((r) => (r.place_id ? [r.place_id] : [])));
}

/** In the order asked for. Throws when any of it cannot be read: a place left out reads as gone. */
export async function fetchCommunitySummaries(
  ids: readonly string[],
): Promise<CommunitySummaryDTO[]> {
  if (ids.length === 0) return [];
  // Service role, as the page's own reads of a place with no film are.
  const sb = createUncachedServiceClient();
  const [read, films, stills, sold] = await Promise.all([
    sb
      .from('communities')
      .select(COLUMNS)
      .in('id', [...ids]),
    fetchVerticalVideos(sb, { communityIds: ids }, undefined, false),
    readStills(sb, 'community', ids),
    readSold(sb, ids),
  ]);
  if (read.error) throw new Error(`community summaries: ${read.error.message}`);
  const basic = await withBasicCard(
    sb,
    read.data.filter((r) => r.status !== 'active').map((r) => r.id),
  );
  const byId = new Map(read.data.map((r) => [r.id, r]));
  return ids.flatMap((id) => {
    const r = byId.get(id);
    if (!r?.slug || !r.name || (r.status !== 'active' && !basic.has(id))) return [];
    // A place with no film opens on its basic card's cover, and says what the
    // card says of the homes sold there (phase1554).
    const still = films.byCommunity.has(id) ? undefined : stills.get(id)?.[0];
    const stored = parseCommunityProfile(r.profile);
    const profile = still ? withSold(stored, sold.get(id) ?? null, r.name) : stored;
    const heroUrl =
      still?.url ?? (r.cover_storage_path ? publicCoverImageUrl(r.cover_storage_path) : undefined);
    const glance = communityGlance({ ...r, city: r.city ?? '', profile });
    return [
      {
        id,
        slug: r.slug,
        name: r.name.trim(),
        city: r.city ?? '',
        state: r.state ?? '',
        ...(heroUrl ? { heroUrl } : {}),
        ...(r.lat !== null && r.lng !== null ? { center: { lat: r.lat, lng: r.lng } } : {}),
        ...(glance ? { glance } : {}),
        ...(profile?.priceRange ? { priceRange: profile.priceRange } : {}),
      },
    ];
  });
}
