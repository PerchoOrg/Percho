/**
 * Listing detail DTO for the mobile explore screen (`02-listing.md` task-2).
 *
 * Sibling of `lib/feed/*`: the feed endpoint serves *inventory*, this serves one
 * listing in the depth §2.1–2.5 needs. Split out of the route file because
 * Next.js forbids a route module from exporting non-handlers, and because the
 * projection — which numbers are real and which are absent — is the part worth
 * unit-testing without HTTP.
 *
 * WHAT IS REAL, verified against the remote 2026-07-27 (265 listings):
 *   price 265 · sqft/year_built ~254-258 · hoa **10** · lat/lng **13**
 *   community_id **4** · k12_schools 15 rows total · NO list_date/dom column
 *
 * Three consequences, all deliberate and all visible in the DTO's shape:
 *
 * 1. **`daysOnMarket` comes from the `mls_listings` mirror only** (phase119 —
 *    the mirror postdates the 2026-07-27 audit above, which found no listing
 *    date on `listings` itself). Absent when the listing has no linked mirror
 *    row. An absent key beats `daysOnMarket: 0`, which would render as
 *    "listed today" on every unlinked home in the database.
 * 2. **The comps cohort is the CITY, not the subdivision.** §2.1 anchors on
 *    subdivision ("Waterside median $228"), but 4 of 265 rows carry a
 *    `community_id`. `cohortLabel` names what was actually measured so the UI
 *    cannot imply otherwise.
 * 3. **`hoa` is a text column** ("$85/mo", "250"). It is passed through RAW and
 *    parsed client-side by `lib/listing/monthly.ts`, so one parser serves the
 *    data-face row and the calculator instead of two that can disagree.
 *
 * Absent means the key is OMITTED. No nulls, no zeros, no "—" strings: the
 * client renders a missing key as absent, and that is the only honest rendering
 * of a number we do not have (`_MASTER.md`).
 */

import { fetchNeighborhoodScores } from '@/lib/feed/fetch-neighborhood-scores';
import type { NeighborhoodScores } from '@/lib/feed/neighborhood-score';
import { streamManifestUrl, streamPosterUrl } from '@/lib/feed/vertical-videos';
import { mobileVideoUid } from '@/lib/feed/video-uid';
import { type HomeDetails, homeHighlights, parseHomeDetails } from '@/lib/listings/home-details';
import { remotePhotoRows } from '@/lib/listings/remote-photos';
import { type RentEstimateDTO, rentEstimateForZip } from '@/lib/listings/rent-index';
import { type NearestSchoolRow, type SchoolDTO, projectSchools } from '@/lib/listings/schools';
import type { Database } from '@/lib/supabase/database.types';
import { createUncachedAnonClient, createUncachedServiceClient } from '@/lib/supabase/server';
import { photoPublicUrl, preferredPhotoPath } from '@/lib/supabase/storage';

/** Mirrors the tagger's output (`scripts/render-worker/photo_tagger.py`). */
export interface PhotoTagsDTO {
  room_type?: string | null;
  caption?: string | null;
  style_signals?: string[] | null;
  subject_bbox?: number[] | null;
  quality?: number | null;
  hero_score?: number | null;
  usable?: boolean | null;
}

export interface DetailPhotoDTO {
  id: string;
  url: string;
  /** Present only for photos the vision tagger has actually processed. */
  tags?: PhotoTagsDTO;
  /** The file's pixel size, when the row has it — the page draws photos whole. */
  width?: number;
  height?: number;
}

/** The comps cohort. `pricesUsd` drives the §2.1 #5 / §2.4 #3 histogram. */
export interface CompsCohortDTO {
  /** What was measured — a city name today. Never implies a subdivision. */
  cohortLabel: string;
  pricesUsd: number[];
  /** Median $/sqft across the cohort, when enough rows carry both fields. */
  medianPricePerSqft?: number;
  medianPricePerSqftSampleSize?: number;
}

/** The listing's own walkthrough video, when one has been rendered. */
export interface ListingVideoDTO {
  /** HLS manifest URL (Cloudflare Stream). */
  url: string;
  posterUrl: string;
  durationSec?: number;
}

/** One source under an insight card. */
export interface InsightBasisDTO {
  note: string;
  url?: string;
}

/**
 * One approved "After you move in" card from `listing_insights` (phase130).
 * `kind` is watch | plus | know and `theme` one of the shared themes; both
 * are passed through as strings so an unknown value degrades to a neutral
 * card rather than a dropped one.
 */
export interface InsightDTO {
  id: string;
  headline: string;
  detail: string;
  kind: string;
  theme: string;
  verify?: string;
  basis: InsightBasisDTO[];
  decisiveness: 1 | 2 | 3;
}

export interface ListingDetailDTO {
  id: string;
  slug: string;
  address: string;
  city: string;
  state: string;
  price?: number;
  beds?: number;
  baths?: number;
  sqft?: number;
  yearBuilt?: number;
  /** RAW text from the column — parsed client-side. See file note 3. */
  hoaRaw?: string;
  /** Paragraphs, as stored. */
  description?: string[];
  photos: DetailPhotoDTO[];
  comps: CompsCohortDTO;
  communityId?: string;
  /**
   * From the `mls_listings` mirror (joined on `our_listing_id`), NOT the
   * `listings` table — file note 1 predates the MLS mirror. Absent when the
   * listing has no mirror row.
   */
  daysOnMarket?: number;
  /** RAW lot text from `listings.lot_size` ("0.31 acres", "13,504 sqft"…). */
  lotSizeRaw?: string;
  /** `mls_listings.lot_size_acres`, when the mirror has it and listings doesn't. */
  lotSizeAcres?: number;
  zip?: string;
  /**
   * Where it stands, for Directions — a new home's only (phase1605, `NEW_YEARS`).
   */
  visit?: { lat: number; lng: number };
  neighborhood?: string;
  /**
   * `listings.mls_number` — the FMLS listing number (Bridge `ListingId`), FMLS
   * listings only. IDX rule 13.7.b: shown with the listing. Not the mirror's
   * `listing_key`, which is Bridge's record hash, not a number anyone quotes.
   */
  mlsNumber?: string;
  /**
   * When an FMLS listing was last updated from FMLS (VOW rule 12.3(h)): the
   * scheduled refresh's last read (`fmls_synced_at`), or the row's creation
   * for one it has not reached. FMLS listings only.
   */
  fmlsUpdatedAt?: string;
  /** The feed's status (`home_details.status`), FMLS listings only; marked when not plain Active. */
  fmlsStatus?: string;
  /**
   * The listing agent and brokerage of an FMLS listing (`external_agent_name`,
   * `external_office`). FMLS's detail disclosure promises "the listing
   * brokerage is identified in any listing details" — this is that line.
   */
  listAgentName?: string;
  listOfficeName?: string;
  /**
   * What the FMLS feed says about the home beyond the columns above
   * (`listings.home_details`, phase543): floors, tax, HOA, feature lists,
   * school names, price history. Absent for a listing not imported from it.
   */
  home?: HomeDetails;
  /** Up to three lines by fixed rules over `home` — the feed card's own. */
  highlights?: string[];
  video?: ListingVideoDTO;
  /** Approved "After you move in" cards. Absent when the listing has none. */
  insights?: InsightDTO[];
  /** Typical single-family rent in the ZIP (phase D ROI block). Absent = no coverage. */
  rentEstimate?: RentEstimateDTO;
  /** Nearest public school per level (phase D). Absent when the listing has no coordinate. */
  schools?: SchoolDTO[];
  /**
   * Four-dimension neighborhood scores (phase280) — the same shape the feed
   * card carries, for the compare screen's Convenience section. Absent when
   * the listing has no POI rows at all.
   */
  scores?: NeighborhoodScores;
  /**
   * The public web page for this home, absolute — what the share sheet
   * sends. Agent listings live at `/v/<agentSlug>/<slug>`, FMLS imports at
   * `/v/fmls/<sourceId>`; a listing with neither has no page and no link.
   */
  shareUrl?: string;
}

/** Share links are canonical (www) so a preview deploy never leaks its own host. */
const SITE_ORIGIN = 'https://www.percho.co';

export function listingShareUrl(input: {
  slug: string;
  agentSlug?: string | null;
  source?: string | null;
  sourceId?: string | null;
}): string | undefined {
  if (input.agentSlug) return `${SITE_ORIGIN}/v/${input.agentSlug}/${input.slug}`;
  if (input.source === 'fmls_bridge' && input.sourceId)
    return `${SITE_ORIGIN}/v/fmls/${input.sourceId}`;
  return undefined;
}

type ListingRow = {
  id: string;
  slug: string;
  address: string;
  city: string;
  state: string | null;
  price: number | null;
  beds: number | null;
  baths: number | null;
  sqft: number | null;
  year_built: number | null;
  hoa: string | null;
  description: string[] | null;
  community_id: string | null;
  lot_size?: string | null;
  zip?: string | null;
  neighborhood?: string | null;
  lat?: number | null;
  lng?: number | null;
  source?: string | null;
  source_id?: string | null;
  mls_number?: string | null;
  created_at?: string | null;
  fmls_synced_at?: string | null;
  external_agent_name?: string | null;
  external_office?: string | null;
  home_details?: unknown;
  /** An FMLS home's gallery, served by the feed (`lib/listings/remote-photos.ts`). */
  remote_photos?: unknown;
  /** PostgREST embed of the owning agent's slug; null for FMLS imports. */
  agents?: { slug: string | null } | null;
};

/** The slice of the `mls_listings` mirror the DTO reads. */
type MlsMirrorRow = {
  days_on_market: number | null;
  lot_size_acres: number | null;
  /** IDX display gate. `false` means the MLS forbids showing this record. */
  internet_entire_listing_display_yn?: boolean | null;
};

/** The slice of a `listing_insights` row the DTO reads. */
export type InsightRow = Pick<
  Database['public']['Tables']['listing_insights']['Row'],
  'id' | 'headline' | 'detail' | 'kind' | 'theme' | 'verify' | 'basis' | 'decisiveness'
>;

/**
 * Approved rows → DTO. A row whose `basis` is not a non-empty array of
 * `{ note }` objects is dropped rather than shown without its sources — the
 * constraint guarantees the shape on write, but the projection is the last
 * reader and does not trust a jsonb column blindly.
 */
export function projectInsights(rows: InsightRow[]): InsightDTO[] {
  const out: InsightDTO[] = [];
  for (const r of rows) {
    if (!Array.isArray(r.basis)) continue;
    const basis: InsightBasisDTO[] = [];
    for (const b of r.basis) {
      if (typeof b !== 'object' || b === null || Array.isArray(b)) continue;
      const o = b as Record<string, unknown>;
      if (typeof o.note !== 'string' || o.note.length === 0) continue;
      basis.push({
        note: o.note,
        ...(typeof o.url === 'string' && o.url.length > 0 ? { url: o.url } : {}),
      });
    }
    if (basis.length === 0) continue;
    const d = r.decisiveness;
    out.push({
      id: r.id,
      headline: r.headline,
      detail: r.detail,
      kind: r.kind,
      theme: r.theme,
      ...(r.verify?.trim() ? { verify: r.verify.trim() } : {}),
      basis,
      decisiveness: d === 1 || d === 3 ? d : 2,
    });
  }
  return out;
}

/** A `listing_videos` row, uid-resolved by `mobileVideoUid`. */
type ListingVideoRow = {
  cf_video_id: string | null;
  cf_video_id_landscape: string | null;
  cf_video_id_square: string | null;
  duration_sec: number | null;
};

type PhotoRow = {
  id: string;
  storage_path: string;
  ai_tags: PhotoTagsDTO | null;
  sort_order: number | null;
  width?: number | null;
  height?: number | null;
};

type CompRow = { price: number | null; sqft: number | null };

/**
 * A home built this lately is driven to by its point, not its address: its
 * street may not be in the maps yet, and they do not say so. Apple Maps took
 * "47 Rustin Ridge, Dahlonega" (built 2026) to 47 Rustic Trail.
 */
const NEW_YEARS = 2;

/**
 * Rows → DTO. Pure, so the "is this number real" rules are testable without a
 * database. Every optional field is written only when the value is really there.
 */
export function projectDetail(
  listing: ListingRow,
  photos: PhotoRow[],
  comps: CompRow[],
  extras: {
    mls?: MlsMirrorRow | null;
    video?: ListingVideoRow | null;
    insights?: InsightRow[];
    schools?: NearestSchoolRow[];
    scores?: NeighborhoodScores | null;
  } = {},
): ListingDetailDTO {
  const video = projectVideo(extras.video ?? null);
  const insights = projectInsights(extras.insights ?? []);
  const schools = projectSchools(extras.schools ?? []);
  const rentEstimate = rentEstimateForZip(listing.zip ?? undefined);
  const home = parseHomeDetails(listing.home_details);
  const fmlsUpdatedAt = listing.fmls_synced_at ?? listing.created_at;
  const shareUrl = listingShareUrl({
    slug: listing.slug,
    agentSlug: listing.agents?.slug,
    source: listing.source,
    sourceId: listing.source_id,
  });
  // A mirror row the MLS forbids displaying projects nothing at all.
  const mls =
    extras.mls && extras.mls.internet_entire_listing_display_yn !== false ? extras.mls : null;
  return {
    id: listing.id,
    slug: listing.slug,
    address: listing.address,
    city: listing.city,
    state: listing.state ?? 'GA',
    ...(listing.price != null && listing.price > 0 ? { price: listing.price } : {}),
    ...(listing.beds != null ? { beds: listing.beds } : {}),
    ...(listing.baths != null ? { baths: listing.baths } : {}),
    ...(listing.sqft != null && listing.sqft > 0 ? { sqft: listing.sqft } : {}),
    ...(listing.year_built != null ? { yearBuilt: listing.year_built } : {}),
    // Kept as text on purpose: "$85/mo" vs "250" vs "1200/yr" all appear in
    // production and one client-side parser owns that ambiguity.
    ...(listing.hoa?.trim() ? { hoaRaw: listing.hoa.trim() } : {}),
    ...(listing.description?.length ? { description: listing.description } : {}),
    ...(listing.community_id ? { communityId: listing.community_id } : {}),
    ...(listing.lot_size?.trim() ? { lotSizeRaw: listing.lot_size.trim() } : {}),
    ...(listing.zip?.trim() ? { zip: listing.zip.trim() } : {}),
    ...(listing.year_built != null &&
    listing.year_built >= new Date().getUTCFullYear() - NEW_YEARS &&
    typeof listing.lat === 'number' &&
    typeof listing.lng === 'number'
      ? { visit: { lat: listing.lat, lng: listing.lng } }
      : {}),
    ...(listing.neighborhood?.trim() ? { neighborhood: listing.neighborhood.trim() } : {}),
    // DOM ≥ 0 only: the mirror's null means "not provided", never "listed today".
    ...(mls?.days_on_market != null && mls.days_on_market >= 0
      ? { daysOnMarket: mls.days_on_market }
      : {}),
    // Only when `listings.lot_size` is empty — one lot figure, not two that disagree.
    ...(!listing.lot_size?.trim() && mls?.lot_size_acres != null && mls.lot_size_acres > 0
      ? { lotSizeAcres: mls.lot_size_acres }
      : {}),
    ...(listing.mls_number?.trim() ? { mlsNumber: listing.mls_number.trim() } : {}),
    ...(listing.mls_number?.trim() && fmlsUpdatedAt ? { fmlsUpdatedAt } : {}),
    ...(listing.mls_number?.trim() && home?.status ? { fmlsStatus: home.status } : {}),
    ...(listing.external_agent_name?.trim()
      ? { listAgentName: listing.external_agent_name.trim() }
      : {}),
    ...(listing.external_office?.trim() ? { listOfficeName: listing.external_office.trim() } : {}),
    ...(home ? { home } : {}),
    ...(home && homeHighlights(home).length > 0 ? { highlights: homeHighlights(home) } : {}),
    ...(video ? { video } : {}),
    ...(insights.length > 0 ? { insights } : {}),
    ...(rentEstimate ? { rentEstimate } : {}),
    ...(schools.length > 0 ? { schools } : {}),
    ...(extras.scores ? { scores: extras.scores } : {}),
    ...(shareUrl ? { shareUrl } : {}),
    photos: projectPhotos(photos),
    comps: projectComps(comps, listing.city),
  };
}

/**
 * The walkthrough video's playable projection, or null when no render exists.
 * Square-first (`mobileVideoUid`) because the explore hero is a full-width
 * ~1:1 block — the same shape preference the feed card uses.
 */
export function projectVideo(row: ListingVideoRow | null): ListingVideoDTO | null {
  const uid = mobileVideoUid(row);
  if (!uid) return null;
  return {
    url: streamManifestUrl(uid),
    posterUrl: streamPosterUrl(uid),
    ...(row?.duration_sec != null && row.duration_sec > 0 ? { durationSec: row.duration_sec } : {}),
  };
}

/**
 * Photos in display order. `sort_order` is nullable, and `??  0` would collapse
 * every untagged photo onto the same key and let the DB's arbitrary order win —
 * so nulls sort LAST, deterministically, behind everything with a real position.
 */
export function projectPhotos(rows: PhotoRow[]): DetailPhotoDTO[] {
  return rows
    .slice()
    .sort((a, b) => {
      const ao = a.sort_order ?? Number.MAX_SAFE_INTEGER;
      const bo = b.sort_order ?? Number.MAX_SAFE_INTEGER;
      if (ao !== bo) return ao - bo;
      return a.id.localeCompare(b.id);
    })
    .map((r) => ({
      id: r.id,
      url: photoPublicUrl(preferredPhotoPath(r)),
      // Omitted entirely when untagged. `tags: {}` would make a hotspot builder
      // think it had data and produce a titleless pin.
      ...(r.ai_tags ? { tags: r.ai_tags } : {}),
      ...(r.width && r.height ? { width: r.width, height: r.height } : {}),
    }));
}

/** §2.1 #5's cohort: real prices only, plus a $/sqft median when it is earned. */
export function projectComps(rows: CompRow[], cohortLabel: string): CompsCohortDTO {
  const pricesUsd = rows
    .map((r) => r.price)
    .filter((p): p is number => p != null && Number.isFinite(p) && p > 0);

  const perSqft = rows
    .filter((r) => r.price != null && r.price > 0 && r.sqft != null && r.sqft > 0)
    .map((r) => (r.price as number) / (r.sqft as number))
    .sort((a, b) => a - b);

  const cohort: CompsCohortDTO = { cohortLabel, pricesUsd };

  // Same 5-sample floor the price histogram uses. A
  // "$241/sqft" derived from two homes reads as authoritative and is not.
  if (perSqft.length >= 5) {
    const mid = perSqft.length >> 1;
    const median =
      perSqft.length % 2 === 1
        ? (perSqft[mid] as number)
        : ((perSqft[mid - 1] as number) + (perSqft[mid] as number)) / 2;
    cohort.medianPricePerSqft = Math.round(median);
    cohort.medianPricePerSqftSampleSize = perSqft.length;
  }

  return cohort;
}

/** Cap on the comps cohort read. ~50 active per city today; 400 is headroom. */
const COMPS_LIMIT = 400;

/**
 * Fetches one listing by id OR slug. Both because the feed carries ids while
 * shared/deep-linked URLs are slugs, and a screen that only accepts one of them
 * dead-ends the other.
 *
 * Returns null when the listing does not exist or is not active — the route maps
 * that to a 404 rather than rendering a shell.
 */
export async function fetchListingDetail(idOrSlug: string): Promise<ListingDetailDTO | null> {
  const supabase = createUncachedAnonClient();
  // `agents(slug)` embeds the owning agent for the share link; null for FMLS rows.
  const columns =
    'id, slug, address, city, state, price, beds, baths, sqft, year_built, hoa, description, community_id, status, lot_size, zip, neighborhood, lat, lng, source, source_id, mls_number, created_at, fmls_synced_at, external_agent_name, external_office, home_details, remote_photos, agents(slug)';

  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(idOrSlug);
  const { data: rows, error } = await supabase
    .from('listings')
    .select(columns)
    .eq(isUuid ? 'id' : 'slug', idOrSlug)
    .limit(1);

  if (error) throw new Error(`listing-detail: read failed: ${error.message}`);
  const row = (rows ?? [])[0] as (ListingRow & { status: string | null }) | undefined;
  if (!row || row.status !== 'active') return null;

  // Independent reads — run them together rather than paying four sequential
  // round trips on a screen the buyer is waiting on.
  const hasCoord = typeof row.lat === 'number' && typeof row.lng === 'number';
  const [photoRes, compRes, mlsRes, videoRes, insightRes, schoolRes, scoresMap] = await Promise.all(
    [
      supabase
        .from('listing_photos')
        .select(
          'id, storage_path, enhanced_path, enhanced_status, ai_tags, sort_order, width, height',
        )
        .eq('listing_id', row.id)
        .eq('status', 'ready'),
      supabase
        .from('listings')
        .select('price, sqft')
        .eq('city', row.city)
        .eq('status', 'active')
        .not('price', 'is', null)
        .limit(COMPS_LIMIT),
      // The MLS mirror row, when the sync has linked one. Service role: the
      // `mls_listings` mirror is deliberately policy-less ("Server-role only",
      // 20260704075823), so an anon read always came back empty and
      // daysOnMarket / lot / MLS number never shipped (phase119.1). Safe here
      // for the same reason as the mobile feed route: server-side only,
      // three non-sensitive display fields, for a listing the caller can
      // already see, and nothing when the MLS forbids display.
      // `maybeSingle`: a missing mirror is normal, not an error. The display
      // flag is fetched so a row the MLS forbids displaying projects nothing.
      createUncachedServiceClient()
        .from('mls_listings')
        .select('days_on_market, lot_size_acres, internet_entire_listing_display_yn')
        .eq('our_listing_id', row.id)
        .limit(1)
        .maybeSingle(),
      // The home's own walkthrough — same rule as the feed hero
      // (`lib/feed/vertical-videos.ts`): `kind='walkthrough'` only, because
      // that is the one kind built from the listing's own photos.
      supabase
        .from('listing_videos')
        .select('cf_video_id, cf_video_id_landscape, cf_video_id_square, duration_sec')
        .eq('listing_id', row.id)
        .eq('kind', 'walkthrough')
        .eq('status', 'ready')
        .order('sort_order', { ascending: true })
        .limit(1)
        .maybeSingle(),
      // "After you move in" cards (phase130). RLS already limits anon to
      // approved rows; the filter is repeated so the intent is in the query.
      supabase
        .from('listing_insights')
        .select('id, headline, detail, kind, theme, verify, basis, decisiveness')
        .eq('listing_id', row.id)
        .eq('status', 'approved'),
      // Nearest public school per level (phase D). Skipped, not errored, when
      // the listing has no coordinate.
      hasCoord
        ? supabase.rpc('get_k12_nearest_schools', {
            p_lat: row.lat as number,
            p_lng: row.lng as number,
          })
        : Promise.resolve({ data: null, error: null }),
      // Neighborhood scores (phase280) — the compare screen's Convenience
      // figures. Service-role for the same RLS reason the feed page needs it
      // (see `fetch-neighborhood-scores.ts`); the module emits aggregates only,
      // never POI names. An enrichment, so a failure downgrades to absence.
      fetchNeighborhoodScores(createUncachedServiceClient(), [row.id]).catch(
        () => new Map<string, NeighborhoodScores>(),
      ),
    ],
  );

  if (photoRes.error) throw new Error(`listing-detail: photos failed: ${photoRes.error.message}`);
  if (compRes.error) throw new Error(`listing-detail: comps failed: ${compRes.error.message}`);
  // MLS mirror and video are enrichments: a read failure downgrades to absence
  // rather than 500ing a page whose core content loaded fine.
  const mls = mlsRes.error ? null : (mlsRes.data as MlsMirrorRow | null);
  const video = videoRes.error ? null : (videoRes.data as ListingVideoRow | null);
  // Same soft failure — and it also covers the table not existing yet on a
  // database the migration has not reached.
  const insights = insightRes.error ? [] : ((insightRes.data ?? []) as InsightRow[]);
  const schools = schoolRes.error ? [] : ((schoolRes.data ?? []) as NearestSchoolRow[]);

  return projectDetail(
    row,
    [
      ...((photoRes.data ?? []) as PhotoRow[]),
      // The feed's own photos carry no row id; their place in the gallery is one.
      ...remotePhotoRows(row.id, row.remote_photos).map((r) => ({
        ...r,
        id: `${row.id}:${r.sort_order}`,
        ai_tags: null,
      })),
    ],
    (compRes.data ?? []) as CompRow[],
    {
      mls,
      video,
      insights,
      schools,
      scores: scoresMap.get(row.id) ?? null,
    },
  );
}
