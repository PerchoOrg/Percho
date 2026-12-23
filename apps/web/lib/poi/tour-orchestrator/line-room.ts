/**
 * Room for every narration line (phase841). PURE.
 *
 * The worker places lines in order, speeds a long one up, pushes the next one
 * later, and DROPS a line that cannot finish before the film does
 * (`plan_narration_starts`). Martin Springs lost one line of five that way and
 * Palisades its last ("Costco, four minutes away." over a 2.5-second shot),
 * and nothing between the plan and the review page said so. The plan now
 * gives each line's shots the time its words need, so nothing is pushed and
 * nothing is dropped.
 */
import { TOUR_XFADE_S } from '../../feed/tour-segments';
import { WORDS_PER_SECOND } from './pace';

/** The worker's gap between two lines (`NARRATION_MIN_GAP_S`). */
export const LINE_GAP_S = 0.35;
/** As long as a still photo's clip is ever held (the recut tool's ceiling). */
export const LINE_ROOM_MAX_SHOT_S = 6;
const STEP_S = 0.5;

interface Shot {
  duration_s: number;
  engine?: string | null;
  /** Its photo plays as a clip made before, which is this long whatever is planned. */
  clip_s?: number;
}
interface Line {
  text?: string;
  startClip?: number;
  endClip?: number;
}

/** The shots, some lengthened so each line fits over its own. */
export function roomForLines<T extends Shot>(
  shots: readonly T[],
  lines: readonly Line[],
  longest: number = LINE_ROOM_MAX_SHOT_S,
): T[] {
  const out = shots.map((s) => ({ ...s }));
  for (const line of lines) {
    if (typeof line.startClip !== 'number') continue;
    const from = line.startClip;
    const to = Math.min(typeof line.endClip === 'number' ? line.endClip : from, out.length - 1);
    if (from > to) continue;
    const words = (line.text ?? '').trim().split(/\s+/).filter(Boolean).length;
    const need = words / WORDS_PER_SECOND + LINE_GAP_S;
    // On screen from this line's first shot to the next line's: each shot less
    // its crossfade, and the film's last shot keeps its whole length.
    const span = () =>
      out.slice(from, to + 1).reduce((n, s) => n + s.duration_s - TOUR_XFADE_S, 0) +
      (to === out.length - 1 ? TOUR_XFADE_S : 0);
    // Shortest first, a half second at a time. A Seedance clip and an agent's
    // footage are the length they were made at.
    for (let guard = 0; span() < need && guard < 200; guard++) {
      const open = out
        .slice(from, to + 1)
        .filter(
          (s) =>
            s.engine !== 'seedance' &&
            s.engine !== 'footage' &&
            s.clip_s === undefined &&
            s.duration_s + STEP_S <= longest,
        )
        .sort((a, b) => a.duration_s - b.duration_s)[0];
      if (!open) break;
      open.duration_s += STEP_S;
    }
  }
  return out;
}
