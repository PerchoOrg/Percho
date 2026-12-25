/**
 * Writing down which version made a part of a place's content (phase1302;
 * table `content_stamps`, tracks in `versions.ts`).
 *
 * The runner calls `stampStep` when a step of `pnpm tour` ends well: every
 * track that step's work stands on at that level (`parts.ts`) gets a row at
 * the version it stands at today. A part made outside a step — a community's
 * facts, a translation — calls `stamp` itself.
 *
 * A stamp is a record, never a gate: it is written after the work, and a
 * failure to write it (the table not there yet, the network) is a warning and
 * nothing else. No film waits on one.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { type Level, tracksOfStep } from './parts';
import { type TrackKey, currentVersion } from './versions';

// biome-ignore lint/suspicious/noExplicitAny: written by the web's typed client and the scripts' untyped one
type Db = SupabaseClient<any>;

export interface StampOf {
  level: Level;
  placeId: string;
  /** The run it was made on, when it was made on one. */
  runId?: string | null;
  /** The model that answered, where the caller knows it. */
  model?: string | null;
}

/** One row a track, each at the version it stands at today. PURE. */
export function stampRows(of: StampOf, tracks: readonly TrackKey[]) {
  return tracks.map((track) => ({
    level: of.level,
    place_id: of.placeId,
    track,
    version: currentVersion(track),
    model: of.model ?? null,
    run_id: of.runId ?? null,
  }));
}

/** These tracks were just made for this place. Never throws. */
export async function stamp(sb: Db, of: StampOf, tracks: readonly TrackKey[]): Promise<void> {
  if (tracks.length === 0) return;
  try {
    const { error } = await sb.from('content_stamps').insert(stampRows(of, tracks));
    if (error) console.warn(`[stamps] ${tracks.join(', ')} not written: ${error.message}`);
  } catch (err) {
    console.warn(
      `[stamps] ${tracks.join(', ')} not written:`,
      err instanceof Error ? err.message : err,
    );
  }
}

/** A step of a run ended well: stamp what it made. Never throws. */
export async function stampStep(sb: Db, of: StampOf, step: string): Promise<void> {
  await stamp(sb, of, tracksOfStep(of.level, step));
}

/**
 * Whether a step's result is work done: not an error, not a step passed over,
 * not another run's answer carried along. PURE.
 */
export function didTheWork(result: unknown): boolean {
  if (!result || typeof result !== 'object') return true;
  return !('error' in result) && !('skipped' in result) && !('reused' in result);
}
