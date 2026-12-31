/**
 * Which photos carry Homes.com's corner mark (`stamp-mark.ts`), read from
 * their files, and the refusal of them for every film and page. Looked for as
 * a photo is tagged (`tagPoiPhoto`, phase1570), and in what a community's plan
 * (phase1052) and a city's (phase1287) mean to show, for the photos tagged
 * before that.
 */
import { LEGAL_REASON_PREFIX } from '@/lib/cities/photo-verdict';
import { mapLimit } from '@/lib/utils/map-limit';
import { type TourDb, mustWrite } from './tour-steps/shared';
import { STAMP_DROP_REASON } from './tour-steps/shots';

/** A photo's file read once a process: a batch plans dozens of films over shared schools. */
const stampVerdicts = new Map<string, boolean>();

/** Files read at once, and how often one that does not come is asked for. */
const AT_ONCE = 8;
const TRIES = 3;

/**
 * Of these photos, the ids carrying a stock photo's mark (`hasStampMark`).
 *
 * Whatever brought them: until phase1570 only Google's were looked at, and a
 * home's listing carries the mark as well (Reserve at South River). What a
 * person uploaded is theirs to show and is not looked at.
 */
export async function stampedOf(sb: TourDb, ids: readonly string[]): Promise<string[]> {
  const { hasStampMark } = await import('./stamp-mark');
  const unread = ids.filter((id) => !stampVerdicts.has(id));
  const files: Array<{ id: string; storage_path: string }> = [];
  for (let i = 0; i < unread.length; i += 100) {
    const { data, error } = await sb
      .from('poi_photos')
      .select('id, storage_path')
      .neq('source', 'agent_upload')
      .in('id', unread.slice(i, i + 100));
    if (error) throw new Error(`could not look for a competitor's mark: ${error.message}`);
    files.push(...(data ?? []));
  }
  await mapLimit(files, AT_ONCE, async ({ id, storage_path }) => {
    for (let tried = 1; tried <= TRIES; tried++) {
      const { data: blob } = await sb.storage.from('listing-photos').download(storage_path);
      if (blob) {
        stampVerdicts.set(id, await hasStampMark(new Uint8Array(await blob.arrayBuffer())));
        return;
      }
      await new Promise((again) => setTimeout(again, 500 * tried));
    }
    // An unread file is left in: the render reads it again and fails loudly.
    console.warn(`photo ${id} could not be read, so not looked at for a competitor's mark`);
  });
  return ids.filter((id) => stampVerdicts.get(id));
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
