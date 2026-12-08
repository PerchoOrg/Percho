/**
 * A home's photos where the FMLS feed serves them (phase783).
 *
 * Owner, 2026-12-07: every home for sale in a filmed community goes on its
 * community's page, and none of their photos is copied — 「现场动」: the app
 * draws the gallery itself, as the home card's photo strip. So an FMLS home
 * brought in by `scripts/admin/refresh-fmls-listings.ts` has no
 * `listing_photos` rows; its gallery is `listings.remote_photos`, the feed's
 * own URLs in the listing agent's order.
 *
 * Every reader of a listing's photos was written over `listing_photos` rows.
 * `remotePhotoRows` hands them the same shape, with the URL where the storage
 * path was — `photoPublicUrl` returns an absolute URL as it is — so a reader
 * adds these rows to the ones it read and draws both the same way.
 *
 * `enhanced_status: 'rejected'` is the state that means "serve the original"
 * (`preferredPhotoPath`): FMLS photos are shown unmodified.
 *
 * Pure.
 */

export interface RemotePhoto {
  url: string;
  w: number | null;
  h: number | null;
}

/** A `listing_photos` row, as far as the readers of photos use one. */
export interface RemotePhotoRow {
  listing_id: string;
  storage_path: string;
  enhanced_path: null;
  enhanced_status: 'rejected';
  sort_order: number;
  width: number | null;
  height: number | null;
}

const size = (v: unknown): number | null =>
  typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null;

/** `listings.remote_photos` as stored; anything that is not an https photo is dropped. */
export function remotePhotosOf(value: unknown): RemotePhoto[] {
  if (!Array.isArray(value)) return [];
  const out: RemotePhoto[] = [];
  for (const entry of value) {
    if (typeof entry !== 'object' || entry === null) continue;
    const { url, w, h } = entry as { url?: unknown; w?: unknown; h?: unknown };
    if (typeof url !== 'string' || !url.startsWith('https://')) continue;
    out.push({ url, w: size(w), h: size(h) });
  }
  return out;
}

/** The gallery as photo rows, in order. `value` is the column, or a list of its entries. */
export function remotePhotoRows(listingId: string, value: unknown): RemotePhotoRow[] {
  return remotePhotosOf(value).map((photo, i) => ({
    listing_id: listingId,
    storage_path: photo.url,
    enhanced_path: null,
    enhanced_status: 'rejected',
    sort_order: i,
    width: photo.w,
    height: photo.h,
  }));
}
