/**
 * One storyboard (phase1032): the board to mark while it waits for review, its
 * cut once rendered, and where it stands in between.
 */
import { requireReviewer } from '@/lib/auth/require-reviewer';
import { readBoard } from '@/lib/review/boards';
import { createServiceClient } from '@/lib/supabase/server';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { z } from 'zod';
import { BoardReview } from '../_components/BoardReview';
import { CutReview } from '../_components/CutReview';
import { Refresh } from '../_components/Refresh';
import { RetryButton } from '../_components/RetryButton';

export const dynamic = 'force-dynamic';

const WHERE: Record<string, string> = {
  fixing:
    'The shots sent back are being replaced on the Mac mini. The board comes back under “To review”.',
  rendering: 'Passed. Rendering on the Mac mini; the cut comes back under “To watch”.',
  live: 'Going on show.',
  show: 'On show.',
  closed: 'A newer board of this place replaced this one.',
};

export default async function BoardPage({ params }: { params: Promise<{ id: string }> }) {
  const me = await requireReviewer();
  if (!me) redirect('/auth/continue?redirect=%2Freview');
  const { id } = await params;
  if (!z.string().uuid().safeParse(id).success) notFound();
  const board = await readBoard(createServiceClient(), id, me.id);
  if (!board) notFound();

  if (board.state === 'review' && !board.error) return <BoardReview board={board} />;
  if (
    (board.state === 'watch' || board.state === 'show' || board.state === 'live') &&
    board.stream
  ) {
    return <CutReview board={board} />;
  }
  return (
    <div>
      <Refresh />
      <div className="mb-3 flex flex-wrap items-baseline gap-x-3.5 gap-y-1">
        <Link href="/review" className="text-ink2">
          ← Queue
        </Link>
        <span className="font-semibold text-[17px]">{board.name}</span>
        <span className="text-ink2">
          {board.place} · {board.shots.length} shots · board v{board.version}
        </span>
      </div>
      <div className="rounded-[10px] border border-line bg-surface p-4">
        {board.error ? (
          <>
            <p className="m-0 text-red-700">Stopped: {board.error}</p>
            <RetryButton id={board.id} />
          </>
        ) : (
          <p className="m-0">{WHERE[board.state] ?? board.state}</p>
        )}
      </div>
    </div>
  );
}
