/**
 * One storyboard (phase1032): the board to mark while it waits for review, its
 * film once on show, and where it stands in between.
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
  rendering: 'Passed. Rendering on the Mac mini; the film goes on show when it is ready.',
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
  if (board.state === 'show' && board.stream) return <CutReview board={board} />;
  if (board.state === 'waiting') {
    return (
      <div>
        <div className="mb-3 flex flex-wrap items-baseline gap-x-3.5 gap-y-1">
          <Link href="/review?q=waiting" className="text-ink2">
            ← Need photos
          </Link>
          <span className="font-semibold text-[17px]">{board.name}</span>
          <span className="text-ink2">
            {board.place} · {board.shots.length} shots · board v{board.version}
          </span>
        </div>
        <div className="mb-3 rounded-[10px] border border-line bg-surface p-4">
          <p className="m-0">{board.note ?? 'Waiting for photos of the community.'}</p>
          <RetryButton id={board.id} action="reopen" label="Review this board" />
        </div>
        <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4 lg:grid-cols-6">
          {board.shots.map((s) => (
            <figure key={s.photoId} className="m-0">
              <img
                src={s.url}
                alt=""
                className="aspect-[9/16] w-full rounded bg-line object-cover"
              />
              <figcaption className="mt-0.5 text-[11.5px] text-ink2 leading-tight">
                {s.n} · {s.label}
              </figcaption>
            </figure>
          ))}
        </div>
      </div>
    );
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
