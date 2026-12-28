/**
 * A page of photos being marked on /review (phase1264). PURE.
 *
 * The form is the owner's: his photo pages (`photo-page.ts`, 「以后都用这种方式
 * 我只review 照片」) and, of /review, 「类似 photo-review-001 这种形式」 — tap the
 * photos that will not do, and one button answers for the whole page: a board
 * with nothing marked is passed, one with a mark is sent back.
 */
import { MARK_REASONS, type MarkReason, isPhotoProblem } from './board-view';
import { type Order, arranged } from './order';
import { MARK_REASON } from './photo-page';

export type Mark = { reason: MarkReason; note: string | null };
/** One board's marks, by shot number. */
export type Marks = ReadonlyMap<number, Mark>;

/** What the next tap on a photo makes of its mark: bad, good but not in this film, none. */
export function nextMark(mark: Mark | undefined): Mark | null {
  if (!mark) return { reason: MARK_REASON.bad, note: null };
  return mark.reason === MARK_REASON.bad ? { reason: MARK_REASON.off, note: null } : null;
}

/**
 * The page's marks once one shot is marked, or its mark changed or taken back.
 * PURE.
 *
 * A bad photo is bad in every film, so the mark goes on each board of the page
 * that shows the photo, and leaves them all with it (phase1280: he had marked
 * one picture of Piedmont Park on Spire's board and again on Viewpoint's, two
 * blocks down). "Not in this film" is that board's alone.
 */
export function markPhoto(
  all: ReadonlyMap<string, Marks>,
  boards: ReadonlyArray<{
    id: string;
    shots: ReadonlyArray<{ n: number; photoId: string }>;
  }>,
  at: { board: string; n: number },
  mark: Mark | null,
): Map<string, Marks> {
  const photo = boards.find((b) => b.id === at.board)?.shots.find((s) => s.n === at.n)?.photoId;
  const bad = mark !== null && isPhotoProblem(mark.reason);
  const out = new Map(all);
  for (const b of boards) {
    const marks = new Map(all.get(b.id));
    for (const s of b.shots) {
      if (s.photoId !== photo) continue;
      const was = marks.get(s.n);
      if (b.id === at.board || bad) {
        if (mark) marks.set(s.n, mark);
        else marks.delete(s.n);
      } else if (was && isPhotoProblem(was.reason)) marks.delete(s.n);
    }
    out.set(b.id, marks);
  }
  return out;
}

/** A board's marks by where each photo stands in this order: they are kept by the number it came with. PURE. */
export function placedMarks(
  board: Parameters<typeof arranged>[0],
  order: Order | undefined,
  marks: Marks,
): Marks {
  if (!order) return marks;
  return new Map(
    arranged(board, order).shots.flatMap((s) => {
      const mark = marks.get(s.was);
      return mark ? [[s.n, mark] as const] : [];
    }),
  );
}

/** What a mark is called on the photo: a tap's two in short, any other by its reason. */
export function markWords(mark: Mark): string {
  if (mark.reason === MARK_REASON.bad) return mark.note ?? 'Bad photo';
  if (mark.reason === MARK_REASON.off) return mark.note ?? 'Not in this film';
  return mark.reason;
}

/** A board's marks as the API takes them. */
export const marksBody = (marks: Marks) =>
  [...marks].map(([position, m]) => ({ position, reason: m.reason, note: m.note }));

/** The shots to look at: the ones nobody has, or all of them where that cannot be told or there is none. */
export function toLookAt<T extends { fresh: boolean }>(shots: readonly T[]): readonly T[] {
  const fresh = shots.filter((s) => s.fresh);
  return fresh.length > 0 ? fresh : shots;
}

export function tally(boards: Iterable<Marks>) {
  let bad = 0;
  let off = 0;
  let clean = 0;
  let marked = 0;
  for (const marks of boards) {
    if (marks.size === 0) clean += 1;
    else marked += 1;
    for (const m of marks.values()) {
      if (isPhotoProblem(m.reason)) bad += 1;
      else off += 1;
    }
  }
  return { bad, off, clean, marked };
}

/** Marks kept in the browser between visits: written, and read back past anything malformed. */
export const packMarks = (all: ReadonlyMap<string, Marks>): string =>
  JSON.stringify([...all].flatMap(([id, m]) => (m.size > 0 ? [[id, [...m]]] : [])));

export function unpackMarks(text: string | null): Map<string, Marks> {
  const out = new Map<string, Marks>();
  let raw: unknown;
  try {
    raw = JSON.parse(text ?? '[]');
  } catch {
    return out;
  }
  if (!Array.isArray(raw)) return out;
  for (const entry of raw) {
    const [id, list] = Array.isArray(entry) ? entry : [];
    if (typeof id !== 'string' || !Array.isArray(list)) continue;
    const marks = new Map<number, Mark>();
    for (const item of list) {
      const [n, m] = Array.isArray(item) ? item : [];
      const reason = MARK_REASONS.find((r) => r === m?.reason);
      if (typeof n === 'number' && reason)
        marks.set(n, { reason, note: typeof m.note === 'string' ? m.note : null });
    }
    if (marks.size > 0) out.set(id, marks);
  }
  return out;
}
