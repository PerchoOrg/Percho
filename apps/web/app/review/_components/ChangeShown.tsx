'use client';

/**
 * The photos of a film on show, changed as on To review and sent back there
 * (phase1404; owner 2026-12-28: 「已上线的也应该支持类似to review里 对照片或者顺序的
 * 改动 然后重新打回to review」). Nothing is sent until its button is pressed, and
 * the film stays on show until the new one is passed.
 *
 * `data-changing` keeps the list still meanwhile (`Refresh.tsx`).
 */
import type { BoardDetail } from '@/lib/review/boards';
import { type Order, movable, orderOf, sameOrder } from '@/lib/review/order';
import { type Marks, marksBody, placedMarks, tally } from '@/lib/review/photo-marks';
import { useState } from 'react';
import { PLAIN_BUTTON } from './BoardHead';
import { MarkKeys, PhotoGrid } from './PhotoGrid';
import { boardAction } from './board-api';
import { useWords } from './lang';

export function ChangeShown({
  board,
  onStop,
  onSent,
}: {
  board: BoardDetail;
  onStop: () => void;
  /** What became of it, in words. */
  onSent: (words: string) => void;
}) {
  const w = useWords();
  const [marks, setMarks] = useState<Marks>(new Map());
  const [put, setPut] = useState<Order | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const order = put && !sameOrder(put, orderOf(board)) ? put : undefined;
  const k = marks.size;

  const send = async (retell: boolean) => {
    setBusy(true);
    setError(null);
    const r = await boardAction(board.id, {
      action: 'change-shown',
      ...(order ? { order: order.map((l) => ({ ...l, photos: [...l.photos] })) } : {}),
      ...(k ? { marks: marksBody(placedMarks(board, order, marks)) } : {}),
      ...(retell ? { retell } : {}),
    });
    setBusy(false);
    if (r.ok) onSent(k ? w.changedSwap(k) : retell ? w.tellingAgain : w.changedOrder);
    else setError(r.error ?? w.failed);
  };

  const { bad, off } = tally([marks]);
  const said = [bad ? w.nBad(bad) : '', off ? w.nOff(off) : '', w.changeStays].filter(Boolean);
  return (
    <div data-changing>
      <MarkKeys moving={movable(board)} />
      <PhotoGrid
        board={board}
        marks={marks}
        order={order}
        mine
        busy={busy}
        onMark={(n, mark) =>
          setMarks((was) => {
            const next = new Map(was);
            if (mark) next.set(n, mark);
            else next.delete(n);
            return next;
          })
        }
        onOrder={setPut}
        onTellAgain={() => send(true)}
      />
      <div className="sticky bottom-0 z-20 mt-2.5 flex flex-wrap items-center gap-2.5 border-line border-t bg-surface py-2.5 text-sm">
        <span className="mr-auto text-[13px] text-ink2">
          {said.join(' · ')}
          {error ? <span className="ml-2 text-red-700">{error}</span> : null}
        </span>
        <button type="button" disabled={busy} onClick={onStop} className={PLAIN_BUTTON}>
          {w.changeStop}
        </button>
        <button
          type="button"
          disabled={busy || (k === 0 && !order)}
          onClick={() => send(false)}
          className="whitespace-nowrap rounded-lg bg-green px-3 py-1.5 font-semibold text-sm text-white disabled:opacity-50"
        >
          {busy ? w.sending : k ? w.changeSwap(k) : w.changeOrder}
        </button>
      </div>
    </div>
  );
}
