/**
 * A community film of a length the owner named (phase1063.20).
 *
 * A community's film is about a minute: nine places around it, twelve to
 * fifteen shots, clips nudged into 55–65 s (`scheduler.ts`). Owner 2026-12-19,
 * on Old Town Suwanee — a historic district whose character is its streets,
 * park, music barn and playground rather than a clubhouse — 「如果是可以充分反映
 * 这个社区的不要局限在一个固定的数目和形式」, then 「old town 社区上线90秒」.
 *
 * The length is named per film (`pnpm tour <slug> --seconds 90`), kept on the
 * run as `step_results.length` and carried to the community's later runs. A
 * film nobody named a length for is planned exactly as before.
 */
import { DURATION_MAX, DURATION_MIN, onScreenS } from '../tour-orchestrator/scheduler';
import { SURROUNDING_POI_BUDGET } from './photos';

export const FILM_SECONDS_MIN = 60;
export const FILM_SECONDS_MAX = 120;
/** What a shot takes on screen, crossfade off: the minute film's fifteen to eighteen. */
const SECONDS_A_SHOT = 3.3;
const STEP_S = 0.5;

/** The length named on a run, or null. PURE. */
export function namedSeconds(stepResults: unknown): number | null {
  const s = (stepResults as { length?: { seconds?: unknown } } | null)?.length?.seconds;
  return typeof s === 'number' && s >= FILM_SECONDS_MIN && s <= FILM_SECONDS_MAX ? s : null;
}

/** The places and shots a film of `seconds` is cut from, given the community's own shots. PURE. */
export function lengthBudget(
  seconds: number,
  ownShots: number,
): { places: number; surroundingShots: number } {
  return {
    places: Math.round((SURROUNDING_POI_BUDGET * seconds) / 60),
    surroundingShots: Math.max(0, Math.round(seconds / SECONDS_A_SHOT) - ownShots),
  };
}

/**
 * The cut's photo clips lengthened or shortened, evenly, until the film is
 * `seconds` on screen — to the half-second step a clip moves by. PURE.
 *
 * The scheduler fits its clips to a minute before the cut is trimmed; this is
 * the same nudge on the cut that is left. The shortest clip grows first and
 * the longest shrinks first, so no shot carries the difference alone. A paid
 * clip and an agent's footage keep the length they were made at. When the
 * clips cannot reach it inside their bounds the film is as near as they get.
 */
export function fitToSeconds<T extends { duration_s: number; engine?: string | null }>(
  shots: readonly T[],
  seconds: number,
): T[] {
  const d = shots.map((s) => s.duration_s);
  const free = shots.map((s) => s.engine !== 'seedance' && s.engine !== 'footage');
  const total = () => onScreenS(d);
  const pick = (room: (i: number) => boolean, better: (a: number, b: number) => boolean) => {
    let at = -1;
    for (let i = 0; i < d.length; i++) {
      if (free[i] && room(i) && (at < 0 || better(d[i] ?? 0, d[at] ?? 0))) at = i;
    }
    return at;
  };
  for (let guard = d.length * 20; guard > 0 && total() < seconds - STEP_S / 2; guard--) {
    const i = pick(
      (k) => (d[k] ?? 0) + STEP_S <= DURATION_MAX,
      (a, b) => a < b,
    );
    if (i < 0) break;
    d[i] = (d[i] ?? 0) + STEP_S;
  }
  for (let guard = d.length * 20; guard > 0 && total() > seconds + STEP_S / 2; guard--) {
    const i = pick(
      (k) => (d[k] ?? 0) - STEP_S >= DURATION_MIN,
      (a, b) => a > b,
    );
    if (i < 0) break;
    d[i] = (d[i] ?? 0) - STEP_S;
  }
  return shots.map((s, i) =>
    d[i] === s.duration_s ? s : { ...s, duration_s: d[i] ?? s.duration_s },
  );
}
