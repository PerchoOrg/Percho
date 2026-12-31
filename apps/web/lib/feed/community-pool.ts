/**
 * Community pool for the v3 feed's Stage 3 (spec-v3 `01-feed.md` §1.4).
 *
 * Fetched from `communities` DIRECTLY, not derived from listing rows. That
 * distinction is the whole point of this file: only 3 of 260 active listings
 * carry a `community_id`, so projecting communities out of the listing feed
 * yields an essentially empty Stage 3 — the stage that is supposed to be the
 * best-populated one (8680 real Nextdoor-seeded communities) and whose
 * right-swipes are the only way the 3→4 gate ever opens.
 *
 * CRITICAL: `boundary` must NOT be selected here. The Nextdoor seeds are dense
 * multipolygons and PostgREST hits `statement_timeout` (PG 57014) streaming
 * many of them at once — the trap documented in `lib/communities/list.ts`.
 * The feed card only needs a hero image; boundary is fetched per-card later.
 *
 * Every field is real or absent. A community with no usable cover image is
 * dropped rather than shown as a blank card, because §1.4 cards are
 * photo-first — a community card with no photo is not a card.
 */

import type { SpotlightBy } from '@/lib/agent-films/server';
import { publicCoverImageUrl } from '@/lib/communities/cover';
import type { TourSegment } from '@/lib/feed/tour-segments';
import { BATCH_IDS, readByIds } from '@/lib/supabase/paginate';
import { createUncachedAnonClient } from '@/lib/supabase/server';
import { type CardProfile, cardProfileSchema } from '@/lib/zod/community-profile';
import type {
  CommunityCommute,
  CommunityHomeFacts,
  CommunityProfile,
} from '@percho/shared/community-profile';
import type { PlaceGlance } from '@percho/shared/glance';
import type { CardIconName } from '@percho/shared/icons';
import type { FilmSubtitle } from '@percho/shared/subtitles';
import type { DimKey } from '@percho/shared/types';
import { communityHighlightDims } from './community-highlights';
import { type CommunityReason, communityReasons } from './community-reasons';
import { communityLifestyleSignals, signalIcon } from './community-signals';
import { communityGlance } from './glance';

/**
 * One lifestyle signal, and the glyph it wears.
 *
 * `icon` is optional and often absent: the shipped font is a 14-glyph subset
 * and "Lake nearby" / "Golf nearby" have no honest match in it. The card
 * renders the label with no glyph rather than borrowing a wrong one — see
 * `signalIcon` in `community-signals.ts`.
 */
export interface CommunitySignal {
  label: string;
  icon?: CardIconName;
}

export interface PoolCommunityDTO {
  id: string;
  slug: string;
  name: string;
  city: string;
  state: string;
  /**
   * The Georgia county, bare ("Gwinnett", not "Gwinnett County"). Set for
   * every community with coordinates by
   * `scripts/admin/backfill-community-county.ts`; absent for the handful
   * without. The header's context row reads `Atlanta metro › Gwinnett County
   * › Duluth` — a county names a buyer's school district and tax rate, and it
   * is what gives that row content of its own when the city repeats the
   * title below it (owner, 2026-09-07).
   */
  county?: string;
  heroUrl: string;
  /**
   * The city unit this community sits in — `city:<city>-<state>`, the id
   * `city_geo_units` builds. Set by the mobile feed route from `city`/`state`
   * with the same `citySlug` a listing uses.
   *
   * Declared on `CommunityCardV3` since the geo contract landed and never
   * populated, which had two consequences on the phone: a right-swipe on a
   * community credited no unit, and (2026-09-07) the new header found no map
   * target and drew no **Map** button on a community card at all — the owner
   * reported it as 「Don't see the map button for communities with videos」.
   * Absent when the row has no city or state, and then there is genuinely
   * nowhere to send the map.
   */
  geoUnitId?: string;
  /**
   * The community's own centroid — the same `communities.lat/lng` the map
   * endpoint draws its dots at. Carried so the card's Map button can land ON
   * the community instead of on its whole city (owner, 2026-09-14). Both or
   * neither: a lone coordinate cannot place a point.
   */
  lat?: number;
  lng?: number;
  blurb?: string;
  /**
   * The redline's three "community highlights" tiles, derived from the
   * Nextdoor-seeded `attributes` / `interests` columns — see
   * `community-highlights.ts`. Omitted (not `[]`) when the community has no
   * usable signal, so `CommunityFace` renders no tiles rather than empty ones.
   */
  dims?: DimKey[];
  /**
   * The three "why people love it" tiles — resident-stated `attributes`,
   * verbatim, each with a glyph and sometimes a factual sub-line. This is what
   * the card renders as of layout E (owner, 2026-08-02); `dims` above stays as
   * the fallback for the 9.4% of communities whose attributes yield no reason.
   *
   * Omitted (not `[]`) when empty, same convention as `dims`, so the card can
   * tell "no reasons" from "reasons not sent".
   */
  reasons?: CommunityReason[];
  /**
   * The chip row's 2-3 distinctive lifestyle signals, computed per community
   * by `community-signals.ts` (owner, 2026-08-15: no generic category words —
   * "Mature trees" / "3 parks nearby" / "Quiet streets", not Restaurants /
   * Walkability / Trees). Omitted when the community yields no usable signal.
   */
  signals?: CommunitySignal[];
  /**
   * The community's film, attached by the route from its ready
   * `tour_assemblies` row (see `lib/feed/vertical-videos.ts`). Absent for most
   * communities. `CommunityFace` already renders `CardVideo` when
   * this is present — the field simply did not exist before, so the mobile card
   * could never play one.
   */
  videoUrl?: string;
  /**
   * The film's opening frame, with `videoUrl`: what the card shows while the
   * film loads. `heroUrl` stays the community's cover for thumbnails.
   */
  posterUrl?: string;
  /**
   * One entry per PLACE in the attached tour, so the card can draw its progress
   * as one dash per place instead of one continuous bar (owner 2026-08-22).
   * Attached by the route from `tour_assemblies`; absent whenever the video did
   * not come from an assembly, or came from one whose shot list is unreadable.
   */
  tourSegments?: TourSegment[];
  /** What its film shows of its own, for the score, where `tourSegments` is not sent (phase1593). */
  filmTags?: ('club' | 'trails')[];
  /** The film's subtitles (phase990); absent when it has none. */
  subtitles?: FilmSubtitle[];
  /**
   * The agent whose Spotlight `videoUrl` is (phase442) — the card's button
   * under the heart. Absent whenever the film is Percho's own.
   */
  spotlightBy?: SpotlightBy;
  /**
   * The Spotlight's cut has the agent's talking portrait burned in at the top
   * right (phase498) — the card puts `spotlightBy`'s tag below it.
   */
  spotlightPortrait?: true;
  /** The place line and figures the phone prints above the card (phase378). */
  glance?: PlaceGlance;
  /**
   * What the homes sold here are (phase740) — `profile.homeFacts` as stored.
   * Search finds communities by it and the feed's questions are decided by it.
   */
  homeFacts?: CommunityHomeFacts;
  /** What homes here cost (phase776) — `profile.priceRange` as stored. */
  priceRange?: CommunityProfile['priceRange'];
  /**
   * The drive to each place of work (phase1095) — `profile.commute` as
   * stored. Search's "Close to work" finds communities by it.
   */
  commute?: CommunityCommute;
  /** The school district its own schools belong to (phase1096) — `profile.schoolDistrict`. */
  schoolDistrict?: string;
  /**
   * The drive to the nearest highway on-ramp (phase1096) — `profile.highway`'s
   * figure and label, "6 min" / "to I-85". The score and the parts of the
   * metro read the highway from here: the card's third figure, where they
   * read it until now, is the year built once phones read this.
   */
  highway?: { display: string; label: string };
  /**
   * How many homes are for sale here on Percho (phase783) — the listings the
   * community's own deck holds. Absent when there are none: the card's
   * "Homes" button goes by it.
   */
  homesForSale?: number;
}

type CommunityPoolRow = {
  id: string;
  slug: string;
  name: string;
  city: string | null;
  state: string | null;
  county?: string | null;
  cover_storage_path: string | null;
  attributes: string[] | null;
  interests: string[] | null;
  /** Sub-fact sources for the reason tiles. Only ever used as evidence FOR the
   * reason they sit under — see `community-reasons.ts` `factFor`. */
  residents_count: number | null;
  homeowners_pct: number | null;
  /**
   * 91.1% populated. Cited only for age-shaped claims — see `factFor`.
   *
   * OPTIONAL, not `number | null`: making it required broke every existing test
   * fixture that predates this column, and `factFor` already treats a missing
   * value the same as a null one.
   */
  avg_age?: number | null;
  /** Centroid for the Map button. OPTIONAL like `avg_age`, and for the same
   * reason: fixtures predating the column must keep compiling. */
  lat?: number | null;
  lng?: number | null;
  // The parts of `communities.profile` a card reads, each unparsed.
} & { [K in keyof CardProfile]?: unknown };

/**
 * What a card is made from. Of the profile, only the parts it reads
 * (`cardProfileSchema`, which a test holds this to): the whole document was
 * most of what the phone's feed read of the database, thrown away as it came
 * (phase1590). No `boundary` — that is the timeout trap, see the header.
 */
export const CARD_COLUMNS =
  'id, slug, name, city, state, county, cover_storage_path, attributes, interests, residents_count, homeowners_pct, avg_age, lat, lng, priceRange:profile->priceRange, cityPrice:profile->cityPrice, estimate:profile->estimate, homeValue:profile->homeValue, homeFacts:profile->homeFacts, feature:profile->feature, age:profile->age, ranks:profile->ranks, commute:profile->commute, schoolDistrict:profile->schoolDistrict, highway:profile->highway';

/** The row's parts of the profile, or null when they no longer fit. PURE. */
function cardProfile(row: CommunityPoolRow): CardProfile | null {
  const keys = Object.keys(cardProfileSchema.shape) as (keyof CardProfile)[];
  // A part the profile does not have is read as null.
  const parsed = cardProfileSchema.safeParse(
    Object.fromEntries(keys.flatMap((k) => (row[k] == null ? [] : [[k, row[k]]]))),
  );
  return parsed.success ? parsed.data : null;
}

/**
 * Communities for the pool, ordered by name for a deterministic page window.
 *
 * Scoped to the cities the buyer's funnel has actually narrowed to when the
 * client supplies them — Stage 3 follows Stage 2's city choices, so sending an
 * Atlanta buyer communities from Cumming would undo the narrowing the funnel
 * just did. With no cities supplied it returns an unscoped page (Stage 3 can be
 * reached with city signals that no longer resolve, e.g. after a scope reset).
 */
export async function fetchCommunityPool(args: {
  offset: number;
  limit: number;
  cities?: string[];
}): Promise<PoolCommunityDTO[]> {
  // Uncached (phase311): with Next's fetch cache a read keeps the row as it
  // was the first time this exact query ran — Northbrooke's new cover never
  // reached the feed. The endpoint's own `s-maxage` is the cache.
  const supabase = createUncachedAnonClient();

  let query = supabase
    .from('communities')
    // `attributes` / `interests` are small text[] columns (10 short values
    // each) — unlike `boundary` they are safe to stream for a whole page. They
    // feed the redline's three highlight tiles; see `community-highlights.ts`.
    // `residents_count` / `homeowners_pct` are two smallints; they are the only
    // two figures that qualify as evidence for a resident-stated reason (see
    // `community-reasons.ts`).
    .select(CARD_COLUMNS)
    .eq('status', 'active')
    // A card with no photo is not a card (§1.4 is photo-first).
    .not('cover_storage_path', 'is', null);

  if (args.cities && args.cities.length > 0) {
    query = query.in('city', args.cities);
  }

  const { data, error } = await query
    .order('name', { ascending: true })
    .range(args.offset, args.offset + args.limit - 1);

  if (error) throw new Error(`community pool fetch failed: ${error.message}`);

  const rows = (data ?? []) as CommunityPoolRow[];
  // One grouped read for the page, after the rows are known.
  const poiCounts = await fetchPoiCounts(
    supabase,
    rows.map((r) => r.id),
  );
  return projectCommunityPool(rows, poiCounts);
}

/**
 * Communities named by id, ignoring the name-ordered page window.
 *
 * `videoFirst` cannot be satisfied by SORTING the page — the same trap the route
 * already documents for listings, and the reason the owner saw no community
 * video in the iOS dev sampler (2026-08-02). The pool is ordered by `name` and
 * read as `offset=0, limit=12`; the only community with a ready video today is
 * **Ashley Crossing**, which is ~280th alphabetically. It was never in the page
 * to be hoisted. Sorting a page you have cannot surface a row you did not fetch.
 *
 * So the caller fetches these explicitly and prepends them. Same projection, so
 * a card built this way is indistinguishable from a paged one.
 */
export async function fetchCommunityPoolByIds(ids: string[]): Promise<PoolCommunityDTO[]> {
  if (ids.length === 0) return [];
  // Uncached — see `fetchCommunityPool`.
  const supabase = createUncachedAnonClient();
  let rows: CommunityPoolRow[];
  try {
    // In batches (phase1284): the phone's feed asks for every filmed community,
    // and past 600-odd ids one request is refused — a feed with none of them.
    rows = (await readByIds(ids, (batch, from, to) =>
      supabase
        .from('communities')
        .select(CARD_COLUMNS)
        .eq('status', 'active')
        .not('cover_storage_path', 'is', null)
        .in('id', batch)
        .order('id')
        .range(from, to),
    )) as CommunityPoolRow[];
  } catch (err) {
    console.warn(
      '[feed] community-by-id fetch failed, serving the paged window only:',
      err instanceof Error ? err.message : err,
    );
    return [];
  }
  // Same counts as the paged read. Omitting them here would make a by-id card
  // (the dev sampler's path, and the owner's device) show WEAKER facts than the
  // identical card served from the page window. Not for every filmed community
  // at once: that was one request naming them all, refused since there are over
  // 600, and no card in the app draws these facts any more (phase1590).
  const poiCounts =
    rows.length > BATCH_IDS
      ? {}
      : await fetchPoiCounts(
          supabase,
          rows.map((r) => r.id),
        );
  return projectCommunityPool(rows, poiCounts);
}

/**
 * Active listings per community, for `homesForSale`. An empty map on error:
 * the cards go out without their "Homes" button rather than not at all.
 */
export async function fetchHomesForSale(communityIds: string[]): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  if (communityIds.length === 0) return out;
  const supabase = createUncachedAnonClient();
  try {
    const rows = await readByIds<{ community_id: string | null }>(communityIds, (batch, from, to) =>
      supabase
        .from('listings')
        .select('community_id')
        .eq('status', 'active')
        .in('community_id', batch)
        .order('id')
        .range(from, to),
    );
    for (const { community_id: id } of rows) if (id) out.set(id, (out.get(id) ?? 0) + 1);
  } catch (err) {
    console.warn(
      '[feed] homes-for-sale counts unavailable:',
      err instanceof Error ? err.message : err,
    );
  }
  return out;
}

/**
 * POI counts per community, keyed `communityId -> intent_bucket -> count`.
 *
 * One grouped read for the whole page rather than a query per card. Only
 * `approved`/`candidate` rows exist today and both are real places, so no status
 * filter — revisit if a `rejected` state appears.
 *
 * Returns an empty map on error: a missing count must degrade to the interest
 * and demographic facts, never fail the feed.
 */
export async function fetchPoiCounts(
  supabase: ReturnType<typeof createUncachedAnonClient>,
  communityIds: string[],
): Promise<Record<string, Record<string, number>>> {
  if (communityIds.length === 0) return {};
  const { data, error } = await supabase
    .from('community_pois')
    .select('community_id, intent_bucket')
    .in('community_id', communityIds);
  if (error || !data) return {};
  const out: Record<string, Record<string, number>> = {};
  for (const row of data as { community_id: string; intent_bucket: string }[]) {
    if (!row.community_id || !row.intent_bucket) continue;
    let perCommunity = out[row.community_id];
    if (!perCommunity) {
      perCommunity = {};
      out[row.community_id] = perCommunity;
    }
    perCommunity[row.intent_bucket] = (perCommunity[row.intent_bucket] ?? 0) + 1;
  }
  return out;
}

/** Pure projection, exported for direct testing. */
export function projectCommunityPool(
  rows: CommunityPoolRow[],
  poiCounts: Record<string, Record<string, number>> = {},
): PoolCommunityDTO[] {
  const out: PoolCommunityDTO[] = [];
  for (const r of rows) {
    // Guarded again rather than trusting the query filter: this projection is
    // also reachable from tests and future callers.
    if (!r.cover_storage_path || !r.slug || !r.name) continue;
    const dims = communityHighlightDims({
      attributes: r.attributes,
      interests: r.interests,
    });
    // Layout E's tiles. Sent ALONGSIDE `dims` rather than instead of them: the
    // card prefers reasons and falls back to dims, and 9.4% of communities yield
    // no reason while still yielding a dim.
    const reasons = communityReasons({
      attributes: r.attributes,
      facts: {
        residentsCount: r.residents_count,
        homeownersPct: r.homeowners_pct,
        avgAge: r.avg_age,
        // Counts of real places — the strongest fact the card can show
        // (owner: 「图标里要有干货数据 比如33个餐厅」). Only 11.7% of communities
        // have any; see `poiCounts` in `community-reasons.ts` for the ceiling.
        poiCounts: poiCounts[r.id],
        // Evidence for a resident-stated reason, and the column that took
        // sub-fact coverage from 36.2% to 82.3% of cards — see
        // `community-reasons.ts` `INTEREST_EVIDENCE`.
        interests: r.interests,
      },
    });
    // The chip row's 2-3 lifestyle signals — distinct per community, and a
    // count ("33 restaurants") only when this community actually has one.
    const signals: CommunitySignal[] = communityLifestyleSignals(reasons).map((label) => {
      const icon = signalIcon(label);
      return icon ? { label, icon } : { label };
    });
    const profile = cardProfile(r);
    const glance = communityGlance({
      city: r.city ?? '',
      state: r.state,
      county: r.county,
      lat: r.lat,
      lng: r.lng,
      profile,
    });
    out.push({
      id: r.id,
      slug: r.slug,
      name: r.name,
      city: r.city ?? '',
      state: r.state ?? '',
      ...(r.county ? { county: r.county } : {}),
      // Both or neither — a lone coordinate cannot place a point.
      ...(r.lat != null && r.lng != null ? { lat: r.lat, lng: r.lng } : {}),
      heroUrl: publicCoverImageUrl(r.cover_storage_path),
      // Omitted rather than `[]` when there is no usable signal: the card must
      // render no tiles at all instead of three empty glass boxes.
      ...(dims.length > 0 ? { dims } : {}),
      ...(reasons.length > 0 ? { reasons } : {}),
      ...(signals.length > 0 ? { signals } : {}),
      ...(glance ? { glance } : {}),
      ...(profile?.homeFacts ? { homeFacts: profile.homeFacts } : {}),
      ...(profile?.priceRange ? { priceRange: profile.priceRange } : {}),
      ...(profile?.commute ? { commute: profile.commute } : {}),
      ...(profile?.schoolDistrict ? { schoolDistrict: profile.schoolDistrict } : {}),
      ...(profile?.highway
        ? { highway: { display: profile.highway.display, label: profile.highway.label } }
        : {}),
    });
  }
  return out;
}
