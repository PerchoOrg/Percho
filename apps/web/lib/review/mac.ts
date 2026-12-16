/**
 * The Mac's side of a storyboard command (phase1032): what `host_commands`
 * asked, checked on the Mac before anything reaches a command line — the
 * page's checks notwithstanding, as for the film steps (`mac-report.ts`).
 */
import type { TourDb } from '@/lib/poi/tour-steps/shared';
import { z } from 'zod';
import { BOARD_COMMANDS, type BoardKind } from './boards';

const args = z.object({ boardId: z.string().uuid() });
const SLUG = /^[a-z0-9][a-z0-9-]{0,80}$/;

/** What each command needs the board to be doing. */
const STATE_FOR: Record<(typeof BOARD_COMMANDS)[number], string> = {
  replan: 'fixing',
  render: 'rendering',
  live: 'live',
  resource: 'fixing',
};

export interface AskedBoard {
  board: { id: string; kind: BoardKind; run_id: string };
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
    .select('id, kind, community_id, city_id, run_id, state')
    .eq('id', parsed.data.boardId)
    .maybeSingle();
  if (!board) return { refused: 'refused: no such board' };
  if (board.state !== STATE_FOR[target]) {
    return { refused: `refused: the board is ${board.state}, not waiting to ${target}` };
  }
  const kind = board.kind as BoardKind;
  const placeId = (kind === 'city' ? board.city_id : board.community_id) as string;
  const { data: place } = await sb
    .from(kind === 'city' ? 'cities' : 'communities')
    .select('slug')
    .eq('id', placeId)
    .maybeSingle();
  const slug = (place as { slug?: string } | null)?.slug ?? '';
  if (!SLUG.test(slug)) return { refused: 'refused: the place has no usable slug' };
  return { board: { id: board.id, kind, run_id: board.run_id }, slug, placeId };
}
