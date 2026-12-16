/**
 * What a storyboard shows and who may hold it (phase1032). PURE — shared by
 * the /review pages and the scripts that open boards.
 */

/** The reasons a reviewer gives for a shot they send back. */
export const MARK_REASONS = [
  'Sign, not the place',
  'Blurry',
  'Words or pins on it',
  'People close up',
  'Not this place',
  'Close-up or goods',
  'Same scene twice',
  'Other',
] as const;
export type MarkReason = (typeof MARK_REASONS)[number];

/**
 * What a reviewer marks: every kind of photo the owner has sent back so far
 * (phase1012–1031 boards), so a new reviewer judges as he does.
 */
export const REVIEW_CHECKLIST = [
  'A sign, marker or scoreboard instead of the place itself',
  'Blurry, or a small photo blown up',
  'Words, a logo, a phone number or a map pin over the picture',
  'People close enough to recognise',
  'Not this place: the wrong business, another town',
  'A close-up of a thing, or goods for sale outside a store',
  'A place seen through a net or a fence',
  'The same scene twice in one film',
  'Community films: a single home or an interior, or homes as the first shot',
] as const;

export const BOARD_STATES = [
  'review',
  'fixing',
  'rendering',
  // Not entered since phase1042: a rendered film goes straight on show.
  'watch',
  'live',
  'show',
  // A community with too few photos of its own, after one more look (phase1049).
  'waiting',
  'closed',
] as const;
export type BoardState = (typeof BOARD_STATES)[number];

/** A board left untouched this long is anyone's again. */
export const HOLD_MS = 30 * 60_000;

export function heldByOther(
  board: { held_by: string | null; held_at: string | null },
  me: string,
  now: number,
): boolean {
  if (!board.held_by || board.held_by === me || !board.held_at) return false;
  return now - new Date(board.held_at).getTime() < HOLD_MS;
}

/** One spoken line and the shots it is spoken over (1-based shot numbers). */
export interface BoardGroup {
  say: string | null;
  from: number;
  to: number;
}

/**
 * The film's narration laid over its shots: each segment covers
 * `startClip..endClip` (0-based, inclusive). Shots no line covers form groups
 * of their own with no words. This is what is SPOKEN — the per-shot `vo_line`
 * the old boards printed is the Curator's note and is never voiced.
 */
export function groupShots(
  count: number,
  segments: ReadonlyArray<{ text?: string; startClip?: number; endClip?: number }>,
): BoardGroup[] {
  const spans = segments
    .filter(
      (s) =>
        typeof s.startClip === 'number' && typeof s.endClip === 'number' && s.startClip < count,
    )
    .map((s) => ({
      say: s.text?.trim() || null,
      from: s.startClip as number,
      to: Math.min(s.endClip as number, count - 1),
    }))
    .sort((a, b) => a.from - b.from);
  const groups: BoardGroup[] = [];
  let next = 0;
  for (const span of spans) {
    if (span.from < next) continue;
    if (span.from > next) groups.push({ say: null, from: next + 1, to: span.from });
    groups.push({ say: span.say, from: span.from + 1, to: span.to + 1 });
    next = span.to + 1;
  }
  if (next < count) groups.push({ say: null, from: next + 1, to: count });
  return groups;
}

/** Photos on this board that the version before it did not show. */
export function newSince(ids: readonly string[], before: readonly string[] | null): Set<string> {
  if (!before) return new Set();
  const seen = new Set(before);
  return new Set(ids.filter((id) => !seen.has(id)));
}
