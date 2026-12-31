/**
 * Community detail — what backs the card's "Why people love it →" CTA.
 *
 * ── Why this file exists ────────────────────────────────────────────────────
 *
 * The community card has drawn that CTA since the 2026-07-30 redline, and the
 * feed screen deliberately did NOT pass an `onExplore` handler, on this comment:
 *
 *   "There is no community destination in this app to send it to. Passing a
 *    handler would ship a button that lands on an empty screen, so none is
 *    passed and the CTA is not rendered."
 *
 * That was the right call then and the owner closed it on 2026-08-02:
 * 「最后还有why people love it的跳转button」. So this is the destination, and it is
 * scoped to exactly what the button promises — WHY residents love this place —
 * not to spec-v3 §3.3's full six-section explore page.
 *
 * ── Why not the §3.3 explore page ──────────────────────────────────────────
 *
 * §3.3 wants Vibe + 四柱 (safety / schools / convenience / potential) + Homes.
 * Measured against the live DB on 2026-08-02, none of the four pillars has data:
 *
 *   crime / school ratings / commute times   no column, no table
 *   `community_pois` (the 便 pillar's POIs)   175 rows for **1** of 8,679
 *                                            communities (Ashley Crossing)
 *   `median_home_value`                      **0** of 8,679 populated
 *   listings with a `community_id`            **3** of 260 active
 *
 * §3.4's own rule is 「缺数据显示 "–" 不编造」 — a page of four "not enough data"
 * grades is not a destination. What we DO have, at 90.7% / 97.5% / 91.0%, is the
 * resident-stated `attributes`, `interests` and the demographic figures, which is
 * precisely the material the CTA's own words point at. So this page renders the
 * card's three reason tiles in full, PLUS every other reason the community stated
 * that the card had no room for, each with its evidence.
 *
 * §3.3 remains the target once a pillar has data behind it. This is not a
 * placeholder for it: it is the honest page for the button the card actually has.
 */

import { type SpotlightBy, spotlightCredits } from '@/lib/agent-films/server';
import { type SoldRow, type Still, withSold } from '@/lib/basic-cards/card';
import { basicPlace, coverPhoto, readSold, readStills } from '@/lib/basic-cards/stills';
import { fetchCityPage } from '@/lib/cities/city-page';
import { fetchPriceTrend } from '@/lib/cities/home-prices';
import { cityPlace, communityPlace, zipPlace } from '@/lib/cities/home-values';
import { publicCoverImageUrl } from '@/lib/communities/cover';
import { fetchFilmPhotoCredits } from '@/lib/communities/film-credits';
import { dedupeLabels } from '@/lib/communities/labels';
import { type CommunityPhotoDTO, fetchCommunityPhotos } from '@/lib/communities/photos';
import { type PoliceCrime, fetchPolice, policeCrimeOf } from '@/lib/communities/police';
import { type CommunityReviewsDTO, fetchCommunityReviews } from '@/lib/communities/reviews';
import { fetchVisit } from '@/lib/communities/visit';
import { fetchPoiCounts } from '@/lib/feed/community-pool';
import { communityGlance } from '@/lib/feed/glance';
import type { TourSegment } from '@/lib/feed/tour-segments';
import {
  fetchVerticalVideos,
  streamManifestUrl,
  streamPosterUrl,
} from '@/lib/feed/vertical-videos';
import { createUncachedAnonClient, createUncachedServiceClient } from '@/lib/supabase/server';
import { parseCommunityProfile } from '@/lib/zod/community-profile';
import type { CityDetailDTO } from '@percho/shared/city';
import type { CommunityProfile } from '@percho/shared/community-profile';
import type { PlaceGlance } from '@percho/shared/glance';
import type { PriceTrend } from '@percho/shared/price-trend';
import type { FilmSubtitle } from '@percho/shared/subtitles';
import {
  type CommunityReason,
  communityReasons,
  communityReasonsAll,
} from '../feed/community-reasons';

/** One demographic figure, with the label the screen prints. */
export interface CommunityStatDTO {
  label: string;
  value: string;
}

/** How many real places of one kind this community has near it. */
export interface CommunityNearbyDTO {
  /** `community_pois.intent_bucket`; the phone owns the display label. */
  bucket: string;
  count: number;
}

/**
 * Buckets the page will NOT chart, and why. Everything else is charted.
 *
 * `other` is the tagger's shrug — a bar labelled "Other 3" measures nothing.
 * `asian_community` is left out on the same reasoning `community-reasons.ts`
 * refuses `avg_income`: a demographic-sounding label on a neighbourhood page
 * steers buyers by proxy, and unlike "39 restaurants" it is not obvious from
 * the label what was counted. It is 3 rows across the whole table today. If a
 * future seed makes these places legible (Asian grocers, say), chart them
 * under that name rather than under a community's name.
 */
const NEARBY_BUCKET_DENYLIST = new Set(['other', 'asian_community']);

/** One of a community's films, as its page lists it (phase515). */
export interface CommunityFilmDTO {
  videoUrl: string;
  posterUrl: string;
  tourSegments?: TourSegment[];
  /**
   * This film's own Photos wall (phase626) — the page's `photos` are those of
   * the film it opens on, and a buyer who picks another film should page
   * through that one's. Absent when it has none.
   */
  photos?: CommunityPhotoDTO[];
  /** True for an agent's Spotlight; absent for Percho's own film. */
  spotlight?: true;
  /** The Spotlight's agent — absent when they keep their name off it. */
  by?: SpotlightBy;
  /** The agent's talking portrait is burned into it (phase475, phase858). */
  portrait?: true;
}

export interface CommunityDetailDTO {
  id: string;
  slug: string;
  name: string;
  city: string;
  state: string;
  /** Its city's page, where there is one, and the city's photograph (phase1612). */
  cityPage?: { slug: string; photo?: string };
  /**
   * Absent when the row has no cover photo — about half of them, and since
   * the map's community dots (phase277) every one of those is reachable.
   * The phone shows the community's initial in the hero slot instead.
   */
  heroUrl?: string;
  /**
   * Where the community is (`communities.lat` / `lng`) — the Saved tab's map
   * view places a save by it (phase386). Absent when the row has no point.
   */
  center?: { lat: number; lng: number };
  /**
   * Where Directions takes a buyer (phase1605, `visit.ts`): a street its homes
   * stand on, which `center` need not be. Absent where none of its own is known.
   */
  visit?: { lat: number; lng: number };
  /**
   * The community's video, chosen by the SAME priority the feed card uses
   * (`fetchVerticalVideos`): its ready assembled tour on Cloudflare Stream
   * (HLS manifest URL), and nothing else. The card and this page must play
   * the same film — a buyer who taps Explore mid-tour and lands on a
   * different video reads it as a bug.
   */
  videoUrl?: string;
  /**
   * One entry per PLACE the film visits, in film order — same rows the feed
   * card's dashed bar is drawn from. Present only when `videoUrl` is the
   * assembled tour, because only `tour_assemblies` records what the film is
   * made of.
   */
  tourSegments?: TourSegment[];
  /**
   * The film without its end card, and its own segments — what the feed card
   * plays for a community that draws its own last page (phase678). The phone's
   * page plays this one too, so both end the same way (phase681; owner:
   * 「用一样的视频和结尾」). Absent when there is no such cut.
   */
  bodyVideoUrl?: string;
  bodyTourSegments?: TourSegment[];
  /**
   * The subtitles of the film `videoUrl` / `bodyVideoUrl` is (phase990) — one
   * timeline, the two cuts being one length for Percho's films. Absent for a
   * Spotlight and for a film with none.
   */
  subtitles?: FilmSubtitle[];
  /**
   * Who took each Google photo the film shows, timed as the subtitles are —
   * credited on the frame (phase1067, `lib/feed/photo-credits.ts`).
   */
  frameCredits?: FilmSubtitle[];
  /**
   * When `videoUrl` is an agent's Spotlight (a community with no film of
   * Percho's): its agent, absent when they keep their name off it, and whether
   * it carries their talking portrait — the feed card's `spotlightBy` /
   * `spotlightPortrait`, so the page credits the film the card did (phase858).
   */
  videoBy?: SpotlightBy;
  videoPortrait?: true;
  /**
   * Every film of the community when it has more than one (phase515): Percho's
   * own first, then each agent's Spotlight, the earliest live first. The page
   * lists them under the name and plays the one tapped; it opens on the one
   * whose `videoUrl` is the page's. Absent for a community with one film.
   */
  films?: CommunityFilmDTO[];
  /** `communities.description` — authored prose. Omitted when absent. */
  blurb?: string;
  /**
   * The three the CARD shows, in the same rarity-first order, so the page opens
   * on what the user just tapped rather than on a different three.
   */
  topReasons: CommunityReason[];
  /**
   * Every OTHER reason this community stated, same ranking, same evidence rule.
   * This is the page's reason to exist — the card can only hold three.
   */
  moreReasons: CommunityReason[];
  /**
   * Demographic figures, only the ones this row actually has. Never zero-filled:
   * `median_home_value` is NULL on all 8,679 rows and so is never in this list.
   */
  stats: CommunityStatDTO[];
  /**
   * Counts of real places by kind, biggest first — "39 restaurants, 31 shops,
   * 22 schools". Already fetched for the reason tiles' evidence; sent whole so
   * the page can chart it (owner 2026-09-05: "with numbers as much as
   * possible, text is not preferred"). Empty for the 8,678 communities with no
   * POI rows, which is a section the page simply does not draw.
   */
  nearby: CommunityNearbyDTO[];
  /**
   * Nextdoor's per-neighbourhood interest ranking, verbatim and in order. This is
   * the evidence behind every "#N resident interest" sub-line on the reasons
   * above, so the page shows the source rather than asking to be believed.
   */
  interests: string[];
  /** Approved resident reviews (phase E). Absent until one is approved. */
  reviews?: CommunityReviewsDTO;
  /**
   * Google authors of the photos the film is cut from, in film order
   * (`lib/communities/film-credits.ts`). Absent when the film has none.
   */
  photoCredits?: string[];
  /**
   * The community's photos as stills (phase572): the film's own, then the
   * chosen ones it left out — `lib/communities/photos.ts`. Absent when none.
   */
  photos?: CommunityPhotoDTO[];
  /**
   * What the explore page says (`communities.profile`, phase339): the verdict
   * and the tiles. Absent for a community nobody has researched yet — the
   * phone then draws the page it always drew.
   */
  profile?: CommunityProfile;
  /**
   * The violent crime its city's police reported, for the page's Crime section
   * (phase1540; owner, 2026-12-29: 「加上暴力犯罪 … 不要去主观评价安全性的高低，
   * 给真实的数据」). The city's figure and said to be one — no community has a
   * figure of its own. Absent where the city has none (`cityViolentCrime`) and
   * for a community nobody has researched: its page has no sections.
   */
  cityCrime?: NonNullable<CityDetailDTO['violentCrime']>;
  /**
   * The violent crime reported by the force that serves this community — its
   * city's inside the limits, the county's outside them (phase1563; owner,
   * 2026-12-30: 「可以按照你的来」, of showing whichever police force has it) —
   * and whose it is. `cityCrime` above stays for the app before it, which
   * prints the city of the address over the figure: sent only where that is
   * the force.
   */
  policeCrime?: PoliceCrime;
  /**
   * What homes have cost month by month (phase1596): what sold in the
   * community, its ZIP's values (its city's where the ZIP has none) and the
   * metro area's beside them. For the app alone, and with a profile: its
   * Price section draws them.
   */
  priceTrend?: PriceTrend;
  /**
   * The figures the feed card prints above this community (phase404.23) —
   * built by the same `communityGlance`, so the Saved tab's line and the card
   * say the same thing. Absent when the row has no city.
   */
  glance?: PlaceGlance;
}

type DetailRow = {
  id: string;
  slug: string;
  name: string;
  city: string | null;
  state: string | null;
  county?: string | null;
  zip?: string | null;
  description: string | null;
  cover_storage_path: string | null;
  attributes: string[] | null;
  interests: string[] | null;
  residents_count: string | number | null;
  homeowners_pct: string | number | null;
  avg_age: string | number | null;
  lat?: number | null;
  lng?: number | null;
};

const COLUMNS =
  'id, slug, name, city, state, county, zip, description, cover_storage_path, attributes, interests, residents_count, homeowners_pct, avg_age, lat, lng';

/**
 * One community by id or slug, or `null`.
 *
 * Accepts both for the same reason the listing endpoint does: the feed card
 * carries an id, a shared link carries a slug.
 */
export async function fetchCommunityDetail(
  idOrSlug: string,
  /** The app: a community with no film opens on its basic card's cover (phase1554). */
  opts: { basic?: boolean } = {},
): Promise<CommunityDetailDTO | null> {
  // Uncached (phase436.1): through Next's fetch cache the row was pinned to its
  // first read — St. Ives' city, corrected from Duluth to Johns Creek, still
  // read Duluth here while its profile (read uncached below) had already moved.
  const supabase = createUncachedAnonClient();
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(idOrSlug);

  const { data, error } = await supabase
    .from('communities')
    .select(COLUMNS)
    .eq('status', 'active')
    .eq(isUuid ? 'id' : 'slug', idOrSlug)
    .maybeSingle();

  if (error) throw new Error(`community detail fetch failed: ${error.message}`);
  const row = (data ?? (opts.basic ? await rowOffShow(idOrSlug) : null)) as DetailRow | null;
  if (!row) return null;
  // Counts of real places, fetched here too so this page cannot show WEAKER
  // facts than the tile the user tapped to reach it.
  const [poiCounts, videos, reviews, stored, basic, police, visit, priceTrend, cityPage] =
    await Promise.all([
      fetchPoiCounts(supabase, [row.id]),
      // Uncached, so a re-cut film reaches this page — see `fetchVerticalVideos`.
      fetchVerticalVideos(createUncachedServiceClient(), { communityIds: [row.id] }),
      fetchCommunityReviews(supabase, row.id),
      fetchCommunityProfile(row.id),
      opts.basic ? readBasic(row.id) : { stills: [], sold: null },
      fetchPolice(row.id),
      fetchVisit(row.id),
      opts.basic
        ? fetchPriceTrend(createUncachedServiceClient(), [
            communityPlace(row.id),
            ...(row.zip ? [zipPlace(row.zip)] : []),
            ...(row.city && row.state ? [cityPlace(row.city, row.state)] : []),
          ])
        : undefined,
      opts.basic ? fetchCityPage(row.city, row.state) : undefined,
    ]);
  // The winning-uid rule lives in `fetchVerticalVideos`; re-deciding it here
  // would let this page and the feed card disagree about which film is "the"
  // tour.
  const uid = videos.byCommunity.get(row.id);
  const all = videos.filmsByCommunity.get(row.id) ?? [];
  // A place with no film opens on its basic card's cover, and says what
  // the card says of the homes sold there (phase1554).
  const stills = uid ? [] : basic.stills;
  const [firstStill] = stills;
  const profile = firstStill ? withSold(stored, basic.sold, row.name) : stored;
  const listed = all.length > 1 ? all : [];
  const videoUrl = uid ? streamManifestUrl(uid) : null;
  const ownSpotlight = uid ? videos.agentFilmByCommunity.get(row.id) : undefined;
  const [photoCredits, photos, credits, otherWalls] = await Promise.all([
    fetchFilmPhotoCredits(uid),
    firstStill ? coverPhoto(stills) : fetchCommunityPhotos(row.id, uid),
    spotlightCredits([
      ...listed.flatMap((f) => (f.agentFilmId ? [f.agentFilmId] : [])),
      ...(ownSpotlight ? [ownSpotlight] : []),
    ]),
    // Each listed film's own wall; the one the page opens on is `photos`.
    Promise.all(listed.map((f) => (f.uid === uid ? null : fetchCommunityPhotos(row.id, f.uid)))),
  ]);
  const films = listed.map((f, i): CommunityFilmDTO => {
    const by = f.agentFilmId ? credits.get(f.agentFilmId) : undefined;
    const wall = otherWalls[i] ?? photos;
    return {
      videoUrl: streamManifestUrl(f.uid),
      posterUrl: streamPosterUrl(f.uid),
      ...(f.segments.length > 0 ? { tourSegments: f.segments } : {}),
      ...(wall.length > 0 ? { photos: wall } : {}),
      ...(f.agentFilmId ? { spotlight: true as const } : {}),
      ...(by ? { by } : {}),
      ...(f.agentFilmId && f.portrait ? { portrait: true as const } : {}),
    };
  });
  const videoBy = ownSpotlight ? credits.get(ownSpotlight) : undefined;
  const segments = uid ? videos.segmentsByCommunity.get(row.id) : undefined;
  const subtitles = uid ? videos.subtitlesByCommunity.get(row.id) : undefined;
  const frameCredits = uid ? videos.creditsByCommunity.get(row.id) : undefined;
  // The feed's rule (`/api/mobile/feed`): the body cut only where the card
  // draws its own last page.
  const body = videos.bodyByCommunity.get(row.id);
  const detail = projectCommunityDetail(row, poiCounts[row.id], videoUrl, segments);
  if (!detail) return detail;
  const glance = communityGlance({
    city: row.city ?? '',
    state: row.state,
    county: row.county,
    lat: row.lat,
    lng: row.lng,
    profile,
  });
  const policeCrime = profile ? policeCrimeOf(police) : undefined;
  const cityCrime =
    policeCrime?.level === 'city' && policeCrime.place === row.city ? policeCrime : undefined;
  return {
    ...detail,
    ...(visit ? { visit } : {}),
    ...(cityPage ? { cityPage } : {}),
    ...(firstStill ? { heroUrl: firstStill.url } : {}),
    ...(reviews ? { reviews } : {}),
    ...(profile ? { profile } : {}),
    ...(cityCrime ? { cityCrime } : {}),
    ...(policeCrime ? { policeCrime } : {}),
    ...(profile && priceTrend ? { priceTrend } : {}),
    ...(glance ? { glance } : {}),
    ...(films.length > 0 ? { films } : {}),
    ...(videoBy ? { videoBy } : {}),
    ...(ownSpotlight && videos.portraitCommunities.has(row.id)
      ? { videoPortrait: true as const }
      : {}),
    ...(body ? { bodyVideoUrl: streamManifestUrl(body.uid), bodyTourSegments: body.segments } : {}),
    ...(subtitles ? { subtitles } : {}),
    ...(frameCredits ? { frameCredits } : {}),
    // A credit with no film on the page would credit nothing the buyer sees.
    ...(detail.videoUrl && photoCredits.length > 0 ? { photoCredits } : {}),
    ...(photos.length > 0 ? { photos } : {}),
  };
}

/** A community with a basic card that is not `active` yet: found in Search, so its page opens. */
async function rowOffShow(idOrSlug: string): Promise<DetailRow | null> {
  const service = createUncachedServiceClient();
  const id = await basicPlace(service, 'community', idOrSlug);
  if (!id) return null;
  const { data, error } = await service.from('communities').select(COLUMNS).eq('id', id).single();
  if (error) throw new Error(`community detail fetch failed: ${error.message}`);
  return data as DetailRow;
}

/** What a place's basic card shows and says. Never throws: the page is worth showing without it. */
async function readBasic(id: string): Promise<{ stills: Still[]; sold: SoldRow | null }> {
  try {
    const service = createUncachedServiceClient();
    const [stills, sold] = await Promise.all([
      readStills(service, 'community', [id]),
      readSold(service, [id]),
    ]);
    return { stills: stills.get(id) ?? [], sold: sold.get(id) ?? null };
  } catch (err) {
    console.warn('[community] basic card unavailable', err);
    return { stills: [], sold: null };
  }
}

/**
 * The community's researched profile, or null. Never throws: the page is
 * worth showing without it.
 *
 * Its own read, and uncached, for the two reasons the city page learned the
 * hard way (`lib/cities/detail.ts`): a profile rewritten by hand must reach the
 * phone, and a cached copy that no longer fits the schema must not hide a row
 * that does.
 */
async function fetchCommunityProfile(communityId: string): Promise<CommunityProfile | null> {
  try {
    // Service role, so that a community that is not `active` yet has its own too.
    const { data, error } = await createUncachedServiceClient()
      .from('communities')
      .select('profile')
      .eq('id', communityId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return parseCommunityProfile(data?.profile);
  } catch (err) {
    console.warn('[community] profile unavailable', err);
    return null;
  }
}

/** Pure projection, exported for direct testing. */
export function projectCommunityDetail(
  r: DetailRow,
  poiCounts?: Record<string, number>,
  videoUrl?: string | null,
  tourSegments?: TourSegment[],
): CommunityDetailDTO | null {
  // No cover gate here, deliberately (2026-09-12): the map draws a dot for
  // EVERY active community, so every one of them must open. A missing photo
  // is a missing field, not a missing page.
  if (!r.slug || !r.name) return null;

  const facts = {
    residentsCount: r.residents_count,
    homeownersPct: r.homeowners_pct,
    // Must match the card's fact sources exactly, or tapping the CTA shows
    // FEWER facts than the tile the user just tapped.
    avgAge: r.avg_age,
    poiCounts,
    interests: r.interests,
  };
  // The SAME picker the card uses, so the first three here are byte-identical to
  // the three the user tapped. Re-ranking on this page would read as the app
  // disagreeing with itself.
  const topReasons = communityReasons({ attributes: r.attributes, facts });
  const topLabels = new Set(topReasons.map((x) => x.label));
  const moreReasons = communityReasonsAll({
    attributes: r.attributes,
    facts,
  }).filter((x) => !topLabels.has(x.label));

  const stats: CommunityStatDTO[] = [];
  // Each figure is printed VERBATIM from the column (they are text: "1,050",
  // "35%", "42"), so the page cannot round a number the seed did not round.
  if (r.residents_count) {
    stats.push({
      label: 'Residents on Nextdoor',
      value: String(r.residents_count),
    });
  }
  if (r.homeowners_pct) {
    stats.push({ label: 'Owner-occupied', value: String(r.homeowners_pct) });
  }
  if (r.avg_age) {
    stats.push({ label: 'Median adult age', value: String(r.avg_age) });
  }
  /*
   * `avg_income` is NOT here, deliberately and permanently. It is the same
   * fair-housing problem `community-reasons.ts` refuses it for: household income
   * on a neighbourhood page steers buyers by proxy. The column exists; it does
   * not ship.
   *
   * `median_home_value` is absent because it is NULL on all 8,679 rows, not
   * because of a rule. If a future seed populates it, it belongs here.
   */

  const nearby: CommunityNearbyDTO[] = Object.entries(poiCounts ?? {})
    .filter(
      (e): e is [string, number] =>
        typeof e[1] === 'number' && e[1] > 0 && !NEARBY_BUCKET_DENYLIST.has(e[0]),
    )
    .map(([bucket, count]) => ({ bucket, count }))
    .sort((a, b) => b.count - a.count || a.bucket.localeCompare(b.bucket));

  return {
    id: r.id,
    slug: r.slug,
    name: r.name.trim(),
    city: r.city ?? '',
    state: r.state ?? '',
    ...(r.cover_storage_path ? { heroUrl: publicCoverImageUrl(r.cover_storage_path) } : {}),
    ...(typeof r.lat === 'number' && typeof r.lng === 'number'
      ? { center: { lat: r.lat, lng: r.lng } }
      : {}),
    ...(videoUrl ? { videoUrl } : {}),
    // Segments without a film to seek make no sense on the wire.
    ...(videoUrl && tourSegments && tourSegments.length > 0 ? { tourSegments } : {}),
    ...(r.description ? { blurb: r.description } : {}),
    topReasons,
    moreReasons,
    stats,
    nearby,
    interests: dedupeLabels(r.interests),
  };
}
