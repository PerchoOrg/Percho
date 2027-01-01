/**
 * Mobile feed **pool** endpoint (v3, spec-v3 `01-feed.md` §0.2 / §1.7).
 *
 * This is NOT a composed feed. The v3 composition engine is client-side and
 * pure (`apps/mobile/lib/feed/generate-feed.ts`) because §1.7 re-evaluates
 * funnel advance after *every* swipe and §1.9 requires the feed to keep working
 * offline — a round trip per swipe would break the §1.8 flyout→settle window
 * and could not insert a milestone card while offline. So the server's job is
 * to supply eligible *inventory* and to enforce the funnel's data gate.
 *
 *   GET /api/mobile/feed?stage=1&offset=0&limit=12
 *   → { stage, offset, limit, done,
 *       pool: { geoUnits, listings, communities, areas? } }
 *
 * **§0.2 listing hard gate, enforced here as well as on the client.** Defence
 * in depth: the client gate is not the only one, because "no listings before
 * the buyer has told us anything" is the product's core promise, and a stale
 * app build must not be able to break it.
 *   stage 0    → zero listings, full stop.
 *   stage 1–2  → at most ceil(limit/10) tease listings (the §1.7 1-per-10 rate).
 *   stage 3    → previews only inside communities the buyer already liked.
 *   stage 4    → unlocked.
 *
 * **Focus (phase404).** `city=city:suwanee-ga` narrows the pool to that city —
 * its communities and the homes in it; `community=<slug>` to the homes in that
 * community. The buyer liked the place and stepped down a level. Narrowed
 * here, not on the phone: see `lib/feed/pool-focus.ts`. The gate above and
 * `listings=0` apply to a focused pool unchanged.
 *
 * **Words (phase1593).** `words=0`, which the app sends: no card carries what
 * is drawn over its film. The places, the subtitles and the photographers of
 * all of them were 5 of the answer's 7 MB, for the dozen films a buyer plays;
 * the app asks for each as its card comes up (`/api/mobile/film/<uid>`). The
 * score reads a golf course or a lake off a film's places, so `filmTags` says
 * those.
 *
 * **Places (phase1597).** `places=0`: the listings alone, and nothing read for
 * the rest. The app asks for the filmed homes beside the feed.
 *
 * Ask / tradeoff / challenge pools stay client-side static — they have no data
 * dependency, matching this route's original comment ("Ask-cards are NOT
 * injected here. Mobile client owns ask interleaving").
 */

import { type SpotlightBy, spotlightCredits } from '@/lib/agent-films/server';
import { bgmPublicUrl } from '@/lib/bgm/storage';
import { fetchAreaUnits } from '@/lib/cities/area-detail';
import { type CityFilm, fetchCityFilms } from '@/lib/cities/detail';
import type { BrowseCard } from '@/lib/feed/browse-card';
import {
  fetchBrowseCards,
  fetchBrowseCardsByIds,
  fetchBrowseCardsVideosOnly,
} from '@/lib/feed/browse-cards';
import { cityHeat } from '@/lib/feed/city-heat';
import {
  type PoolCommunityDTO,
  fetchCommunityPool,
  fetchCommunityPoolByIds,
  fetchHomesForSale,
} from '@/lib/feed/community-pool';
import {
  type DimPhoto,
  type TaggedPhotoRow,
  pickDimPhotos,
  pickRoomPhotos,
} from '@/lib/feed/dim-photos';
import { fetchNeighborhoodScores } from '@/lib/feed/fetch-neighborhood-scores';
import { type GeoUnitDTO, fetchCityGeoUnits } from '@/lib/feed/geo-units';
import { cityGlance } from '@/lib/feed/glance';
import { type LikedCommunityRef, type PoolListingDTO, gateListings } from '@/lib/feed/listing-gate';
import { listingHighlightDims } from '@/lib/feed/listing-highlights';
import { listingMusic } from '@/lib/feed/listing-music';
import type { NeighborhoodScores } from '@/lib/feed/neighborhood-score';
import {
  cityUnitId,
  filmedInFocus,
  focusCommunities,
  focusGeoUnits,
  listingPlaceFor,
  resolvePoolFocus,
} from '@/lib/feed/pool-focus';
import {
  fetchFilmCuts,
  fetchVerticalVideoListingIds,
  fetchVerticalVideos,
  filmedCommunityIds,
  streamFirstFrameUrl,
  streamManifestUrl,
} from '@/lib/feed/vertical-videos';
import { timed } from '@/lib/site-health/timed';
import {
  createAnonClient,
  createServiceClient,
  createUncachedServiceClient,
} from '@/lib/supabase/server';
import { parseFeedPoolQuery } from '@/lib/zod/feed-pool';
import { parseMobileListingsFlag } from '@/lib/zod/mobile-listings';
import { fmlsStatusLabel } from '@percho/shared/fmls';
import { filmTags } from '@percho/shared/recommend';
import type { DimKey } from '@percho/shared/types';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
// The app waits 20 s for an answer; nothing works on one for longer (phase1129).
export const maxDuration = 20;

const CF_STREAM_BASE = 'https://videodelivery.net';

interface FeedPoolResponse {
  stage: number;
  offset: number;
  limit: number;
  done: boolean;
  pool: {
    geoUnits: GeoUnitDTO[];
    listings: PoolListingDTO[];
    communities: PoolCommunityDTO[];
    /**
     * One detail photograph per preference dimension, for the trade-off card's
     * doors (`lib/feed/dim-photos.ts`). Pool-level rather than per-listing
     * because the card asks about a DIMENSION, not about one home — and eleven
     * entries cost less than tagging every listing's photo set.
     *
     * Omitted entirely when no listing in the page has a tagged photo.
     */
    dimPhotos?: Partial<Record<DimKey, DimPhoto[]>>;
    /**
     * The same photos keyed by ROOM TYPE, for the 26 trade-off questions that
     * carry no lifestyle dim but still name a room ("A home office", "Finished
     * basement"). Resolved from the same query as `dimPhotos` — see
     * `pickRoomPhotos`.
     */
    roomPhotos?: Record<string, DimPhoto[]>;
    /**
     * The metro areas on show, each a unit of level "area" (phase1461,
     * `lib/cities/area-detail.ts`). A field of its own, not more `geoUnits`:
     * an app from before it reads none of them, where it would have drawn an
     * area as a city and opened a city's page for it. Sent whole with the
     * first page of an unfocused pool and with no other — a place's own pool
     * is that place's — and omitted when no area is on show.
     */
    areas?: GeoUnitDTO[];
  };
}

/** Both trade-off photo maps, resolved from one read of `listing_photos`. */
interface DoorPhotos {
  dims: Partial<Record<DimKey, DimPhoto[]>>;
  rooms: Record<string, DimPhoto[]>;
}

const EMPTY_DOOR_PHOTOS: DoorPhotos = { dims: {}, rooms: {} };

const HEADERS = {
  /**
   * Shared-cache only: `s-maxage` is the CDN's, and no `max-age` means the
   * phone itself still asks every time (so a pull-to-refresh is never lying
   * to the buyer about how fresh the pool is).
   *
   * Safe to share because the response is a pure function of the URL —
   * every read in this route is service-role or cookie-less anon, and the
   * two buyer-specific inputs (`cities`, `likedCommunityIds`) are query
   * params, so they are part of the cache key. That is the property the
   * `createAnonClient()` swap above exists to preserve; re-introducing
   * `createClient()` anywhere in this handler would break it and this
   * header would have to go back to `no-store`.
   *
   * Windows kept short on purpose. The owner tests content changes against
   * production (a tour render, a listing edit) and then opens the phone, so
   * the worst case here is 60s of staleness plus a 120s revalidation tail —
   * long enough to be worth caching, short enough that "I just ran it and
   * it isn't there" resolves itself while he is still looking. Append any
   * unused query param to force a MISS.
   */
  'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=120',
  // CORS — mobile hits this from Expo Go / the native app on a different
  // origin. Read-only endpoint, no cookies needed.
  'Access-Control-Allow-Origin': '*',
};

function heroUrlFor(card: BrowseCard): string {
  if (card.mediaKind === 'photo' && card.heroPhotoUrl) return card.heroPhotoUrl;
  if (card.gridCoverUrl) return card.gridCoverUrl;
  const cfId = card.hero?.cfVideoId;
  if (cfId) return `${CF_STREAM_BASE}/${cfId}/thumbnails/thumbnail.jpg?time=1s`;
  return '';
}

/**
 * The video URL a PHONE card may play, from the browse card alone.
 *
 * Deliberately does NOT fall back to `card.hero.cfVideoId`. That field is built
 * by `lib/feed/browse-cards.ts` with `webVideoUid`, which prefers the wide web
 * render — so whenever this fallback fired, the phone played the web cut
 * (owner 2026-08-21: "for listing, we still use web video instead of ios video
 * on ios"). The phone's cut is resolved by `fetchVerticalVideos`, which uses
 * the phone's preference order, and that is the only CF uid allowed through.
 *
 * `externalUrl` survives because it is shape-agnostic: a demo listing ships one
 * file and there is no other render to prefer.
 */
function phoneVideoUrlFor(card: BrowseCard): string | undefined {
  if (card.mediaKind !== 'video') return undefined;
  return card.hero?.externalUrl ?? undefined;
}

function formatBedBathSqft(l: BrowseCard['listing']): string {
  const parts: string[] = [];
  if (l.beds != null) parts.push(`${l.beds} bd`);
  if (l.baths != null) parts.push(`${l.baths} ba`);
  if (l.sqft != null) parts.push(`${l.sqft.toLocaleString()} sqft`);
  return parts.join(' · ');
}

function formatPrice(price: number | null): string {
  if (price == null) return '';
  return `$${price.toLocaleString('en-US')}`;
}

/**
 * @param verticalUid 9:16 stream uid for this listing, when one exists. Preferred
 * over the browse-card hero because that hero resolves to
 * `cf_video_id_landscape` in production — landscape video on a full-bleed 9:16
 * card. See `lib/feed/vertical-videos.ts`.
 */
function projectListing(card: BrowseCard, verticalUid?: string): PoolListingDTO {
  const dims = listingHighlightDims(card.listing.description);
  return {
    id: card.listing.id,
    slug: card.listing.slug,
    address: card.listing.address,
    priceLabel: formatPrice(card.listing.price),
    // The real number alongside the label — §1.6's challenge card cannot round.
    ...(card.listing.price != null ? { price: card.listing.price } : {}),
    bedBathSqft: formatBedBathSqft(card.listing),
    // The numbers behind the display string — the trade-off bank's predicates
    // cannot re-parse "4 bd · 3 ba · 2,853 sqft".
    ...(card.listing.year_built != null ? { yearBuilt: card.listing.year_built } : {}),
    ...(card.listing.sqft != null ? { sqft: card.listing.sqft } : {}),
    ...(card.listing.beds != null ? { beds: card.listing.beds } : {}),
    ...(card.listing.styleTag != null ? { styleTag: card.listing.styleTag } : {}),
    heroUrl: heroUrlFor(card),
    // Coordinates for the card's locality map thumbnail. Both or neither.
    ...(card.listing.lat != null && card.listing.lng != null
      ? { lat: card.listing.lat, lng: card.listing.lng }
      : {}),
    ...(card.listing.mapUrl ? { mapUrl: card.listing.mapUrl } : {}),
    ...(verticalUid
      ? { videoUrl: streamManifestUrl(verticalUid) }
      : phoneVideoUrlFor(card)
        ? { videoUrl: phoneVideoUrlFor(card) }
        : {}),
    /**
     * The community's own fields, ON THE LISTING.
     *
     * The header used to resolve a listing's community by looking
     * `communityId` up in the pool's `communities` array, which only carries
     * communities that have a cover photo — and, under the phone's
     * `videosOnly`, a video. Five of 16,504 qualify today, so a home whose
     * community was not one of those five fell back to its CITY and the
     * header printed the city on both lines (owner, 2026-09-08:
     * 「listing card 还是显示两个 city，如果所有的 listing 都有对应的 community
     * 你要显示出来」). Every listing has a community now; the card carries it
     * rather than hoping the pool does.
     */
    ...(card.community?.slug ? { communityId: card.community.slug } : {}),
    ...(card.community?.name ? { communityName: card.community.name } : {}),
    ...(card.community?.county ? { communityCounty: card.community.county } : {}),
    ...(card.listing.city ? { city: card.listing.city } : {}),
    ...(card.listing.state ? { state: card.listing.state } : {}),
    // Real prose only — an empty array is omitted so the client renders no
    // paragraph rather than an empty block (§3 "real or absent").
    ...(card.listing.description && card.listing.description.length > 0
      ? { description: card.listing.description }
      : {}),
    // The redline's chip row above the CTA. Omitted (not `[]`) when the listing's
    // own copy asserts none of the dims — see lib/feed/listing-highlights.ts.
    ...(dims.length > 0 ? { dims } : {}),
    // >1 only — see the field docs. A "1 Photos" pill is worse than none.
    ...(card.photoCount !== undefined && card.photoCount > 1
      ? { photoCount: card.photoCount }
      : {}),
    ...(card.gallery && card.gallery.length > 1 ? { photos: card.gallery } : {}),
    ...(cityUnitId(card.listing.city, card.listing.state)
      ? { geoUnitId: cityUnitId(card.listing.city, card.listing.state) }
      : {}),
    ...(card.listing.mlsNumber?.trim() ? { mlsNumber: card.listing.mlsNumber.trim() } : {}),
    // VOW 12.3(h) and the listing brokerage, beside the number on the card.
    ...(card.listing.mlsNumber?.trim() && card.listing.fmlsUpdatedAt
      ? { fmlsUpdatedAt: card.listing.fmlsUpdatedAt }
      : {}),
    ...(card.listing.mlsNumber?.trim() && fmlsStatusLabel(card.listing.fmlsStatus)
      ? { fmlsStatus: card.listing.fmlsStatus as string }
      : {}),
    ...(card.agent.isExternal && card.agent.name ? { listAgentName: card.agent.name } : {}),
    ...(card.agent.isExternal && card.agent.office ? { listOfficeName: card.agent.office } : {}),
  };
}

export const GET = timed('/api/mobile/feed', 'GET', async function GET(request: Request) {
  const url = new URL(request.url);
  const {
    stage,
    offset,
    limit,
    videosOnly,
    videoFirst,
    words,
    places,
    likedCommunityIds,
    cities,
    city,
    community,
  } = parseFeedPoolQuery(url);

  // The one place this pool is narrowed to, if the buyer asked for one.
  const focus = await resolvePoolFocus({ city, community });
  if (focus?.kind === 'unknown') {
    // A place we do not have: an empty pool, and nothing read for it.
    const empty: FeedPoolResponse = {
      stage,
      offset,
      limit,
      done: true,
      pool: { geoUnits: [], listings: [], communities: [] },
    };
    return NextResponse.json(empty, { headers: HEADERS });
  }
  const listingPlace = listingPlaceFor(focus);

  // Stage 0 shows no listings at all, so don't pay for the listing query.
  // `listings=0` is the communities-only app (iOS v1.0, phase308): no listing
  // row is read, so neither listings nor the trade-off doors' listing photos
  // can reach the response.
  const needsListingRows = stage > 0 && parseMobileListingsFlag(url);
  // Communities are Stage 3's main card type; earlier stages don't show them.
  const needsCommunities = stage >= 3 && places;
  /**
   * The page of communities in the buyer's cities. Under `videosOnly` the
   * response is every filmed community instead and `done` does not look at
   * the page, so all it is still read for is pairing liked ids with a city
   * for the listing gate — with no listing rows, nothing (phase844). It was
   * read and thrown away on every phone request, and it is what made
   * `cities` part of an answer it did not change.
   */
  const needsCommunityPage = needsCommunities && (!videosOnly || needsListingRows);
  const filmsClient = createUncachedServiceClient();

  /**
   * Which cut each community plays, first and alone: it names the filmed
   * communities, so their rows, their homes and their Spotlights' agents are
   * read beside the shot lists. One after another until phase1590, the four
   * were most of the phone's wait.
   */
  const focused = focus ? filmedInFocus(filmsClient, focus) : null;
  const filmCuts = !places
    ? Promise.resolve(null)
    : focused
      ? focused.then((communityIds) => fetchFilmCuts(filmsClient, communityIds))
      : fetchFilmCuts(filmsClient);
  /**
   * `videoFirst` and `videosOnly` both have to FETCH the video-bearing
   * communities — reordering the page is not enough.
   *
   * Owner on device (2026-08-02): 「ios上测试dev sampler里一条带视频的community都
   * 没有看到」. The community pool is ordered by `name` and read as
   * `offset=0, limit=12`, and the only community with a ready video today is
   * Ashley Crossing — **~280th alphabetically**. Sorting had nothing to hoist
   * because the row was never in the page.
   *
   * `videosOnly` had the same hole in the other direction: the flag that
   * promises "only cards with video" still shipped 12 photo-only community
   * cards (owner 2026-08-21: "only show cards with videos, either community
   * or listing").
   */
  const needsFilmed = needsCommunities && (videosOnly || videoFirst);
  const filmedIds = needsFilmed ? filmCuts.then(filmedCommunityIds) : Promise.resolve([]);

  const [
    pageRows,
    cityUnits,
    communities,
    verticalVideos,
    cityFilms,
    areas,
    filmedCommunities,
    filmedHomes,
    credits,
  ] = await Promise.all([
    needsListingRows
      ? videosOnly
        ? fetchBrowseCardsVideosOnly(offset, limit, listingPlace)
        : fetchBrowseCards(offset, limit, listingPlace)
      : Promise.resolve([] as BrowseCard[]),
    places ? fetchCityGeoUnits() : Promise.resolve([]),
    needsCommunityPage
      ? focus?.kind === 'community'
        ? fetchCommunityPoolByIds([focus.communityId])
        : // A focused city pages its own communities, not the metro's.
          fetchCommunityPool({
            offset,
            limit,
            cities: focus?.kind === 'city' ? [focus.city] : cities,
          })
      : Promise.resolve([] as PoolCommunityDTO[]),
    // Needed for both listings and communities. Uncached, so a new or
    // re-cut film reaches the phone (phase312). A place's own pool reads that
    // place's films, and no other's (phase1129).
    focused
      ? focused.then((communityIds) =>
          fetchVerticalVideos(
            filmsClient,
            { communityIds, listings: needsListingRows },
            filmCuts,
            words,
          ),
        )
      : fetchVerticalVideos(filmsClient, undefined, filmCuts, words),
    !places || (focus && !focus.unitId)
      ? Promise.resolve(new Map<string, CityFilm>())
      : fetchCityFilms(filmsClient, focus?.unitId, words),
    // Uncached like the films, and a function of the URL alone like the rest.
    places && focus === null && offset === 0
      ? fetchAreaUnits(filmsClient, words)
      : Promise.resolve([]),
    filmedIds.then(fetchCommunityPoolByIds),
    // The homes each community's own deck holds (phase783). Counted whatever
    // `listings` says: a number is not a listing, and the card's "Homes"
    // button is drawn from it.
    filmedIds.then(fetchHomesForSale),
    // A community whose film is an agent's Spotlight credits the agent on its
    // card (phase442).
    needsCommunities
      ? filmCuts.then((cuts) =>
          spotlightCredits((cuts?.rows ?? []).flatMap((r) => r.agent_film_id ?? [])),
        )
      : Promise.resolve(new Map<string, SpotlightBy>()),
  ]);

  /**
   * `videoFirst` has to FETCH the video-bearing listings, not just sort the page.
   *
   * First attempt only reordered `pageRows`, which changed nothing: the six
   * listings with a 9:16 video are not in the newest-first first page at all, so
   * there was nothing to move. Sorting a page you have cannot surface a row you
   * did not fetch — the reason this needs its own read.
   */
  let rows = pageRows;
  // Not under a focus: the filmed listings are the metro's, not the place's.
  if (needsListingRows && videoFirst && !videosOnly && focus === null) {
    const videoIds = await fetchVerticalVideoListingIds();
    const videoCards = videoIds.length > 0 ? await fetchBrowseCardsByIds(videoIds) : [];
    const seen = new Set(videoCards.map((c) => c.listing.id));
    rows = [...videoCards, ...pageRows.filter((c) => !seen.has(c.listing.id))];
  }

  // The buyer's liked-community ids arrive without their cities, so pair each
  // id with a city when we can. `cities` is the funnel's current city scope,
  // which is where the liked communities came from.
  const liked: LikedCommunityRef[] = likedCommunityIds.map((id) => {
    const match = communities.find((c) => c.id === id || c.slug === id);
    return match?.city ? { id, city: match.city } : { id };
  });
  // With no id/city pairing available, fall back to the funnel's city scope so
  // Stage 3 still previews listings in the areas the buyer narrowed to.
  const likedRefs: LikedCommunityRef[] =
    liked.length > 0 ? liked : cities.map((city) => ({ id: `city:${city}`, city }));

  const bgmUrlByListing = new Map(
    rows.flatMap((card) => {
      const [vibe, file] = (card.listing.bgmPath ?? '').split('/');
      return vibe && file ? [[card.listing.id, bgmPublicUrl(vibe, file)] as const] : [];
    }),
  );

  const projected = rows.map((card) =>
    projectListing(card, verticalVideos.byListing.get(card.listing.id)),
  );

  // Dev-only reordering (§ see `videoFirst` in lib/zod/feed-pool.ts): surface the
  // cards that actually have a 9:16 video so video playback is testable without
  // swiping through the whole photo-only pool. Order within each group is
  // preserved, so this only moves cards forward — it never invents or drops any.
  const ordered = videoFirst
    ? [...projected.filter((l) => l.videoUrl), ...projected.filter((l) => !l.videoUrl)]
    : projected;

  /**
   * Gate BEFORE the two listing reads, not after.
   *
   * `gateListings` decides what survives from `stage`, `limit` and the buyer's
   * liked communities — it never reads `scores` — so the set it returns is the
   * same whichever side of the reads it runs on. Moving it up buys two things:
   * both reads now query only the ids that will actually ship (stage 1 ships 2
   * of 12), and neither sits behind the other's `await`.
   */
  const gated = gateListings(ordered, stage, limit, likedRefs);

  /**
   * The listing tails, in parallel.
   *
   * They share no data — all are keyed off `gated` — but until phase256 they
   * ran end to end with the communities' read, four round trips deep. Measured
   * against production that was most of the endpoint's ~2s, and the phone shows
   * a skeleton for the whole of it (owner, 2026-09-08: 「这个页面卡几秒然后才渲染
   * card」).
   *
   * All of them degrade instead of throwing: scores and trade-off doors
   * are decoration on a card whose price, photo and address are the real
   * payload, so a failed POI or photo read must never turn a cosmetic panel
   * into a blank feed.
   */
  const [scoresByListing, doorPhotos, musicByListing] = await Promise.all([
    (async (): Promise<Map<string, NeighborhoodScores>> => {
      if (!needsListingRows || gated.length === 0) return new Map();
      try {
        return await fetchNeighborhoodScores(
          // Service role, deliberately: RLS caps anon at `status = 'approved'`,
          // which on real data is 4 of 161 links. See the module header — this
          // returns aggregates only, never POI names.
          createServiceClient(),
          gated.map((l) => l.id),
        );
      } catch (err) {
        console.warn(
          '[feed] neighborhood scores unavailable, serving cards without them:',
          err instanceof Error ? err.message : err,
        );
        return new Map();
      }
    })(),
    /**
     * One detail photo per preference dimension, for the trade-off card's
     * doors. One extra query on ids we already hold, run only when the page
     * actually carries listings.
     *
     * Deliberately NOT threaded through `browse-cards.ts`: that module serves
     * the web app too, and its photo query is shaped for the carousel. This
     * concern is the mobile feed's alone.
     */
    (async (): Promise<DoorPhotos> => {
      if (gated.length === 0) return EMPTY_DOOR_PHOTOS;
      try {
        /**
         * Anon + RLS, the same way `browse-cards.ts` reads this table — but the
         * COOKIE-LESS client, which is what makes the shared cache below safe.
         *
         * `createClient()` reads the auth cookie, so this response could vary
         * by caller and a CDN entry populated by one visitor could be served to
         * the next. Nothing else in this route touches a session: every other
         * read is service-role or plain-anon, and the whole response is now a
         * function of the URL alone.
         */
        const supabase = createAnonClient();
        const { data: taggedPhotos } = await supabase
          .from('listing_photos')
          .select('listing_id, storage_path, enhanced_path, enhanced_status, ai_tags')
          .in(
            'listing_id',
            gated.map((l) => l.id),
          )
          // `ai_tags` is filtered in `pickDimPhotos`, not here: a `.not(... is
          // null)` on a Json column makes supabase-js widen the row type to
          // `never`, and the untagged rows are cheap to skip in JS.
          .eq('status', 'ready')
          /**
           * Deterministic order, because `pickDimPhotos` takes the FIRST row
           * that matches a dimension.
           *
           * Without this the pick is whatever order Postgres happened to
           * return, which is not a guarantee — phase256 measured the endpoint
           * before and after its own refactor and found `geoUnits`, `listings`
           * and `communities` byte-identical while a trade-off door swapped
           * between two photos of the same room, both tagged a week earlier.
           * Nothing about the data had changed; the row order had.
           *
           * It matters more now than it did: with `s-maxage` above, an
           * arbitrary pick gets frozen at the edge for a minute rather than
           * varying quietly. `sort_order` is the agent's own ordering of the
           * set, so first-by-sort_order is also the better photo; `id` breaks
           * ties so the result is total.
           */
          .order('sort_order', { ascending: true })
          .order('id', { ascending: true });

        if (!taggedPhotos || taggedPhotos.length === 0) return EMPTY_DOOR_PHOTOS;
        const dimsByListing = new Map<string, readonly DimKey[]>(
          gated.filter((l) => l.dims !== undefined).map((l) => [l.id, l.dims as DimKey[]]),
        );
        const rows = taggedPhotos as TaggedPhotoRow[];
        return { dims: pickDimPhotos(rows, dimsByListing), rooms: pickRoomPhotos(rows) };
      } catch (err) {
        console.warn('[feed] door photos unavailable', err);
        return EMPTY_DOOR_PHOTOS;
      }
    })(),
    /**
     * The home card's music (phase537): the track each home's tour was cut
     * to. The card shows photos now, not the film, but the film's choice of
     * music (`chooseListingBgm`: price and year built) still fits the home.
     * Decoration — a failed read ships the card silent.
     */
    (async (): Promise<Map<string, string>> => {
      if (gated.length === 0) return new Map();
      try {
        const { data } = await filmsClient
          .from('listing_tour_assemblies')
          .select('listing_id, bgm, created_at')
          .in(
            'listing_id',
            gated.map((l) => l.id),
          )
          .eq('status', 'ready')
          .not('bgm', 'is', null)
          .order('created_at', { ascending: false });
        return listingMusic(data ?? []);
      } catch (err) {
        console.warn('[feed] listing music unavailable', err);
        return new Map();
      }
    })(),
  ]);

  const listings = gated.map((l) => {
    const s = scoresByListing.get(l.id);
    // A home with no tour carries the track chosen for it at import (phase783).
    const musicUrl = musicByListing.get(l.id) ?? bgmUrlByListing.get(l.id);
    return { ...l, ...(s ? { scores: s } : {}), ...(musicUrl ? { musicUrl } : {}) };
  });

  // `videosOnly` keeps ONLY the filmed ones; `videoFirst` keeps the rest behind them.
  const filmed = new Set(filmedCommunities.map((c) => c.id));
  const communityRows =
    needsFilmed && videosOnly
      ? filmedCommunities
      : [...filmedCommunities, ...communities.filter((c) => !filmed.has(c.id))];
  // Without `videosOnly` a page holds communities that have no film too (the
  // dev sampler and an app from before the flag).
  const homesForSale = videosOnly
    ? filmedHomes
    : await fetchHomesForSale(communityRows.map((c) => c.id));

  // The community's city unit, derived exactly as a listing's is above. The
  // DTO has always declared `geoUnitId` and never carried it, so the phone had
  // no map target for a community card and the header drew no Map button
  // (owner, 2026-09-07). It also means a right-swipe on a community credits
  // its city, which it never did.
  const communityRowsWithGeo = communityRows.map((c) => {
    const geoUnitId = cityUnitId(c.city, c.state);
    return geoUnitId ? { ...c, geoUnitId } : c;
  });
  // Attach vertical video to communities too. `CommunityFace` already renders
  // `CardVideo` when `videoUrl` is set; the DTO just never carried the field.
  const communitiesWithVideo = communityRowsWithGeo.map((row) => {
    const homes = homesForSale.get(row.id);
    const c = homes ? { ...row, homesForSale: homes } : row;
    // A card that draws its own last page plays the film without its end card
    // (phase678), so the film's sound ends where the film does.
    const body = verticalVideos.bodyByCommunity.get(c.id);
    const uid = body?.uid ?? verticalVideos.byCommunity.get(c.id);
    if (uid) {
      // The dashed progress bar's structure — `segmentsByCommunity` is
      // populated from the same row that produced this uid.
      const segments = body?.segments ?? verticalVideos.segmentsByCommunity.get(c.id);
      const subtitles = verticalVideos.subtitlesByCommunity.get(c.id);
      const frameCredits = verticalVideos.creditsByCommunity.get(c.id);
      const shows = filmTags(c.name, verticalVideos.ownPlacesByCommunity.get(c.id) ?? []);
      const filmId = verticalVideos.agentFilmByCommunity.get(c.id);
      const spotlightBy = filmId ? credits.get(filmId) : undefined;
      return {
        ...c,
        videoUrl: streamManifestUrl(uid),
        posterUrl: streamFirstFrameUrl(uid),
        // What the card draws of a place, and no more: it is every film's. What
        // the place is and where on the map stopped being sent in phase1590.
        ...(segments && segments.length > 0
          ? {
              tourSegments: segments.map(({ name, endFraction, distance }) => ({
                name,
                endFraction,
                ...(distance ? { distance } : {}),
              })),
            }
          : {}),
        ...(shows.length > 0 ? { filmTags: shows } : {}),
        ...(subtitles ? { subtitles } : {}),
        ...(frameCredits ? { frameCredits } : {}),
        ...(spotlightBy ? { spotlightBy } : {}),
        ...(spotlightBy && verticalVideos.portraitCommunities.has(c.id)
          ? { spotlightPortrait: true as const }
          : {}),
      };
    }
    return c;
  });
  // Belt and braces: the id lists above come from two different tables, and a
  // row can be listed there and still resolve to no playable URL. `videosOnly`
  // is a promise about what the buyer sees, so it is enforced on the thing the
  // buyer actually gets.
  const videoBearing = videosOnly
    ? communitiesWithVideo.filter((c) => c.videoUrl)
    : communitiesWithVideo;
  const orderedCommunities = focusCommunities(
    videoFirst
      ? [...videoBearing.filter((c) => c.videoUrl), ...videoBearing.filter((c) => !c.videoUrl)]
      : // `videoBearing`, not `communitiesWithVideo` — the un-sorted branch has to
        // honour the filter too, or `videosOnly` would only work with `videoFirst`.
        videoBearing,
    // Last, on what the buyer actually gets: `videosOnly` and `videoFirst`
    // read every filmed community in the metro whatever the page was.
    focus,
  );

  // A city with a film plays it on its card and opens its page (phase327). Its
  // poster is the film's own first frame: the view's `hero_storage_path` is the
  // cover of whichever community sorts first, which is not a picture of the city.
  const geoUnits = focusGeoUnits(cityUnits, focus).map((unit) => {
    const film = cityFilms.get(unit.id);
    if (!film) return unit;
    const glance = cityGlance(film.place);
    const heat = cityHeat({ sales: film.place.price?.sales, people: film.place.people });
    return {
      ...unit,
      videoUrl: film.videoUrl,
      citySlug: film.slug,
      ...(film.segments.length > 0 ? { tourSegments: film.segments } : {}),
      // No `tourChapters` since phase1410: an app from before it draws a city
      // film's named parts down the card's left edge when it is given them, and
      // the community card's bar along the foot when it is not.
      ...(film.subtitles.length > 0 ? { subtitles: film.subtitles } : {}),
      ...(film.frameCredits.length > 0 ? { frameCredits: film.frameCredits } : {}),
      heroUrl: film.posterUrl,
      ...(glance ? { glance } : {}),
      ...(heat ? { heat } : {}),
    };
  });

  const body: FeedPoolResponse = {
    stage,
    offset,
    limit,
    // `done` tracks the underlying inventory scan, NOT the gated listing count:
    // stage 1 returns 2 of 12 rows by design, and reporting done=false there
    // would make the client loop forever trying to fill a page. Without
    // listings the scan is the community page — except under `videosOnly`,
    // which returns every filmed community on every page.
    done: needsListingRows
      ? rows.length < limit
      : !needsCommunities || videosOnly || communities.length < limit,
    pool: {
      geoUnits,
      listings,
      communities: orderedCommunities,
      ...(Object.keys(doorPhotos.dims).length > 0 ? { dimPhotos: doorPhotos.dims } : {}),
      ...(Object.keys(doorPhotos.rooms).length > 0 ? { roomPhotos: doorPhotos.rooms } : {}),
      ...(areas.length > 0 ? { areas } : {}),
    },
  };

  return NextResponse.json(body, { headers: HEADERS });
});
