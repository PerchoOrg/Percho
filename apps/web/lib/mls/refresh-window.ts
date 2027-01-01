/**
 * From when a pass of the FMLS refresh reads the feed's changes, or that it
 * must read everything (owner, 2027-01-01: 「你需要实时更新 … 如果能做增量的话
 * performance 可能会好一些」). Pure: the two dates are `mls_sync_state`'s.
 */

/** A change is asked for again this long after it was: the feed's clock and ours differ, and a row can land late. */
const OVERLAP_MS = 10 * 60_000;
/**
 * Everything is read this often. The changes name a home that was edited or
 * sold; one the feed simply dropped is only missed by reading them all.
 */
export const FULL_EVERY_MS = 6 * 3_600_000;

export interface SyncState {
  /** When the last pass that left nothing unread began. */
  readTo: string | null;
  /** The same, of the last pass over everything. */
  fullAt: string | null;
}

/** The instant to read changes from; null: read everything. */
export function changesFrom(state: SyncState, now: Date): Date | null {
  const readTo = Date.parse(state.readTo ?? '');
  const fullAt = Date.parse(state.fullAt ?? '');
  if (Number.isNaN(readTo) || Number.isNaN(fullAt)) return null;
  if (now.getTime() - fullAt >= FULL_EVERY_MS) return null;
  return new Date(readTo - OVERLAP_MS);
}
