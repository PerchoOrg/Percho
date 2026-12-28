'use client';

/**
 * Boards that are past review, or parked, as a list (phase1264): each with
 * its photos in the film's order and the line under them, the film one tap
 * away (owner 2026-12-24: 「onshow 的也可以看到具体的照片和编排 不是只有video」).
 * The photos of one on show can be changed where they are (`ChangeShown`).
 */
import type { BoardDetail } from '@/lib/review/boards';
import { useCallback, useState } from 'react';
import { BoardFactsList, FactsOnShow } from './BoardFactsList';
import { BoardHead, PLAIN_BUTTON } from './BoardHead';
import { ChangeShown } from './ChangeShown';
import { RetryButton } from './RetryButton';
import { ShotStrip } from './ShotStrip';
import { ShotViewer } from './ShotViewer';
import { boardAction } from './board-api';
import { useWords } from './lang';

export function BoardList({ boards, now }: { boards: BoardDetail[]; now: number }) {
  return (
    <>
      {boards.map((b) => (
        <Row key={b.id} board={b} now={now} />
      ))}
    </>
  );
}

function Row({ board, now }: { board: BoardDetail; now: number }) {
  const [at, setAt] = useState<number | null>(null);
  const [watching, setWatching] = useState(false);
  const [changing, setChanging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<{ ok: boolean; words: string } | null>(null);
  const w = useWords();
  const close = useCallback(() => setAt(null), []);

  const sendBack = async () => {
    const note = window.prompt(w.cutBackPrompt)?.trim();
    if (!note) return;
    setBusy(true);
    const r = await boardAction(board.id, { action: 'cut-back', note });
    setBusy(false);
    setSaid(r.ok ? { ok: true, words: w.backWithNote } : { ok: false, words: r.error ?? w.failed });
  };

  return (
    <section className="mb-3.5 rounded-[12px] border border-line bg-surface">
      <BoardHead
        board={board}
        now={now}
        facts={[
          w.photos(board.shots.length),
          board.level === 'community' ? w.inCommunity(board.own) : '',
          board.seconds ? w.aboutSeconds(board.seconds) : '',
        ]}
      >
        {said ? (
          <span className={`font-semibold text-sm ${said.ok ? 'text-green' : 'text-red-700'}`}>
            {said.words}
          </span>
        ) : null}
        {board.state === 'show' && board.stream ? (
          <button type="button" onClick={() => setWatching(!watching)} className={PLAIN_BUTTON}>
            {watching ? w.closeFilm : w.watch}
          </button>
        ) : null}
        {board.state === 'show' && !said?.ok && !changing ? (
          <>
            {board.stale ? null : (
              <button
                type="button"
                disabled={busy}
                onClick={() => setChanging(true)}
                className={PLAIN_BUTTON}
              >
                {w.changePhotos}
              </button>
            )}
            <button type="button" disabled={busy} onClick={sendBack} className={PLAIN_BUTTON}>
              {w.sendBackDots}
            </button>
          </>
        ) : null}
        {board.error ? <RetryButton id={board.id} /> : null}
        {board.state === 'waiting' && !board.error ? (
          <RetryButton id={board.id} action="reopen" label={w.reviewThis} />
        ) : null}
      </BoardHead>
      <div className="px-3 pb-3">
        {board.error ? (
          <p className="mt-0 mb-2 text-red-700 text-sm">{w.stopped(board.error)}</p>
        ) : null}
        {board.state === 'waiting' && board.note ? (
          <p className="mt-0 mb-2 text-[13px] text-ink2">{board.note}</p>
        ) : null}
        <div className={watching ? 'grid items-start gap-3 md:grid-cols-[260px_1fr]' : ''}>
          {watching && board.stream ? (
            <iframe
              title={board.name}
              src={`https://iframe.videodelivery.net/${board.stream}?autoplay=true`}
              allow="autoplay; fullscreen"
              allowFullScreen
              className="aspect-[9/16] w-full max-w-[260px] rounded-xl border-0 bg-black"
            />
          ) : null}
          {changing ? (
            <ChangeShown
              board={board}
              onStop={() => setChanging(false)}
              onSent={(words) => {
                setChanging(false);
                setSaid({ ok: true, words });
              }}
            />
          ) : (
            <ShotStrip shots={board.shots} groups={board.groups} onOpen={setAt} />
          )}
        </div>
        {board.kind !== 'community' && !board.facts ? null : board.state === 'show' ? (
          <FactsOnShow board={board} />
        ) : (
          <BoardFactsList facts={board.facts} />
        )}
      </div>
      {at !== null ? (
        <ShotViewer shots={board.shots} groups={board.groups} n={at} onGo={setAt} onClose={close} />
      ) : null}
    </section>
  );
}
