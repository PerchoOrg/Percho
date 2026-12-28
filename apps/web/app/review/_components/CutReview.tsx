'use client';

/**
 * A film put on show from its board (phase1032; straight after the render
 * since phase1042), and under it every shot and line it was cut from (owner
 * 2026-12-24: 「onshow 的也可以看到具体的照片和编排 不是只有video」). Sent back, the
 * same shots return as a new board with the note on top, or with its photos
 * changed here (`ChangeShown`); the film stays on show until that board's film
 * replaces it.
 */
import type { BoardDetail } from '@/lib/review/boards';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useState } from 'react';
import { FactsOnShow } from './BoardFactsList';
import { PLAIN_BUTTON } from './BoardHead';
import { ChangeShown } from './ChangeShown';
import { ShotStrip } from './ShotStrip';
import { ShotViewer } from './ShotViewer';
import { boardAction } from './board-api';
import { useWords } from './lang';

export function CutReview({ board }: { board: BoardDetail }) {
  const router = useRouter();
  const w = useWords();
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [at, setAt] = useState<number | null>(null);
  const [changing, setChanging] = useState(false);
  const close = useCallback(() => setAt(null), []);
  const act = async (body: Parameters<typeof boardAction>[1]) => {
    setBusy(true);
    setError(null);
    const r = await boardAction(board.id, body);
    setBusy(false);
    if (r.ok) router.push('/review');
    else setError(r.error ?? w.failed);
  };
  return (
    <div>
      <div className="mb-3 flex flex-wrap items-baseline gap-x-3.5 gap-y-1">
        <Link href="/review?q=show" className="text-ink2">
          {w.queueBack}
        </Link>
        <span className="font-semibold text-[17px]">
          {board.name}
          <span className="ml-1.5 rounded border border-line px-1 align-[2px] font-normal text-[11px] text-ink2">
            {w.levels[board.level].one}
          </span>
        </span>
        <span className="text-ink2">
          {[
            board.place,
            w.shots(board.shots.length),
            board.shownAt ? w.onShowSinceLower(w.stamp(board.shownAt)) : w.onShowLower,
            w.cameInLower(w.stamp(board.cameIn)),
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
          {changing ? null : (
            <div className="rounded-[10px] border border-line bg-surface p-4">
              <b>{board.level === 'area' ? w.areaCutDone : w.onShowDone}</b>
              <textarea
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={w.cutPlaceholder}
                className="mt-3 mb-2 min-h-20 w-full rounded-lg border border-line p-2"
              />
              <button
                type="button"
                disabled={busy || note.trim() === ''}
                onClick={() => act({ action: 'cut-back', note })}
                className="rounded-lg bg-red-700 px-4 py-2 font-semibold text-white disabled:opacity-40"
              >
                {w.sendWithNote}
              </button>
              <p className="mt-2 mb-0 text-ink2 text-xs">{w.cutBackNote}</p>
              {error ? <p className="mt-2 mb-0 text-red-700 text-sm">{error}</p> : null}
            </div>
          )}
          <div className="mt-4 mb-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 first:mt-0">
            <h2 className="m-0 font-semibold text-[15px]">{w.itsPhotos}</h2>
            {board.stale || changing ? null : (
              <button type="button" onClick={() => setChanging(true)} className={PLAIN_BUTTON}>
                {w.changePhotos}
              </button>
            )}
          </div>
          {board.stale ? <p className="mt-0 mb-2 text-ink2 text-sm">{w.cutStale}</p> : null}
          <div className="rounded-[10px] border border-line bg-surface p-3">
            {changing ? (
              <ChangeShown
                board={board}
                onStop={() => setChanging(false)}
                onSent={() => router.push('/review')}
              />
            ) : (
              <ShotStrip shots={board.shots} groups={board.groups} whole onOpen={setAt} />
            )}
            {board.kind === 'community' || board.facts ? <FactsOnShow board={board} /> : null}
          </div>
        </div>
      </div>
      {at !== null ? (
        <ShotViewer shots={board.shots} groups={board.groups} n={at} onGo={setAt} onClose={close} />
      ) : null}
    </div>
  );
}
