'use client';

/**
 * A rendered cut, watched before it goes on show (phase1032). Put on show
 * runs `film:review live` on the Mac — a city's page checks go with it; sent
 * back, the same shots return as a new board with the note on top.
 */
import type { BoardDetail } from '@/lib/review/boards';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { boardAction } from './board-api';

export function CutReview({ board }: { board: BoardDetail }) {
  const router = useRouter();
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const act = async (body: Parameters<typeof boardAction>[1]) => {
    setBusy(true);
    setError(null);
    const r = await boardAction(board.id, body);
    setBusy(false);
    if (r.ok) router.push('/review?q=watch');
    else setError(r.error ?? 'failed');
  };
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-baseline gap-x-3.5 gap-y-1">
        <Link href="/review?q=watch" className="text-ink2">
          ← Queue
        </Link>
        <span className="font-semibold text-[17px]">
          {board.name}
          <span className="ml-1.5 rounded border border-line px-1 align-[2px] font-normal text-[11px] text-ink2 capitalize">
            {board.kind}
          </span>
        </span>
        <span className="text-ink2">
          {[
            board.place,
            `${board.shots.length} shots`,
            board.state === 'watch' ? 'rendered, not on show' : 'on show',
          ]
            .filter(Boolean)
            .join(' · ')}
        </span>
      </div>
      <div className="grid items-start gap-5 md:grid-cols-[340px_1fr]">
        <iframe
          title={board.name}
          src={`https://iframe.videodelivery.net/${board.stream}`}
          allow="autoplay; fullscreen"
          allowFullScreen
          className="aspect-[9/16] w-full rounded-xl border-0 bg-black"
        />
        <div className="rounded-[10px] border border-line bg-surface p-4">
          {board.state === 'watch' ? (
            <>
              <b>Watch it once through, with sound.</b>
              <p className="text-ink2 text-sm">
                Put on show runs the same checks as always; a city whose page is not whole is
                stopped and comes back here with the reason.
              </p>
              <button
                type="button"
                disabled={busy}
                onClick={() => act({ action: 'show' })}
                className="rounded-lg bg-green px-4 py-2 font-semibold text-white disabled:opacity-50"
              >
                Put on show
              </button>
              <textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Or say what is wrong: the shot, the second, what you heard"
                className="mt-3 mb-2 min-h-20 w-full rounded-lg border border-line p-2"
              />
              <button
                type="button"
                disabled={busy || note.trim() === ''}
                onClick={() => act({ action: 'cut-back', note })}
                className="rounded-lg bg-red-700 px-4 py-2 font-semibold text-white disabled:opacity-40"
              >
                Send back with this note
              </button>
              <p className="mt-2 mb-0 text-ink2 text-xs">
                The same shots come back as a new board with your note on top, so the photos it is
                about can be marked.
              </p>
            </>
          ) : (
            <p className="m-0">{board.state === 'live' ? 'Going on show…' : 'On show.'}</p>
          )}
          {error ? <p className="mt-2 mb-0 text-red-700 text-sm">{error}</p> : null}
        </div>
      </div>
    </div>
  );
}
