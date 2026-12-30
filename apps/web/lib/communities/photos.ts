/**
 * A community's photos, as stills (phase572) — the page's "Photos" wall.
 *
 * Owner, 2026-12-02: a buyer should be able to see all of a community's
 * photos, "even they are not part of video". What that set is, in order:
 *
 *   1. The film's own photos, in film order, under the names and distances the
 *      film prints (`tour_assemblies.ordered_clips`).
 *   2. Photos NOT in the film that a person chose: one the owner approved by
 *      hand (`reviewed_by`), or a file ingested by hand into the community's
 *      own places (`ingest-community-photos.ts` — it stamps `source_note`),
 *      once it has passed Tag & Filter and the plan's own-place guards —
 *      unless the note says it is a home's listing gallery.
 *
 * `poi_photos.status` cannot answer this on its own: `approved` means "in the
 * current cut" (`tour-steps/plan.ts` demotes everything else to `pending`), so
 * "approved" is the film again. And `pending` is not a verdict — measured on
 * Great Sky, Arden on Lanier and Sugarloaf, the pending photos the page reader
 * scraped from a community's site are event calendars, lot maps, a town's
 * shopfronts and the same aerial three times. Those stay out, as do Google's
 * pending photos of the places around. Another agent's upload is that agent's
 * Spotlight material and is shown only if Percho's film uses it.
 *
 * The still is the ORIGINAL file (`storage_path`), not the enhanced copy the
 * film animates.
 *
 * Service role, as in `film-credits.ts`: RLS lets only admins read
 * `tour_assemblies` and only agents read `poi_photos`. What leaves is a public
 * URL in a public bucket, a place name, a distance and an author's name.
 */

import { isLegalRejection } from '@/lib/cities/photo-verdict';
import { photoSizedUrl } from '@/lib/photos/sizes';
import { clipLabel } from '@/lib/poi/tour-orchestrator/clip-label';
import { initialVerdict, isNotOwnPlace, oneCopyPerPicture } from '@/lib/poi/tour-steps/shots';
import { createServiceClient } from '@/lib/supabase/server';
import { cityPhotoKinds, communityPhotoKinds } from '@percho/shared/photo-kinds';

/** One photo on the wall. */
export interface CommunityPhotoDTO {
  id: string;
  /** The whole photo, at most 1600 wide (`PHOTO_SIZES.full`). */
  url: string;
  /** A square crop for the grid. */
  thumbUrl: string;
  /** The place it shows — the film's label for it. Empty when unknown. */
  name: string;
  /** "1.4 mi"; "0 mi" for the community's own places. Absent when unknown. */
  distance?: string;
  /** The author Google asks us to credit beside the photo. */
  credit?: string;
  width?: number;
  height?: number;
  /**
   * What the picture shows, most of all first (`photo-kinds.ts`, phase1553):
   * the side-by-side sets one place's pool beside another's by it. Only on
   * the community's own photographs, and on a city's; absent when its tags
   * name none of the kinds.
   */
  shows?: string[];
}

export interface GalleryPhotoRow {
  id: string;
  poi_id: string;
  status: string | null;
  rejection_reason?: string | null;
  reviewed_by: string | null;
  source: string | null;
  storage_path: string | null;
  content_hash: string | null;
  attribution: unknown;
  width_px: number | null;
  height_px: number | null;
  bytes: number | null;
  tagged_at: string | null;
  ai_tags: Record<string, unknown> | null;
  ai_score: number | null;
  enhanced_status: string | null;
  enhanced_meta: { width?: number; height?: number } | null;
}

export interface GalleryLink {
  poi_id: string;
  intent_bucket: string | null;
  distance_m: number | null;
  name: string;
}

interface FilmClip {
  photoId: string;
  name: string;
  distance: string;
}

/** The film's photos in play order, once each, with the label each plays under. */
export function filmClips(orderedClips: unknown): FilmClip[] {
  if (!Array.isArray(orderedClips)) return [];
  const out: FilmClip[] = [];
  const seen = new Set<string>();
  for (const raw of orderedClips) {
    const c = (raw ?? {}) as Record<string, unknown>;
    if (c.skipped === true || typeof c.photo_id !== 'string' || seen.has(c.photo_id)) continue;
    seen.add(c.photo_id);
    out.push({
      photoId: c.photo_id,
      name: typeof c.poi_name === 'string' ? c.poi_name.trim() : '',
      distance: typeof c.label_distance === 'string' ? c.label_distance : '',
    });
  }
  return out;
}

function credit(row: GalleryPhotoRow): string | undefined {
  // A Commons file under CC BY asks for the author and the licence beside it;
  // the link to the file is in the page's credits (`cityFilmCredits`).
  if (row.source === 'wikimedia_commons') {
    const a = row.attribution as { author?: unknown; licence?: unknown } | null;
    const author = typeof a?.author === 'string' && a.author.trim() ? a.author.trim() : '';
    const licence = typeof a?.licence === 'string' ? a.licence.trim() : '';
    return [author, licence].filter(Boolean).join(' · ') || undefined;
  }
  if (row.source !== 'google_places' && row.source !== 'agent_upload') return undefined;
  const authors = (row.attribution as { authorAttributions?: unknown } | null)?.authorAttributions;
  const first = Array.isArray(authors) ? (authors[0] as { displayName?: unknown }) : null;
  const name = typeof first?.displayName === 'string' ? first.displayName.trim() : '';
  return name || undefined;
}

/**
 * A hand-ingested file whose note says it came out of a home's listing gallery
 * (Vickery's pool, Windward's lake). The owner has not ruled on showing those
 * outside a film — FMLS material — so the wall holds them back until he
 * approves the photo by hand or a film uses it.
 */
const LISTING_MATERIAL = /\b(f?mls|listing|redfin|zillow)\b/i;

/** How a label says that a place is the community's own. */
const OWN = '0 mi';

/** A photo outside the film that a person chose, and that the plan could use. */
function isChosenExtra(row: GalleryPhotoRow, link: GalleryLink | undefined): boolean {
  if (!link || row.status === 'rejected' || row.source === 'agent_upload') return false;
  // The owner's own approval stands on its own, as it does in the plan.
  if (row.reviewed_by) return true;
  const note = (row.attribution as { source_note?: unknown } | null)?.source_note;
  const handIngested = row.source === 'community_site' && typeof note === 'string';
  if (!handIngested || !row.tagged_at || LISTING_MATERIAL.test(note)) return false;
  if (!initialVerdict(row).ok) return false;
  return !(link.intent_bucket === 'amenities' && isNotOwnPlace(row.ai_tags ?? {}));
}

/**
 * The wall: the film's photos in film order, then the chosen photos the film
 * left out — the community's own places first, then nearest first. PURE.
 */
export function galleryPhotos(input: {
  orderedClips: unknown;
  links: readonly GalleryLink[];
  rows: readonly GalleryPhotoRow[];
  /**
   * Whether a photo the film uses may be shown as a still. A community goes
   * by the photo's own status; a city's verdicts are its own (phase343), so
   * it passes a rule that only minds a rejection that holds everywhere.
   */
  filmPhotoOk?: (row: GalleryPhotoRow) => boolean;
  /** A city's film: what a photograph shows is said in a city's words. */
  ofCity?: boolean;
}): CommunityPhotoDTO[] {
  const filmPhotoOk = input.filmPhotoOk ?? ((r: GalleryPhotoRow) => r.status !== 'rejected');
  const rowById = new Map(input.rows.map((r) => [r.id, r]));
  const linkByPoi = new Map(input.links.map((l) => [l.poi_id, l]));
  const toDto = (row: GalleryPhotoRow, name: string, distance: string): CommunityPhotoDTO => {
    const by = credit(row);
    const path = row.storage_path as string;
    const tags = row.ai_tags?.tags;
    // A park a mile off is not the community's own.
    const shows = input.ofCity
      ? cityPhotoKinds(tags)
      : distance === OWN
        ? communityPhotoKinds(tags)
        : [];
    return {
      id: row.id,
      // Our own sizes, not Supabase's paid transformations (phase895).
      url: photoSizedUrl(path, 'full'),
      thumbUrl: photoSizedUrl(path, 'square'),
      name,
      ...(distance ? { distance } : {}),
      ...(by ? { credit: by } : {}),
      ...(row.width_px && row.height_px ? { width: row.width_px, height: row.height_px } : {}),
      ...(shows.length > 0 ? { shows } : {}),
    };
  };

  const film: Array<{ row: GalleryPhotoRow; clip: FilmClip }> = [];
  for (const clip of filmClips(input.orderedClips)) {
    const row = rowById.get(clip.photoId);
    if (row?.storage_path && filmPhotoOk(row)) film.push({ row, clip });
  }
  const inFilm = new Set(film.map((f) => f.row.id));
  const filmHashes = new Set(film.map((f) => f.row.content_hash).filter(Boolean));

  const candidates = input.rows.filter(
    (r) =>
      !inFilm.has(r.id) &&
      !!r.storage_path &&
      !(r.content_hash && filmHashes.has(r.content_hash)) &&
      isChosenExtra(r, linkByPoi.get(r.poi_id)),
  );
  const own = (r: GalleryPhotoRow) =>
    linkByPoi.get(r.poi_id)?.intent_bucket === 'amenities' ? 0 : 1;
  const far = (r: GalleryPhotoRow) =>
    linkByPoi.get(r.poi_id)?.distance_m ?? Number.MAX_SAFE_INTEGER;
  const extras = oneCopyPerPicture(candidates).kept.sort(
    (a, b) =>
      own(a) - own(b) ||
      far(a) - far(b) ||
      a.poi_id.localeCompare(b.poi_id) ||
      (b.ai_score ?? 0) - (a.ai_score ?? 0),
  );

  return [
    ...film.map(({ row, clip }) => {
      // A clip the assembly left unnamed still shows a place we can name.
      const link = linkByPoi.get(row.poi_id);
      const fallback = clipLabel({
        poiName: link?.name ?? '',
        bucket: link?.intent_bucket ?? null,
        distanceM: link?.distance_m ?? null,
      });
      return toDto(row, clip.name || fallback.name, clip.distance || fallback.distance);
    }),
    ...extras.map((row) => {
      const link = linkByPoi.get(row.poi_id);
      const label = clipLabel({
        poiName: link?.name ?? '',
        bucket: link?.intent_bucket ?? null,
        distanceM: link?.distance_m ?? null,
      });
      return toDto(row, label.name, label.distance);
    }),
  ];
}

const ROW_COLUMNS =
  'id, poi_id, status, rejection_reason, reviewed_by, source, storage_path, content_hash, attribution, width_px, height_px, bytes, tagged_at, ai_tags, ai_score, enhanced_status, enhanced_meta';

/** `.in()` lists are chunked: PostgREST sits behind an 8 KB header limit. */
const CHUNK = 50;

/**
 * The wall for one community and the film its page plays. Empty when there
 * is nothing to show. Never throws: the page is worth showing without it.
 */
export async function fetchCommunityPhotos(
  communityId: string,
  streamUid: string | undefined,
): Promise<CommunityPhotoDTO[]> {
  try {
    const sb = createServiceClient();
    const [{ data: assembly }, { data: linkRows }] = await Promise.all([
      streamUid
        ? sb
            .from('tour_assemblies')
            .select('ordered_clips')
            .or(`cf_stream_uid.eq.${streamUid},body_stream_uid.eq.${streamUid}`)
            .limit(1)
            .maybeSingle()
        : Promise.resolve({ data: null }),
      sb
        .from('community_pois')
        .select('poi_id, intent_bucket, distance_m, pois(display_name)')
        .eq('community_id', communityId)
        .neq('status', 'rejected')
        .limit(1000),
    ]);
    const links: GalleryLink[] = (
      (linkRows ?? []) as Array<{
        poi_id: string;
        intent_bucket: string | null;
        distance_m: number | null;
        pois: { display_name: string | null } | null;
      }>
    ).map((l) => ({
      poi_id: l.poi_id,
      intent_bucket: l.intent_bucket,
      distance_m: l.distance_m,
      name: l.pois?.display_name ?? '',
    }));

    const filmIds = filmClips(assembly?.ordered_clips).map((c) => c.photoId);
    const poiIds = links.map((l) => l.poi_id);
    const reads: Array<PromiseLike<{ data: unknown }>> = [];
    for (let i = 0; i < filmIds.length; i += CHUNK) {
      reads.push(
        sb
          .from('poi_photos')
          .select(ROW_COLUMNS)
          .in('id', filmIds.slice(i, i + CHUNK)),
      );
    }
    // Only what could be a chosen extra — not the hundreds of Google rows.
    for (let i = 0; i < poiIds.length; i += CHUNK) {
      reads.push(
        sb
          .from('poi_photos')
          .select(ROW_COLUMNS)
          .in('poi_id', poiIds.slice(i, i + CHUNK))
          .neq('status', 'rejected')
          .or('reviewed_by.not.is.null,source.eq.community_site')
          .limit(1000),
      );
    }
    const rows = new Map<string, GalleryPhotoRow>();
    for (const { data } of await Promise.all(reads)) {
      for (const r of (data ?? []) as GalleryPhotoRow[]) rows.set(r.id, r);
    }
    return galleryPhotos({
      orderedClips: assembly?.ordered_clips,
      links,
      rows: [...rows.values()],
    });
  } catch (err) {
    console.warn('[community] photos unavailable', err);
    return [];
  }
}

/**
 * A CITY film's photos as stills, in film order (phase574) — the film's own
 * and nothing else: a city's `approved` is "in the cut" too, and its plan
 * clears any hand approval it does not use (`city-plan.ts`). A shot the script
 * left unnamed takes its place's name. Never throws.
 */
export async function fetchCityFilmPhotos(orderedClips: unknown): Promise<CommunityPhotoDTO[]> {
  try {
    const sb = createServiceClient();
    const ids = filmClips(orderedClips).map((c) => c.photoId);
    const rows: GalleryPhotoRow[] = [];
    for (let i = 0; i < ids.length; i += CHUNK) {
      const { data } = await sb
        .from('poi_photos')
        .select(ROW_COLUMNS)
        .in('id', ids.slice(i, i + CHUNK));
      rows.push(...((data ?? []) as GalleryPhotoRow[]));
    }
    const poiIds = [...new Set(rows.map((r) => r.poi_id))];
    const links: GalleryLink[] = [];
    for (let i = 0; i < poiIds.length; i += CHUNK) {
      const { data } = await sb
        .from('pois')
        .select('id, display_name')
        .in('id', poiIds.slice(i, i + CHUNK));
      for (const p of data ?? []) {
        links.push({ poi_id: p.id, intent_bucket: null, distance_m: null, name: p.display_name });
      }
    }
    return galleryPhotos({
      orderedClips,
      links,
      rows,
      ofCity: true,
      filmPhotoOk: (r) => !(r.status === 'rejected' && isLegalRejection(r.rejection_reason)),
    });
  } catch (err) {
    console.warn('[city] photos unavailable', err);
    return [];
  }
}
