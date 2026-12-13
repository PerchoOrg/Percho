/**
 * Helpers for the `listing-photos` and `community-photos` Supabase
 * Storage buckets.
 *
 * listing-photos. Public bucket, public URLs.
 * community-photos. PRIVATE bucket — buyer
 * invisible. We only build storage paths here; reads go through signed
 * URLs minted server-side.
 */

const BUCKET = 'listing-photos';

/**
 * A photo row as `preferredPhotoPath` needs it.
 *
 * Structural, not the generated Row type: `listing_photos` and `poi_photos`
 * carry the same four columns and both go through here.
 */
export interface EnhanceablePhotoRow {
  storage_path: string;
  enhanced_path?: string | null;
  enhanced_status?: string | null;
}

/**
 * Which file to actually serve for a photo — the enhanced one whenever it
 * exists.
 *
 * ── No approval gate (owner, 2026-08-29) ────────────────────────────────────
 *
 * The 2026-08-03 migration said the enhanced file "is NEVER used implicitly"
 * and required `enhanced_status = 'approved'`, set by hand in /admin. Owner:
 * 「no you dont need approve the enhanced one, they should be the default
 * options for any photos we are using」. So presence of the FILE is the gate;
 * only an explicitly bad outcome is skipped.
 *
 * It is a real difference, not a tidy-up. Measured on the live bucket the same
 * day: originals are 800×531, enhanced are **1600×1062** — `enhance.py` runs
 * Real-ESRGAN ×2 on any source under 2400px. An 80-photo sample of the feed
 * pool had an enhanced file for every single one.
 *
 * NOT applied to `scripts/render-worker/*.py`, which keeps its own
 * `approved_enhanced_path`. Changing what a paid render pipeline reads would
 * invalidate finished clips, and that is the owner's call to make separately.
 */
export function preferredPhotoPath(row: EnhanceablePhotoRow): string {
  const status = row.enhanced_status;
  if (status === 'rejected' || status === 'failed') return row.storage_path;
  return row.enhanced_path ?? row.storage_path;
}

/**
 * A photo that is not in Storage: an FMLS home's, served from the feed's own
 * CDN (`lib/listings/remote-photos.ts`). Its "path" is the whole URL, and it
 * is served as it is — nothing of ours can resize it.
 */
function isRemotePhoto(storagePath: string): boolean {
  return storagePath.startsWith('https://');
}

export function photoPublicUrl(storagePath: string): string {
  if (isRemotePhoto(storagePath)) return storagePath;
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!base) {
    // In SSR contexts we always have it; this branch is just defensive.
    return `/storage/${BUCKET}/${storagePath}`;
  }
  return `${base.replace(/\/$/, '')}/storage/v1/object/public/${BUCKET}/${storagePath}`;
}

export function nextPhotoStoragePath(listingId: string, fileName: string): string {
  const ext = (fileName.split('.').pop() ?? 'jpg').toLowerCase();
  const safeExt = ['jpg', 'jpeg', 'png', 'webp'].includes(ext) ? ext : 'jpg';
  // Use crypto.randomUUID — available in browsers and Node 19+.
  const id =
    globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return `${listingId}/${id}.${safeExt}`;
}

export const LISTING_PHOTOS_BUCKET = BUCKET;
