/**
 * A film's photographs put in the order a reviewer gave them (phase1392), its
 * lines as they are. PURE.
 *
 * A line whose photographs are the ones it had, in whatever order, keeps how
 * long each is held. One that gained or lost any has its words shared out over
 * what it has now, each held for the words said over it as a retold film's are
 * (`laidShots`). Nothing is written or voiced again: the words do not change.
 */
import { TOUR_XFADE_S } from '@/lib/feed/tour-segments';
import { groupShots } from '@/lib/review/board-view';
import { type Order, isOrderOf } from '@/lib/review/order';
import { roomForLines } from './line-room';
import { type NarrationSection, buildSections, timeline } from './narration';
import { HELD_MAX_S, laidShots } from './retell';
import { countWords } from './vo-pass';

interface Shot {
  photo_id: string;
  duration_s: number;
  engine?: string | null;
  clip_s?: number;
}
interface Segment {
  text?: string;
  startClip?: number;
  endClip?: number;
}

/** So many words over so many photographs, as evenly as they go. */
const shared = (words: number, over: number): number[] =>
  Array.from({ length: over }, (_, i) => Math.floor(words / over) + (i < words % over ? 1 : 0));

/** Null when the order is not of this film. */
export function reorderedFilm<S extends Shot, G extends Segment>(
  film: { shots: readonly S[]; segments: readonly G[] },
  order: Order,
): {
  shots: Array<S & { stop: number }>;
  segments: G[];
  sections: NarrationSection[];
} | null {
  const groups = groupShots(film.shots.length, film.segments);
  const board = { shots: film.shots.map((s) => ({ photoId: s.photo_id })), groups };
  if (!isOrderOf(order, board)) return null;
  const byPhoto = new Map(film.shots.map((s) => [s.photo_id, s]));
  const laid = order.map(({ line, photos }) => {
    const g = groups[line];
    const had = film.shots.slice((g?.from ?? 1) - 1, g?.to ?? 0);
    const has = photos.flatMap((p) => byPhoto.get(p) ?? []);
    const same = has.length === had.length && had.every((s) => has.includes(s));
    const text = g?.say ?? '';
    return same || !text
      ? has
      : laidShots(has, [
          { start: 0, end: has.length - 1, text, words: shared(countWords(text), has.length) },
        ]);
  });
  const starts: number[] = [];
  const placed = laid.flatMap((shots, k) => {
    starts.push(laid.slice(0, k).reduce((n, l) => n + l.length, 0));
    return shots.map((s) => ({ ...s, stop: k + 1 }));
  });
  const segmentOf = (line: number) =>
    film.segments.find((s) => s.startClip === (groups[line]?.from ?? 0) - 1);
  const lines = order.flatMap(({ line }, k) => {
    const segment = segmentOf(line);
    const startClip = starts[k] ?? 0;
    return segment
      ? [{ ...segment, startClip, endClip: startClip + (laid[k]?.length ?? 1) - 1 }]
      : [];
  });
  const shots = roomForLines(placed, lines, HELD_MAX_S);
  const { starts: at, end } = timeline(shots, TOUR_XFADE_S);
  return {
    shots,
    segments: lines.map((l) => ({
      ...l,
      index: order.findIndex((_, k) => starts[k] === l.startClip),
      startS: at[l.startClip] ?? 0,
      endS: at[l.endClip + 1] ?? end,
    })),
    sections: buildSections(shots, TOUR_XFADE_S, true),
  };
}
