/**
 * What a storyboard shows and who may hold it (phase1032). PURE — shared by
 * the /review pages and the scripts that open boards.
 */
import type { FilmPart } from '@/lib/cities/chapters';
import type { FilmKind } from '@/lib/poi/tour-orchestrator/film-kind';

/** What a film's photographs are put under on its board: the kind of place each shows, or the part of a city's or a metro area's film its line is told in. */
export type ShotGroup = FilmKind | FilmPart;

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
 *
 * phase1269 (owner 2026-12-25: 「分成两类 照片不好 … 照片好但是和地方不符合 …
 * 根据我们之前的对话有各种原因你来加」): the reasons the 335 "Other" notes
 * gave most, and his own (「铁栅栏不好看」「半个汽车不好看」「大马路」), are
 * reasons of their own. A label once written is never renamed: the marks keep it.
 *
 * "Not this place" moved to the first kind on his word (2026-12-25:
 * 「挂错的不纠结了都不用了」): most of its marks were a photo filed under the
 * wrong place, which is wrong wherever that place is shown.
 */
export const PHOTO_REASONS = [
  'Something in the way',
  'Not this place',
  'Mostly road or parking lot',
  'Tells a buyer nothing',
  'Sign, not the place',
  'Blurry',
  'Words or pins on it',
  'People close up',
  'Close-up or goods',
  'A single home',
  'Other: the photo',
] as const;
export const PLACE_REASONS = [
  'Not what the line says',
  'Same scene twice',
  'One too many of these',
  'Other: not for this film',
] as const;
export const MARK_REASONS = [...PHOTO_REASONS, ...PLACE_REASONS] as const;
export type MarkReason = (typeof MARK_REASONS)[number];

/** What each reason covers, in the words of the marks that gave it. */
export const REASON_HINTS: Partial<Record<MarkReason, string>> = {
  'Something in the way': 'a fence, net, railing, car or window in front',
  'Mostly road or parking lot': 'the place small behind asphalt',
  'Tells a buyer nothing': 'empty lawn, bare dirt, treetops, covered pool',
  'Sign, not the place': 'a sign, marker or scoreboard fills it',
  Blurry: 'soft, dark, hazy, or small and blown up',
  'Words or pins on it': 'a logo, watermark, date or drawn mark',
  'People close up': 'a face or a pose; an animal as the subject',
  'Close-up or goods': 'one thing, a shelf, a phone snap of a plate',
  'A single home': 'one house, its yard, or a room inside',
  'Not this place': 'another school, business or town; the name is wrong',
  'Not what the line says': 'the words over it are about something else',
  'Same scene twice': 'as another shot in this film',
  'One too many of these': 'another homes aerial; the film has enough',
};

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
  'A place seen through a net or a fence, or behind a car',
  'Mostly road or parking lot, the place small behind it',
  'Nothing a buyer learns from: an empty lawn, bare dirt, treetops',
  'The same scene twice in one film',
  'A picture under a line about something else',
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
  /** The same in Chinese, for a reviewer who reads in it; left out where nobody wrote it. */
  zh?: string;
  /** The part of a city's or a metro area's film it is told in. */
  part?: FilmPart;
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

/**
 * The shots of a board to be swapped because their photo was refused for every
 * film (phase1280): its photos among `refused` (id → when it was refused). PURE.
 *
 * A community's re-plan always lets go of such a shot. A city's (and an area's) keeps one whose
 * line has no other picture (`held`, `city-swap.ts`), so there only what was
 * refused after the board opened counts, or the board would be planned again
 * for ever.
 */
export function toSwap(
  board: { kind: string; created_at: string; photo_ids: readonly string[] },
  refused: ReadonlyMap<string, string | null>,
): string[] {
  return board.photo_ids.filter((id) => {
    if (!refused.has(id)) return false;
    return (
      board.kind === 'community' || Date.parse(refused.get(id) ?? '') > Date.parse(board.created_at)
    );
  });
}
