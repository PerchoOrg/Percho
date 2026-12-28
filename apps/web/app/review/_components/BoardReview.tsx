'use client';

/**
 * A storyboard under review (phase1032): every shot in film order with the
 * line spoken over it. Tap a photo to mark it, with one reason; then Pass
 * (rendered, off air) or Send back the marked shots (only they are replaced).
 * Its photos can be dragged into another order, as on the list.
 *
 * The board is held while it is open — taken on arrival, kept every few
 * minutes, let go on leaving — so two reviewers never judge one film.
 */
import type { BoardDetail, BoardShot } from '@/lib/review/boards';
import {
  type Order,
  arranged,
  lineMax,
  movable,
  movePhoto,
  orderOf,
  putFirst,
  runsOf,
  sameOrder,
} from '@/lib/review/order';
import { type Mark, marksBody } from '@/lib/review/photo-marks';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Fragment, useEffect, useState } from 'react';
import { BoardFactsList } from './BoardFactsList';
import { GroupHead } from './GroupHead';
import { OrderBar } from './OrderBar';
import { ReasonPicker } from './ReasonPicker';
import { answerBoard, boardAction, inOrder, releaseOnLeave } from './board-api';
import { DropBar, useDragPhotos } from './drag-photos';
import { useWords } from './lang';

const KEEP_HOLD_MS = 5 * 60_000;

function Checklist() {
  const w = useWords();
  return (
    <>
      <ul className="m-0 list-disc pl-4">
        {w.checklist.map((c) => (
          <li key={c} className="mb-1">
            {c}
          </li>
        ))}
      </ul>
      <p className="mt-2 mb-0 text-ink2">{w.lookAtPhotos}</p>
      <p className="mt-2 mb-0 text-ink2">{w.unmarkedStay}</p>
    </>
  );
}

function Shot({
  shot,
  mark,
  picking,
  onTap,
  onMark,
  onFirst,
}: {
  shot: BoardShot;
  mark: Mark | undefined;
  picking: boolean;
  onTap: () => void;
  onMark: (mark: Mark) => void;
  /** Makes it the film's first; left out for the one that is, and where photos do not move. */
  onFirst: (() => void) | undefined;
}) {
  const w = useWords();
  const details = [
    shot.kind ? `${w.term(shot.kind)}${shot.distance ? ` ${shot.distance}` : ''}` : '',
    w.term(shot.source),
    shot.paid ? w.aiMotion : '',
    shot.photoId.slice(0, 8),
  ].filter(Boolean);
  return (
    <figure className="m-0">
      <button
        type="button"
        onClick={onTap}
        aria-label={w.shotAria(shot.n)}
        className={`relative block aspect-[9/16] w-full overflow-hidden rounded-lg bg-line p-0 ${
          mark
            ? 'outline outline-[3px] outline-red-700'
            : picking
              ? 'outline outline-[3px] outline-green'
              : ''
        }`}
      >
        {shot.url ? (
          <img
            src={shot.url}
            alt=""
            loading="lazy"
            draggable={false}
            className={`h-full w-full object-cover ${mark ? 'brightness-[.55] grayscale' : ''}`}
          />
        ) : null}
        <span className="absolute top-1.5 left-1.5 rounded bg-black/60 px-1.5 font-semibold text-white text-xs">
          {shot.n}
        </span>
        {shot.fresh ? (
          <span className="absolute top-1.5 right-1.5 rounded bg-red-700 px-1.5 font-semibold text-[11px] text-white">
            {w.isNew}
          </span>
        ) : null}
        {mark ? (
          <span className="absolute inset-x-0 bottom-0 bg-red-700 px-2 py-1 text-left text-white text-xs">
            {w.reason(mark.reason)}
            {mark.note ? `: ${mark.note}` : ''} · {w.tapToUndo}
          </span>
        ) : null}
      </button>
      <figcaption className="mt-1 text-[11.5px] text-ink2 leading-snug">
        <b className="font-semibold text-ink">{shot.label}</b>
        <br />
        {details.join(' · ')}
        {shot.flag ? (
          <>
            <br />
            <span className={shot.flagBad ? 'text-red-700' : ''}>{w.term(shot.flag)}</span>
          </>
        ) : null}
        {shot.card ? (
          <>
            <br />
            <span className="mt-0.5 inline-block rounded bg-green/10 px-1 text-green">
              {shot.card}
            </span>
          </>
        ) : null}
        {shot.n === 1 ? <b className="block font-semibold text-green">{w.opener}</b> : null}
        {onFirst ? (
          <button type="button" onClick={onFirst} className="block p-0 text-green underline">
            {w.putFirst}
          </button>
        ) : null}
        {picking && !mark ? <ReasonPicker onPick={onMark} /> : null}
      </figcaption>
    </figure>
  );
}

export function BoardReview({ board }: { board: BoardDetail }) {
  const router = useRouter();
  const w = useWords();
  const [held, setHeld] = useState<'asking' | 'mine' | 'taken'>(board.heldBy ? 'taken' : 'asking');
  const [marks, setMarks] = useState<Map<number, Mark>>(new Map());
  const [factsOut, setFactsOut] = useState<ReadonlySet<string>>(new Set());
  const [picking, setPicking] = useState<number | null>(null);
  const [onlyNew, setOnlyNew] = useState(false);
  const [order, setOrder] = useState<Order>(() => orderOf(board));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Take the board, keep it while the page is open, let go on leaving.
  useEffect(() => {
    if (board.heldBy) return;
    let alive = true;
    const hold = () =>
      boardAction(board.id, { action: 'hold' }).then((r) => {
        if (alive) setHeld(r.ok ? 'mine' : 'taken');
      });
    hold();
    const t = setInterval(hold, KEEP_HOLD_MS);
    const leave = () => releaseOnLeave(board.id);
    window.addEventListener('pagehide', leave);
    return () => {
      alive = false;
      clearInterval(t);
      window.removeEventListener('pagehide', leave);
    };
  }, [board.id, board.heldBy]);

  const fresh = board.shots.filter((s) => s.fresh).length;
  const tap = (n: number) => {
    if (marks.has(n)) {
      const next = new Map(marks);
      next.delete(n);
      setMarks(next);
      setPicking(null);
    } else setPicking(picking === n ? null : n);
  };
  const mark = (n: number, why: Mark) => {
    setMarks(new Map(marks).set(n, why));
    setPicking(null);
  };
  const act = async (body: Parameters<typeof boardAction>[1]) => {
    setBusy(true);
    setError(null);
    const r = await answerBoard(board.id, inOrder(body, moved ? order : undefined), factsOut);
    setBusy(false);
    if (r.ok) router.push('/review');
    else setError(r.error ?? w.failed);
  };

  const moved = !sameOrder(order, orderOf(board));
  const view = arranged(board, order);
  const heads = board.byKind ? runsOf(view.shots) : null;
  const canMove = movable(board) && held === 'mine' && !busy;
  const drag = useDragPhotos(
    canMove ? (photo, to) => setOrder(movePhoto(order, photo, to, lineMax(board))) : undefined,
  );
  /** Whether the photo being dragged would go where the pointer is. */
  const lands =
    drag.dragging !== null &&
    drag.over !== null &&
    movePhoto(order, drag.dragging, drag.over, lineMax(board)) !== order;
  /** The marks by where each photo stands now: they are kept by the number it came with. */
  const placed = new Map(
    view.shots.flatMap((s) => {
      const why = marks.get(s.was);
      return why ? [[s.n, why] as const] : [];
    }),
  );

  if (held === 'taken') {
    return (
      <div className="rounded-[10px] border border-line bg-surface p-4">
        <p className="m-0">
          {w.takenBy(board.heldBy ?? w.someoneElse, board.name)}{' '}
          <Link href="/review" className="text-green underline">
            {w.backToQueue}
          </Link>
        </p>
      </div>
    );
  }

  const facts = [
    board.place,
    w.shots(board.shots.length),
    board.kind === 'community' ? w.inCommunity(board.own) : w.linesN(board.groups.length),
    board.seconds ? w.aboutSeconds(board.seconds) : '',
    w.boardV(board.version),
  ].filter(Boolean);
  const k = marks.size;

  return (
    <div className="pb-24">
      <div className="mb-2.5 flex flex-wrap items-baseline gap-x-3.5 gap-y-1">
        <Link href="/review" onClick={() => releaseOnLeave(board.id)} className="text-ink2">
          {w.queueBack}
        </Link>
        <span className="font-semibold text-[17px]">
          {board.name}
          <span className="ml-1.5 rounded border border-line px-1 align-[2px] font-normal text-[11px] text-ink2">
            {w.levels[board.level].one}
          </span>
        </span>
        <span className="text-ink2">{facts.join(' · ')}</span>
        {fresh > 0 ? (
          <span className="text-ink2">
            <b className="text-red-700">{w.nNew(fresh)}</b> {w.sinceLastLook}
            {board.gone ? w.goneN(board.gone) : ''} ·{' '}
            <label>
              <input
                type="checkbox"
                checked={onlyNew}
                onChange={(e) => setOnlyNew(e.target.checked)}
              />{' '}
              {w.onlyNewOnes}
            </label>
          </span>
        ) : null}
      </div>
      {board.note ? (
        <div className="mb-3 rounded-[10px] border border-amber-300 bg-amber-50 px-3 py-2 text-amber-900 text-sm">
          {board.note}
        </div>
      ) : null}
      {board.stale ? (
        <div className="mb-3 rounded-[10px] border border-red-300 bg-red-50 px-3 py-2 text-red-800 text-sm">
          {w.staleBoard}
        </div>
      ) : null}
      <details className="mb-3 rounded-[10px] border border-line bg-surface p-3 text-[13px] md:hidden">
        <summary className="font-semibold">{w.markWhen}</summary>
        <div className="mt-1.5">
          <Checklist />
        </div>
      </details>
      <div className="grid items-start gap-4 md:grid-cols-[minmax(0,1fr)_250px]">
        <div ref={drag.box}>
          {moved ? (
            <OrderBar
              openingMoved={order[0]?.line !== 0}
              cardsLeft={view.left}
              busy={busy}
              tellable={board.kind === 'community'}
              canTellAgain={k === 0}
              onTellAgain={() => act({ action: 'retell' })}
              onUndo={() => setOrder(orderOf(board))}
            />
          ) : null}
          {view.groups.map((g) => {
            const shots = view.shots.slice(g.from - 1, g.to).filter((s) => !onlyNew || s.fresh);
            if (shots.length === 0) return null;
            const grid = (
              <div className="grid grid-cols-[repeat(auto-fill,minmax(110px,1fr))] gap-2.5 sm:grid-cols-[repeat(auto-fill,minmax(150px,1fr))]">
                {shots.map((s) => (
                  <Fragment key={s.photoId}>
                    {s.n === g.from ? null : <GroupHead of={heads?.get(s.n)} />}
                    <div
                      {...drag.photoProps(s.photoId)}
                      className={`relative ${drag.dragging === s.photoId ? 'opacity-30' : ''}`}
                    >
                      {lands && drag.over?.photo === s.photoId ? (
                        <DropBar side={drag.over.side} />
                      ) : null}
                      <Shot
                        shot={s}
                        mark={marks.get(s.was)}
                        picking={picking === s.was}
                        onTap={() => tap(s.was)}
                        onMark={(why) => mark(s.was, why)}
                        onFirst={
                          canMove && s.n > 1
                            ? () => setOrder(putFirst(order, s.photoId, lineMax(board)))
                            : undefined
                        }
                      />
                    </div>
                  </Fragment>
                ))}
              </div>
            );
            return (
              <Fragment key={g.from}>
                <div className="mb-1.5">
                  <GroupHead of={heads?.get(g.from)} />
                </div>
                <div className="mb-2.5 rounded-[10px] border border-line bg-surface p-2.5">
                  {g.say ? <p className="mt-0 mb-2 text-[14px]">{g.zh ?? g.say}</p> : null}
                  {g.zh ? <p className="-mt-1 mb-2 text-[12.5px] text-ink2">{g.say}</p> : null}
                  {grid}
                </div>
              </Fragment>
            );
          })}
          {board.kind === 'community' || board.facts ? (
            <div className="rounded-[10px] border border-line bg-surface px-2.5 pb-2.5">
              <BoardFactsList
                facts={board.facts}
                out={factsOut}
                onTap={(line) =>
                  setFactsOut((was) => {
                    const next = new Set(was);
                    if (!next.delete(line)) next.add(line);
                    return next;
                  })
                }
              />
            </div>
          ) : null}
          {drag.ghost(board.shots.find((s) => s.photoId === drag.dragging)?.tile)}
        </div>
        <aside className="sticky top-16 hidden rounded-[10px] border border-line bg-surface p-3 text-[13px] md:block">
          <div className="mb-1.5 font-semibold">{w.markWhen}</div>
          <Checklist />
        </aside>
      </div>
      <div className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-end gap-2.5 border-line border-t bg-surface px-4 py-2.5">
        <span className="mr-auto hidden text-ink2 sm:inline">
          {w.shots(board.shots.length)} ·{' '}
          {k ? <b className="text-red-700">{w.nMarked(k)}</b> : w.noneMarked}
          {factsOut.size ? ` · ${w.nFactsOut(factsOut.size)}` : ''} · {w.tapToMark}
          {error ? <span className="ml-2 text-red-700">{error}</span> : null}
        </span>
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            releaseOnLeave(board.id);
            router.push('/review');
          }}
          className="whitespace-nowrap rounded-lg border border-line bg-surface px-3 py-2 sm:px-4"
        >
          {w.leave}
        </button>
        {k ? (
          <button
            type="button"
            disabled={busy || board.stale}
            onClick={() => act({ action: 'send-back', marks: marksBody(placed) })}
            className="whitespace-nowrap rounded-lg bg-red-700 px-3 py-2 font-semibold text-white disabled:opacity-50 sm:px-4"
          >
            {w.sendBackShots(k)}
          </button>
        ) : (
          <>
            {board.kind === 'community' ? (
              <button
                type="button"
                disabled={busy || board.stale || held !== 'mine'}
                onClick={() => {
                  if (window.confirm(w.tooFewAsk)) act({ action: 'too-few' });
                }}
                className="whitespace-nowrap rounded-lg border border-line bg-surface px-3 py-2 disabled:opacity-50 sm:px-4"
              >
                {w.tooFew}
              </button>
            ) : null}
            <button
              type="button"
              disabled={busy || board.stale || held !== 'mine'}
              onClick={() => act({ action: 'pass' })}
              className="whitespace-nowrap rounded-lg bg-green px-3 py-2 font-semibold text-white disabled:opacity-50 sm:px-4"
            >
              {w.passRender}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
