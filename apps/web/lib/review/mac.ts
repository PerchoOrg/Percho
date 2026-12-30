/**
 * The Mac's side of a storyboard command (phase1032): what `host_commands`
 * asked, checked on the Mac before anything reaches a command line — the
 * page's checks notwithstanding, as for the film steps (`mac-report.ts`).
 */
import type { TourDb } from '@/lib/poi/tour-steps/shared';
import { z } from 'zod';
import { BOARD_COMMANDS, type BoardKind, scopeOf } from './boards';

const args = z.object({ boardId: z.string().uuid() });
const SLUG = /^[a-z0-9][a-z0-9-]{0,80}$/;

/** What each command needs the board to be doing. */
const STATE_FOR: Record<(typeof BOARD_COMMANDS)[number], string> = {
  replan: 'fixing',
  render: 'rendering',
  live: 'live',
  resource: 'fixing',
  retell: 'fixing',
};

export interface AskedBoard {
  board: {
    id: string;
    kind: BoardKind;
    run_id: string;
    version: number;
    photo_ids: string[];
    created_at: string;
    note: string | null;
    passed_by: string | null;
    /** The cut its render made, once it has one. */
    assembly_id: string | null;
  };
  slug: string;
  placeId: string;
}

export async function askedBoard(
  sb: TourDb,
  cmd: { target: string; args: unknown },
): Promise<AskedBoard | { refused: string }> {
  const parsed = args.safeParse(cmd.args);
  const target = BOARD_COMMANDS.find((c) => c === cmd.target);
  if (!parsed.success || !target) return { refused: 'refused: not a board command this Mac runs' };
  const { data: board } = await sb
    .from('film_boards')
    .select(
      'id, kind, community_id, city_id, metro_area_id, run_id, version, state, photo_ids, created_at, note, passed_by, assembly_id',
    )
    .eq('id', parsed.data.boardId)
    .maybeSingle();
  if (!board) return { refused: 'refused: no such board' };
  if (board.state !== STATE_FOR[target]) {
    return { refused: `refused: the board is ${board.state}, not waiting to ${target}` };
  }
  const kind = board.kind as BoardKind;
  const scope = scopeOf(kind);
  const placeId = board[scope.idColumn] as string;
  const { data: place } = await sb
    .from(scope.entityTable as 'communities')
    .select('slug')
    .eq('id', placeId)
    .maybeSingle();
  const slug = (place as { slug?: string } | null)?.slug ?? '';
  if (!SLUG.test(slug)) return { refused: 'refused: the place has no usable slug' };
  const { id, run_id, version, photo_ids, created_at, note, passed_by, assembly_id } = board;
  return {
    board: { id, kind, run_id, version, photo_ids, created_at, note, passed_by, assembly_id },
    slug,
    placeId,
  };
}

/**
 * The Mac's two lanes for boards, side by side (phase1497; owner 2026-12-29:
 * 「要多路并发 一个做board 一个做review 一个做渲染 不要线性处理」).
 *
 * Films wait on the render workers. Five at once since phase1265 (owner
 * 2026-12-25: 「能再快点吗？我看cpu还有空间」), eight since phase1474: the 590 films
 * told again on 2026-12-28 were cut eight at a time, 71-82 an hour. The page
 * says the number too (`FILMS_AT_ONCE` in `lib/worker-hub/queues.ts`).
 *
 * A board sent back is a minute of plan, spent waiting on the models. It shared
 * the films' eight places until 2026-12-30, and waited for a film to be done.
 */
const AT_ONCE = { films: 8, boards: 6 };

/** Which of the boards' commands to start now, given those running. PURE. */
export function boardsToStart<C extends { target: string }>(
  waiting: readonly C[],
  running: ReadonlyArray<{ target: string }>,
): C[] {
  const lane = (c: { target: string }) => (c.target === 'render' ? 'films' : 'boards');
  const room = { ...AT_ONCE };
  for (const c of running) room[lane(c)] -= 1;
  return waiting.filter((c) => {
    room[lane(c)] -= 1;
    return room[lane(c)] >= 0;
  });
}

/**
 * What the Mac runs for a board's piece of work, after `pnpm --silent`. PURE.
 *
 * A render cuts the plan its run holds, which is the board that was passed:
 * neither kind of film plans again here. Until phase1308 a city's did
 * (`plan,generate,assemble,page`), so its script was cut a second time after
 * the pass and the film could differ from the board.
 */
export function boardTourArgs(
  target: 'replan' | 'resource' | 'render' | 'retell',
  of: {
    slug: string;
    /** Made the city film's way: a city's board, or a metro area's. */
    city: boolean;
    /** The run to work on: the board's, or its re-telling's (`retellingRun`). */
    runId: string;
    boardId: string;
  },
): string[] {
  if (target === 'replan') {
    return ['tour', of.slug, '--run', of.runId, '--steps', 'plan', '--keep-board', of.boardId];
  }
  // New lines over the photographs as they stand (phase1392): never `--regroup`,
  // a person has put them in order.
  if (target === 'retell') return ['tour', of.slug, '--run', of.runId, '--steps', 'retell'];
  if (target === 'resource') {
    return [
      'tour',
      of.slug,
      '--steps',
      'research,facts,resolve,photos,ingest,listings,schools,tag,around,plan',
      '--fresh',
    ];
  }
  return of.city
    ? ['tour', of.slug, '--run', of.runId, '--steps', 'generate,assemble,page', '--no-seedance']
    : [
        'tour',
        of.slug,
        '--run',
        of.runId,
        '--steps',
        // `facts` before the page (phase1307): nothing for a community asked at
        // its board; the ask, for one that was never asked or whose ask failed.
        'generate,facts,explore,assemble',
        '--off-air',
        // No new paid clip (owner 2026-12-19: 「不用新的seedance 我觉得
        // 效果很一般 很假 不如一张好看的高清照片」); one already made is reused.
        '--no-seedance',
      ];
}

/**
 * The line of a tour step that failed, from what the tour printed. The result
 * follows the step's name (`plan … FAILED — …`) or, for a step that waits on
 * the worker, its last progress note on the same line (`assemble … `, then
 * `\r  cutting the film…` notes, then `FAILED — …`). phase1112: the
 * Mac read only the first, took Hoschton's failed render for done, and put an
 * older cut on show. Returned without the notes, as the board shows it.
 */
export function failedStep(lines: readonly string[]): string | undefined {
  for (const line of lines) {
    const m = /^(\w+ … )(?:[\s\S]*…\s+)?(FAILED\b[\s\S]*)$/.exec(line);
    if (m) return `${m[1]}${m[2]}`;
  }
  return undefined;
}

/**
 * Why a board's command stopped, for the board: from everything it printed,
 * trimmed, its errors last. PURE.
 */
export function whyStopped(lines: readonly string[]): string | undefined {
  // The step that stopped and what it printed after, on one line
  // (phase1022.11): Loganville's board read only `"error": {` — the first
  // line of a 402 whose message said Gemini's credit was gone.
  const lastStep = lines.findLastIndex((l) => /^\w+ … /.test(l));
  return (
    lines.find((l) => l.startsWith('stopped:')) ??
    failedStep(lines) ??
    // `film:review live` says in words that a page is not whole; without this
    // Kennesaw's board showed the last line printed, a warning (phase1430).
    lines.find((l) => /: (?:NOT put on show|page after the film NOT whole) — /.test(l)) ??
    (lastStep >= 0 ? lines.slice(lastStep).join(' ').replace(/\s+/g, ' ') : undefined) ??
    lines.filter((l) => /FAILED|error/i.test(l)).at(-1) ??
    lines.at(-1)
  );
}

/**
 * What a re-planned board says of the shots that left it with no mark of its
 * reviewer's (phase1280): their photo was refused on another film. The board's
 * own note is kept where nobody marked it. Null for a plain send-back. PURE.
 */
export function swapNote(
  board: { photo_ids: readonly string[]; note: string | null },
  marked: ReadonlySet<string>,
  refused: readonly string[],
): string | null {
  const at = refused.filter((id) => !marked.has(id)).map((id) => board.photo_ids.indexOf(id) + 1);
  if (at.length === 0) return null;
  const words = `Taken out, refused on another film: shot${at.length === 1 ? '' : 's'} ${at.join(', ')} of the last version.`;
  return marked.size === 0 && board.note ? `${board.note} ${words}` : words;
}
