/**
 * A tour's wait for its photographs to be enlarged by the render workers.
 *
 * As long as anything moves, and an hour past the last thing that did: one of
 * the tour's own photographs, or the one first in line for all of them. The
 * line is worked a place at a time (`claim_enhance_job`, phase1495), so a
 * place at its end sees none of its own done until every place before it is.
 * Only its own were watched until phase1510: of 51 tours running at once on
 * 2026-12-30, nine had waited an hour for their turn, gave up, and were
 * planned without the community's own photographs, which `plan` drops while
 * they are small. A photo a dead worker held is taken back after half an hour
 * (`reclaim_stale_jobs`), so a line that stands still for an hour has no
 * worker at it.
 */
import type { TourDb } from './shared';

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

/** How many still waited when it gave up; 0 when all are done. */
export async function waitForEnlarged(
  sb: TourDb,
  poiIds: string[],
  {
    waiting = () => {},
    now = Date.now,
    pause = (ms) => new Promise((r) => setTimeout(r, ms)),
  }: {
    waiting?: (left: number) => void;
    now?: () => number;
    pause?: (ms: number) => Promise<unknown>;
  } = {},
): Promise<number> {
  let left = Number.POSITIVE_INFINITY;
  let movedAt = now();
  let first = await firstInLine(sb);
  for (;;) {
    const { data, error } = await sb
      .from('poi_photos')
      .select('id')
      .in('poi_id', poiIds)
      .neq('status', 'rejected')
      .in('enhanced_status', ['queued', 'processing']);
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
