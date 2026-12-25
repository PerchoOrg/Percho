/**
 * Which photos carry Homes.com's corner mark (`stamp-mark.ts`), read from
 * their files, and the refusal of them for every film and page. Asked by a
 * community's plan (phase1052) and a city's (phase1284).
 */
import { LEGAL_REASON_PREFIX } from '@/lib/cities/photo-verdict';
import { type TourDb, mustWrite } from './tour-steps/shared';
import { STAMP_DROP_REASON } from './tour-steps/shots';

/** A photo's file read once a process: a batch plans dozens of films over shared schools. */
const stampVerdicts = new Map<string, boolean>();

/** Of these photos, the ids carrying a stock photo's mark (`hasStampMark`). */
export async function stampedOf(
  sb: TourDb,
  photos: Array<{ id: string; storage_path: string | null }>,
): Promise<string[]> {
  const { hasStampMark } = await import('./stamp-mark');
  const verdicts = await Promise.all(
    photos.map(async (p) => {
      const known = stampVerdicts.get(p.id);
      if (known !== undefined) return known;
      if (!p.storage_path) return false;
      const { data: blob } = await sb.storage.from('listing-photos').download(p.storage_path);
      // An unread file is left in: the render reads it again and fails loudly.
      if (!blob) return false;
      const marked = await hasStampMark(new Uint8Array(await blob.arrayBuffer()));
      stampVerdicts.set(p.id, marked);
      return marked;
    }),
  );
  return photos.filter((_, i) => verdicts[i]).map((p) => p.id);
}

/** Refused wherever they are used: a competitor's (owner 2026-12-17: 「如果是不要用 有竞争关系」). */
export async function refuseStamped(sb: TourDb, ids: readonly string[]): Promise<void> {
  if (ids.length === 0) return;
  await mustWrite(
    `refuse ${ids.length} photo(s) with a competitor's mark`,
    sb
      .from('poi_photos')
      .update({
        status: 'rejected',
        rejection_reason: STAMP_REFUSAL,
        reviewed_at: new Date().toISOString(),
      })
      .in('id', [...ids]),
  );
}

/** Binds every city too (`bindsEveryCity`), and `rejudge-photos` leaves it alone. */
export const STAMP_REFUSAL = `${LEGAL_REASON_PREFIX}${STAMP_DROP_REASON}`;
