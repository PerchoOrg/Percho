/** A board's name, what it is of, its figures and when it came in, over its photos (phase1264). */
import type { BoardDetail } from '@/lib/review/boards';
import Link from 'next/link';
import { useWords } from './lang';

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
  const w = useWords();
  const times = [
    board.state === 'show' && board.shownAt
      ? w.shownTime(
          board.level === 'area',
          w.stamp(board.shownAt),
          w.ago(board.shownAt, now),
          board.shownBy,
        )
      : '',
    board.state === 'rendering' && board.passedAt
      ? w.passedTime(w.stamp(board.passedAt), w.ago(board.passedAt, now), board.passedBy)
      : '',
    w.cameInTime(w.stamp(board.cameIn), w.ago(board.cameIn, now)),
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
            {w.levels[board.level].one}
          </span>
          {board.withoutOwnFootage ? (
            <span className="ml-1.5 rounded border border-amber-300 bg-amber-50 px-1 align-[2px] text-[11px] text-amber-800">
              {w.noOwnFootage}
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
