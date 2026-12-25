'use client';

/**
 * A film put on show from its board (phase1032; straight after the render
 * since phase1042), and under it every shot and line it was cut from (owner
 * 2026-12-24: 「onshow 的也可以看到具体的照片和编排 不是只有video」). Sent back, the
 * same shots return as a new board with the note on top; the film stays on
 * show until that board's film replaces it.
 */
import type { BoardDetail } from '@/lib/review/boards';
import { LEVEL_WORDS, stamp } from '@/lib/review/queue-view';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useState } from 'react';
import { ShotStrip } from './ShotStrip';
import { ShotViewer } from './ShotViewer';
import { boardAction } from './board-api';

export function CutReview({ board }: { board: BoardDetail }) {
  const router = useRouter();
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [at, setAt] = useState<number | null>(null);
  const close = useCallback(() => setAt(null), []);
  const act = async (body: Parameters<typeof boardAction>[1]) => {
    setBusy(true);
    setError(null);
    const r = await boardAction(board.id, body);
    setBusy(false);
    if (r.ok) router.push('/review');
    else setError(r.error ?? 'failed');
  };
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-baseline gap-x-3.5 gap-y-1">
        <Link href="/review?q=show" className="text-ink2">
          ← Queue
        </Link>
        <span className="font-semibold text-[17px]">
          {board.name}
          <span className="ml-1.5 rounded border border-line px-1 align-[2px] font-normal text-[11px] text-ink2">
            {LEVEL_WORDS[board.level].one}
          </span>
        </span>
        <span className="text-ink2">
          {[
            board.place,
            `${board.shots.length} shots`,
            board.shownAt ? `on show since ${stamp(board.shownAt)}` : 'on show',
            `came in ${stamp(board.cameIn)}`,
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
        <div>
          <div className="rounded-[10px] border border-line bg-surface p-4">
            <b>{board.level === 'area' ? 'Cut. On no card in the app yet.' : 'On show.'}</b>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Something wrong? Say what: the shot, the second, what you heard"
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
              about can be marked. This film stays on show until the new one is ready.
            </p>
            {error ? <p className="mt-2 mb-0 text-red-700 text-sm">{error}</p> : null}
          </div>
          <h2 className="mt-4 mb-2 font-semibold text-[15px]">
            Its photos, in order, and the lines
          </h2>
          {board.stale ? (
            <p className="mt-0 mb-2 text-ink2 text-sm">
              The film was planned again since it was cut, so its lines are not kept here.
            </p>
          ) : null}
          <div className="rounded-[10px] border border-line bg-surface p-3">
            <ShotStrip shots={board.shots} groups={board.groups} whole onOpen={setAt} />
          </div>
        </div>
      </div>
      {at !== null ? (
        <ShotViewer shots={board.shots} groups={board.groups} n={at} onGo={setAt} onClose={close} />
      ) : null}
    </div>
  );
}
