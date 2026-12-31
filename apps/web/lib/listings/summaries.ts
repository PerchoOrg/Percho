/**
 * Batch listing summaries for the mobile explore page (phase119).
 *
 * The app's Saved tab reads its homes here since phase1595, and nothing else
 * does: the two consumers this was built for are gone.
 *
 * One endpoint served two consumers with the SAME payload:
 *   - the CompareRail ("Next to what you've saved") needs price + thumb + city
 *     for each saved listing;
 *   - the FitCard's local derivation needs the saved homes' attributes
 *     (price / sqft / beds / city) to compute honest "N of your M saves…"
 *     attributions.
 *
 * The client stores saved listings as IDS ONLY (`state/saved.ts` — snapshots go
 * stale the moment a price changes), so both consumers must re-read fresh rows.
 * Splitting this into two endpoints would just be the same query twice.
 *
 * Same projection rule as `detail.ts`: absent means the key is OMITTED.
 */

import { remotePhotoRows } from '@/lib/listings/remote-photos';
import { createUncachedAnonClient } from '@/lib/supabase/server';
import { photoPublicUrl, preferredPhotoPath } from '@/lib/supabase/storage';

/** Hard cap on ids per request. The rail shows ~10; 24 is headroom, not a page. */
export const SUMMARY_IDS_LIMIT = 24;

export interface ListingSummaryDTO {
  id: string;
  address: string;
  city: string;
  state: string;
  price?: number;
  beds?: number;
  baths?: number;
  sqft?: number;
  thumbUrl?: string;
  /** FMLS listing number, FMLS listings only (IDX rule 13.7.b). */
  mlsNumber?: string;
}

type SummaryRow = {
  id: string;
  address: string;
  city: string;
  state: string | null;
  price: number | null;
  beds: number | null;
  baths: number | null;
  sqft: number | null;
  mls_number?: string | null;
  /** An FMLS home's first photo, served by the feed (`lib/listings/remote-photos.ts`). */
  remote_cover?: unknown;
};

type ThumbRow = {
  listing_id: string;
  storage_path: string;
  sort_order: number | null;
  enhanced_path?: string | null;
  enhanced_status?: string | null;
};

/**
 * Rows → DTOs, in the CALLER's id order — the rail renders saves
 * most-recent-first and the database returns rows in arbitrary order.
 */
export function projectSummaries(
  ids: readonly string[],
  rows: SummaryRow[],
  thumbs: ThumbRow[],
): ListingSummaryDTO[] {
  const thumbByListing = new Map<string, ThumbRow>();
  for (const t of thumbs) {
    const prev = thumbByListing.get(t.listing_id);
    const to = t.sort_order ?? Number.MAX_SAFE_INTEGER;
    const po = prev?.sort_order ?? Number.MAX_SAFE_INTEGER;
    if (!prev || to < po) thumbByListing.set(t.listing_id, t);
  }
  const byId = new Map(rows.map((r) => [r.id, r]));
  const out: ListingSummaryDTO[] = [];
  for (const id of ids) {
    const r = byId.get(id);
    if (!r) continue; // gone / inactive — the client renders what remains
    const thumb = thumbByListing.get(id);
    out.push({
      id: r.id,
      address: r.address,
      city: r.city,
      state: r.state ?? 'GA',
      ...(r.price != null && r.price > 0 ? { price: r.price } : {}),
      ...(r.beds != null ? { beds: r.beds } : {}),
      ...(r.baths != null ? { baths: r.baths } : {}),
      ...(r.sqft != null && r.sqft > 0 ? { sqft: r.sqft } : {}),
      ...(thumb ? { thumbUrl: photoPublicUrl(preferredPhotoPath(thumb)) } : {}),
      ...(r.mls_number?.trim() ? { mlsNumber: r.mls_number.trim() } : {}),
    });
  }
  return out;
}

/** Comma list → deduped valid uuids, capped. Pure, so the parse is testable. */
export function parseSummaryIds(raw: string | null): string[] {
  if (!raw) return [];
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const seen = new Set<string>();
  for (const part of raw.split(',')) {
    const id = part.trim();
    if (uuid.test(id)) seen.add(id);
    if (seen.size >= SUMMARY_IDS_LIMIT) break;
  }
  return [...seen];
}

export async function fetchListingSummaries(ids: readonly string[]): Promise<ListingSummaryDTO[]> {
  if (ids.length === 0) return [];
  const supabase = createUncachedAnonClient();

  const [rowRes, thumbRes] = await Promise.all([
    supabase
      .from('listings')
      .select(
        'id, address, city, state, price, beds, baths, sqft, mls_number, remote_cover:remote_photos->0',
      )
      .in('id', [...ids])
      .eq('status', 'active'),
    supabase
      .from('listing_photos')
      .select('listing_id, storage_path, sort_order, enhanced_path, enhanced_status')
      .in('listing_id', [...ids])
      .eq('status', 'ready'),
  ]);

  if (rowRes.error) throw new Error(`listing-summaries: read failed: ${rowRes.error.message}`);
  // Thumbs are decoration; a photo-read failure degrades to text-only cards.
  const rows = (rowRes.data ?? []) as SummaryRow[];
  const thumbs = [
    ...(thumbRes.error ? [] : ((thumbRes.data ?? []) as ThumbRow[])),
    ...rows.flatMap((r) => remotePhotoRows(r.id, r.remote_cover ? [r.remote_cover] : null)),
  ];

  return projectSummaries(ids, rows, thumbs);
}
