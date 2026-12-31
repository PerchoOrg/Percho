/**
 * A film's photographs and the render workers that enlarge them.
 *
 * They are chosen first and enlarged after (phase1550). Until then every usable
 * photograph of a film's places was enlarged before the plan looked at them,
 * and a quarter of them were shown: enlarging was what bounded how many films
 * could be made in an hour. Now `plan` counts a photograph as large as it will
 * be (`playedSize`), and what it chose is asked for here. Before the plan go
 * only those whose words or pins have to come out first (`enlargeFirst`).
 *
 * The wait lasts as long as anything moves, and an hour past the last thing
 * that did: one of the film's own photographs, or the one first in line for all
 * of them. The line is worked a place at a time (`claim_enhance_job`,
 * phase1495), so a place at its end sees none of its own done until every place
 * before it is. Only its own were watched until phase1510: of 51 tours running
 * at once on 2026-12-30, nine had waited an hour for their turn, gave up, and
 * were planned without the community's own photographs, which `plan` dropped
 * while they were small. A photo a dead worker held is taken back after half an
 * hour (`reclaim_stale_jobs`), so a line that stands still for an hour has no
 * worker at it.
 */
import { playedSize } from '../enlarged-size';
import { isTooLowRes } from '../tour-orchestrator/scheduler';
import { type TourDb, mustWrite } from './shared';
import { pinsLeftOn, wordsLeftOn } from './shots';

const STILL_MS = 60 * 60_000;

/** Whose turn it is, by the worker's own rule. Undefined when it cannot be read. */
async function firstInLine(sb: TourDb): Promise<string | null | undefined> {
  const { data, error } = await sb
    .from('poi_photos')
    .select('id')
    .eq('enhanced_status', 'queued')
    .order('tagged_at', { ascending: true, nullsFirst: true })
    .order('id', { ascending: true })
    .limit(1);
  return error ? undefined : (data[0]?.id ?? null);
}

export interface Waiting {
  waiting?: (left: number) => void;
  now?: () => number;
  pause?: (ms: number) => Promise<unknown>;
}

/** How many still waited when it gave up; 0 when all are done. */
export async function waitForEnlarged(
  sb: TourDb,
  /** Every usable photograph of these places, or these photographs. */
  of: { places: string[] } | { photos: string[] },
  {
    waiting = () => {},
    now = Date.now,
    pause = (ms) => new Promise((r) => setTimeout(r, ms)),
  }: Waiting = {},
): Promise<number> {
  const owed = () => {
    const q = sb.from('poi_photos').select('id').in('enhanced_status', ['queued', 'processing']);
    return 'photos' in of
      ? q.in('id', of.photos)
      : q.in('poi_id', of.places).neq('status', 'rejected');
  };
  let left = Number.POSITIVE_INFINITY;
  let movedAt = now();
  let first = await firstInLine(sb);
  for (;;) {
    const { data, error } = await owed();
    if (!error) {
      if (data.length === 0) return 0;
      if (data.length < left) {
        left = data.length;
        movedAt = now();
      }
    }
    if (now() - movedAt > STILL_MS) {
      const next = await firstInLine(sb);
      if (next !== undefined) {
        if (next === first) return left;
        first = next;
        movedAt = now();
      }
    }
    if (Number.isFinite(left)) waiting(left);
    await pause(5_000);
  }
}

/** These photographs put in the workers' line: those never in it, and with `again` those that failed. */
export async function askEnlarged(
  sb: TourDb,
  photoIds: readonly string[],
  { again = true }: { again?: boolean } = {},
): Promise<void> {
  if (photoIds.length === 0) return;
  await mustWrite(
    `queue ${photoIds.length} photo(s) of the film for enhancement`,
    sb
      .from('poi_photos')
      .update({ enhanced_status: 'queued', enhanced_error: null })
      .in('id', [...photoIds])
      .in('enhanced_status', again ? ['none', 'failed'] : ['none']),
  );
}

/**
 * The photographs a film shows, enlarged: asked for, waited for, and looked at
 * as they came out. `unfit` are those it cannot show after all — too small, once
 * enlarging them had failed or their words were cut away, or with words or a map
 * pin that would not come out: `plan` leaves them out when it is run again.
 */
export async function enlargeShown(
  sb: TourDb,
  photoIds: readonly string[],
  wait: Waiting = {},
): Promise<{ left: number; unfit: string[] }> {
  if (photoIds.length === 0) return { left: 0, unfit: [] };
  await askEnlarged(sb, photoIds);
  const left = await waitForEnlarged(sb, { photos: [...photoIds] }, wait);
  const { data, error } = (await sb
    .from('poi_photos')
    .select('id, status, reviewed_by, width_px, height_px, enhanced_status, enhanced_meta')
    .in('id', [...photoIds])) as {
    data: Array<{
      id: string;
      status: string | null;
      reviewed_by: string | null;
      width_px: number | null;
      height_px: number | null;
      enhanced_status: string | null;
      enhanced_meta: { width?: number; height?: number } | null;
    }> | null;
    error: { message: string } | null;
  };
  if (error) throw new Error(`the film's photographs could not be read: ${error.message}`);
  const unfit = (data ?? []).filter((p) => {
    const { width, height } = playedSize(p);
    // As the plan judges them (`computeFinalShots`): a person's own approval keeps the words
    // and the pin.
    const kept = Boolean(p.reviewed_by) && p.status === 'approved';
    return (
      (!kept && (wordsLeftOn(p.enhanced_meta) || pinsLeftOn(p.enhanced_meta))) ||
      (width > 0 && height > 0 && isTooLowRes(width, height))
    );
  });
  return { left, unfit: unfit.map((p) => p.id) };
}

/**
 * How many of these are not enlarged yet; what was never asked for is asked for
 * now. For a step that cannot wait (`runGenerate` on the web).
 */
export async function stillEnlarging(sb: TourDb, photoIds: readonly string[]): Promise<number> {
  if (photoIds.length === 0) return 0;
  await askEnlarged(sb, photoIds, { again: false });
  const { data, error } = await sb
    .from('poi_photos')
    .select('id')
    .in('id', [...photoIds])
    .in('enhanced_status', ['queued', 'processing']);
  if (error) throw new Error(`the film's photographs could not be read: ${error.message}`);
  return data.length;
}
