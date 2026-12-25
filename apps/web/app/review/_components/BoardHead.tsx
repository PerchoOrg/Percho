/** A board's name, what it is of, its figures and when it came in, over its photos (phase1264). */
import type { BoardDetail } from '@/lib/review/boards';
import { LEVEL_WORDS, ago, stamp } from '@/lib/review/queue-view';
import Link from 'next/link';

export function BoardHead({
  board,
  now,
  facts,
  children,
}: {
  board: BoardDetail;
  now: number;
  facts: string[];
  /** What can be done with it, at the right. */
  children: React.ReactNode;
}) {
  const by = (who: string | null) => (who ? ` by ${who}` : '');
  const times = [
    board.state === 'show' && board.shownAt
      ? `${board.level === 'area' ? 'Cut, on no card yet,' : 'On show since'} ${stamp(board.shownAt)} (${ago(board.shownAt, now)})${by(board.shownBy)}`
      : '',
    board.state === 'rendering' && board.passedAt
      ? `Passed ${stamp(board.passedAt)} (${ago(board.passedAt, now)})${by(board.passedBy)}`
      : '',
    `Came in ${stamp(board.cameIn)} (${ago(board.cameIn, now)})`,
  ].filter(Boolean);
  return (
    <div className="top-[45px] z-10 flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-t-[12px] bg-surface px-3 py-2 sm:sticky">
      <div className="mr-auto min-w-0">
        <div>
          <Link
            href={`/review/${board.id}`}
            target="_blank"
            className="font-semibold text-[17px] hover:underline"
          >
            {board.name}
          </Link>
          <span className="ml-1.5 rounded border border-line px-1 align-[2px] text-[11px] text-ink2">
            {LEVEL_WORDS[board.level].one}
          </span>
          {board.withoutOwnFootage ? (
            <span className="ml-1.5 rounded border border-amber-300 bg-amber-50 px-1 align-[2px] text-[11px] text-amber-800">
              No community footage
            </span>
          ) : null}
          <span className="ml-2 text-[13px] text-ink2">
            {[board.place, ...facts].filter(Boolean).join(' · ')}
          </span>
        </div>
        <div className="text-[12px] text-ink2">{times.join(' · ')}</div>
      </div>
      {children}
    </div>
  );
}

/** A quiet button beside the one that matters. */
export const PLAIN_BUTTON =
  'whitespace-nowrap rounded-lg border border-line bg-surface px-3 py-1.5 text-sm hover:border-green disabled:opacity-50';
