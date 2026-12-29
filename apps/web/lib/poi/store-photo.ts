/**
 * Put one fetched picture into the library: the file under
 * `poi/<poi>/<hash32><ext>`, and its `poi_photos` row — pending, and not yet
 * queued for enhancement: `tag` queues what its filter keeps, as it does for
 * Google's photos (phase524). Queued here, 43% of these photos were enlarged
 * and then refused (phase1474: 10,621 of 24,944 in six days). Every source that
 * brings its own bytes ends here (a community's site, a school's, a city's,
 * Commons, the FMLS galleries); until phase1025 each wrote these twenty lines
 * itself.
 *
 * What differs between sources stays with them: where the bytes come from,
 * what counts as a copy, and what a failure means (a note, a skip, a throw) —
 * so this reports which half failed and why, and decides nothing.
 */
import { createHash } from 'node:crypto';
import type { Json } from '@/lib/supabase/database.types';
import type { createServiceClient } from '@/lib/supabase/server';
import { POI_PHOTO_BUCKET } from './entity-scope';

/**
 * The file extension a content type is stored under. It has to match the
 * bytes: the render worker and the enhancer open the file by path, and a WebP
 * saved as `.jpg` is a decode error two steps later rather than here. PURE.
 */
export function extensionFor(contentType: string): string {
  if (contentType.includes('png')) return '.png';
  if (contentType.includes('webp')) return '.webp';
  return '.jpg';
}

export const contentHashOf = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');

export type StoredPhoto =
  | { ok: true; id: string; contentHash: string }
  | { ok: false; stage: 'upload' | 'row'; message: string };

export async function storePoiPhoto(
  sb: ReturnType<typeof createServiceClient>,
  poiId: string,
  photo: {
    bytes: Buffer;
    contentType: string;
    width: number;
    height: number;
    source: 'community_site' | 'school_site' | 'city_site' | 'wikimedia_commons';
    attribution: Json;
    /** Passed when the caller has already hashed the bytes to look for a copy. */
    contentHash?: string;
  },
): Promise<StoredPhoto> {
  const contentHash = photo.contentHash ?? contentHashOf(photo.bytes);
  const storagePath = `poi/${poiId}/${contentHash.slice(0, 32)}${extensionFor(photo.contentType)}`;
  const { error: upErr } = await sb.storage
    .from(POI_PHOTO_BUCKET)
    .upload(storagePath, photo.bytes, { contentType: photo.contentType, upsert: true });
  if (upErr) return { ok: false, stage: 'upload', message: upErr.message };
  const { data, error } = await sb
    .from('poi_photos')
    .insert({
      poi_id: poiId,
      source: photo.source,
      storage_path: storagePath,
      content_hash: contentHash,
      width_px: photo.width,
      height_px: photo.height,
      bytes: photo.bytes.length,
      attribution: photo.attribution,
      // Pending, always: a person or the tagger decides what is shown.
      status: 'pending',
    })
    .select('id')
    .single();
  if (error || !data) return { ok: false, stage: 'row', message: error?.message ?? 'unknown' };
  return { ok: true, id: data.id, contentHash };
}
