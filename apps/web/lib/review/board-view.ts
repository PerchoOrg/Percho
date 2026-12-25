/**
 * What a storyboard shows and who may hold it (phase1032). PURE — shared by
 * the /review pages and the scripts that open boards.
 */

/**
 * The reasons a reviewer gives for a shot they send back, in two kinds
 * (owner 2026-12-19: 「第一类是照片本身的问题 这种是全局的 第二种是照片没问题但是
 * 不是对的地方 不能影响在别的地方用」):
 *
 *   · the photo itself is wrong — it is out of every film (`poi_photos` is
 *     rejected, by a person);
 *   · the photo is fine but not right here — the wrong place, the same scene
 *     twice in this film, a shot this film has enough of — it is out of this
 *     community's or city's film only.
 *
 * "Other" was one reason until then, and its notes were both kinds ("a fence
 * across the foreground", "a second homes shot"); it is two now.
 */
export const PHOTO_REASONS = [
  'Sign, not the place',
  'Blurry',
  'Words or pins on it',
  'People close up',
  'Close-up or goods',
  'Other: the photo',
] as const;
export const PLACE_REASONS = [
  'Not this place',
  'Same scene twice',
  'Other: not for this film',
] as const;
export const MARK_REASONS = [...PHOTO_REASONS, ...PLACE_REASONS] as const;
export type MarkReason = (typeof MARK_REASONS)[number];

/** The photo itself is wrong: out of every film. PURE. */
export const isPhotoProblem = (reason: string): boolean =>
  (PHOTO_REASONS as readonly string[]).includes(reason);

/** A reason the reviewer explains in their own words. */
export const needsNote = (reason: string): boolean => reason.startsWith('Other');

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

/** Photos on this board that no version a person judged before it showed. */
export function newSince(ids: readonly string[], before: readonly string[] | null): Set<string> {
  if (!before) return new Set();
  const seen = new Set(before);
  return new Set(ids.filter((id) => !seen.has(id)));
}
