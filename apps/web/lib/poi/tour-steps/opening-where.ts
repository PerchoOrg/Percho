/**
 * `where` step (phase1367): the first line of the film a run holds, written
 * again to say where its community sits. See `tour-orchestrator/opening-where.ts`.
 *
 *   pnpm tour <slug> --run <id> --steps where,generate,assemble --off-air
 *
 * Changes the run's first line, and how long the stills under it are held so
 * the longer line fits. Every other line is word for word what it was; no
 * photo is chosen, moved or set aside, and the music stays. Nothing is
 * searched for and nothing is bought: where the place sits is read off
 * coordinates we hold — its county, the limits of the cities round it
 * (`cities.boundary`), their centres. On the Mac.
 */
import { stamp } from '@/lib/content/stamps';
import { TOUR_XFADE_S } from '@/lib/feed/tour-segments';
import { LINE_GAP_S, roomForLines } from '../tour-orchestrator/line-room';
import { timeline } from '../tour-orchestrator/narration';
import {
  OPENING_ADDED_MAX,
  OPENING_ADDED_MIN,
  openingWherePrompt,
  readOpeningWhere,
} from '../tour-orchestrator/opening-where';
import { WORDS_PER_SECOND } from '../tour-orchestrator/pace';
import { countWords } from '../tour-orchestrator/vo-pass';
import { MATERIAL_SECONDS_MAX } from './film-length';
import { scripted, stampOf } from './plan';
import { type RunRow, type TourDb, saveStep } from './shared';
import { placedByCode } from './where-it-sits';

interface FilmShot {
  duration_s: number;
  engine?: string | null;
  clip_s?: number;
}
interface Segment {
  index?: number;
  startClip?: number;
  endClip?: number;
  startS?: number;
  endS?: number;
  text?: string;
  words?: number;
}

/** Each line's times as its shots now run. PURE. */
function retimed<L extends Segment>(rows: readonly L[], shots: readonly FilmShot[]): L[] {
  const { starts, end } = timeline(shots, TOUR_XFADE_S);
  return rows.map((row) =>
    typeof row.startClip === 'number'
      ? {
          ...row,
          startS: starts[row.startClip] ?? row.startS,
          endS: starts[(row.endClip ?? row.startClip) + 1] ?? end,
        }
      : row,
  );
}

/**
 * The film with its first line said anew: the stills under that line held as
 * long as its words need, and every line's times moved by as much. PURE.
 */
export function withOpening<S extends FilmShot, L extends Segment>(
  shots: readonly S[],
  lines: readonly L[],
  text: string,
): { shots: S[]; lines: L[] } {
  const first = lines[0];
  if (!first) return { shots: [...shots], lines: [...lines] };
  const held = roomForLines(shots, [
    { text, startClip: first.startClip ?? 0, endClip: first.endClip ?? first.startClip ?? 0 },
  ]);
  return {
    shots: held,
    lines: retimed(lines, held).map((line, i) =>
      i === 0 ? { ...line, text, words: countWords(text) } : line,
    ),
  };
}

const seconds = (shots: readonly FilmShot[]) =>
  Number(timeline(shots, TOUR_XFADE_S).end.toFixed(1));

/** Whether the first line's words fit over its own stills, as the worker will place them. PURE. */
export function openingFits<S extends FilmShot, L extends Segment>(
  shots: readonly S[],
  lines: readonly L[],
): boolean {
  const first = lines[0];
  if (!first) return true;
  const from = first.startClip ?? 0;
  const to = Math.min(first.endClip ?? from, shots.length - 1);
  const span =
    shots.slice(from, to + 1).reduce((n, shot) => n + shot.duration_s - TOUR_XFADE_S, 0) +
    (to === shots.length - 1 ? TOUR_XFADE_S : 0);
  return span + 0.01 >= countWords(first.text ?? '') / WORDS_PER_SECOND + LINE_GAP_S;
}

/**
 * Words the first line may gain: its stills must be able to carry them (a
 * still is held six seconds at most), and the film must still end by ninety
 * seconds (the owner's ceiling, 2026-12-22: 「90以内」) — or by its own length,
 * where it runs longer than that today. Tuxedo Park's thirteen words made 88
 * seconds 93.5. Zero when not even a short clause fits. PURE.
 */
export function roomToSay<S extends FilmShot, L extends Segment>(
  shots: readonly S[],
  lines: readonly L[],
): number {
  const line = lines[0]?.text ?? '';
  const ceiling = Math.max(MATERIAL_SECONDS_MAX, seconds(shots));
  for (let gain = OPENING_ADDED_MAX; gain >= OPENING_ADDED_MIN; gain--) {
    const longer = `${line} ${Array.from({ length: gain }, () => 'word').join(' ')}`;
    const next = withOpening(shots, lines, longer);
    if (seconds(next.shots) <= ceiling && openingFits(next.shots, next.lines)) return gain;
  }
  return 0;
}

export async function runOpeningWhere(sb: TourDb, run: RunRow) {
  const step = run.step_results.photos as unknown as
    | {
        shots?: FilmShot[];
        narration?: {
          segments?: Segment[];
          sections?: Segment[];
          /** The film as it was before this step last ran: run again, it starts from here. */
          opening_was?: { text: string; held: number[] };
        };
      }
    | undefined;
  const was = step?.narration?.opening_was;
  const first = step?.narration?.segments?.[0];
  const span = { from: first?.startClip ?? 0, to: first?.endClip ?? first?.startClip ?? 0 };
  // Said again, not said twice: a second run starts from the line and the stills as they first were.
  const film = (step?.shots ?? []).map((shot, i) =>
    was && i >= span.from && i <= span.to
      ? { ...shot, duration_s: was.held[i - span.from] ?? shot.duration_s }
      : shot,
  );
  const lines = (step?.narration?.segments ?? []).map((line, i) =>
    was && i === 0 ? { ...line, text: was.text } : line,
  );
  const before = lines[0]?.text?.trim();
  if (run.scope.kind !== 'community' || film.length === 0 || !before) {
    return { error: 'no_film', message: 'this run holds no community film with a first line' };
  }
  const room = roomToSay(film, lines);
  if (room === 0) {
    return { error: 'no_room', message: `the film runs ${seconds(film)} s: no room for a clause` };
  }
  const [{ data: community }, placed] = await Promise.all([
    sb.from('communities').select('name').eq('id', run.entity_id).single(),
    placedByCode(sb, run.entity_id),
  ]);
  if (!community) throw new Error('no such community');
  if (!placed?.county) {
    return { error: 'not_placed', message: 'no county or no coordinates: nothing to say' };
  }
  const ask = { name: community.name as string, line: before, placed, room };
  const best = await scripted(
    `where ${run.entity_id}`,
    ask.name,
    (last) => openingWherePrompt(ask, last),
    (text) => readOpeningWhere(text, ask),
  );
  if (!best) return { error: 'narration_failed', message: 'no line came back' };
  // A line still at fault after its tries is not said: the film stays as it is.
  if (best.problems.length) {
    return { error: 'line_refused', message: best.problems.join('; '), tried: best.text, placed };
  }
  await stamp(sb, stampOf(run), ['lines.where']);

  const next = withOpening(film, lines, best.text);
  const sections = step?.narration?.sections;
  await saveStep(sb, run, 'photos', {
    ...step,
    shots: next.shots,
    narration: {
      ...step?.narration,
      segments: next.lines,
      ...(sections ? { sections: retimed(sections, next.shots) } : {}),
      opening_was: {
        text: before,
        held: film.slice(span.from, span.to + 1).map((shot) => shot.duration_s),
      },
    },
  });
  return {
    ok: true,
    before,
    after: best.text,
    placed,
    words: countWords(best.text) - countWords(before),
    seconds: seconds(next.shots),
    was: seconds(film),
  };
}
