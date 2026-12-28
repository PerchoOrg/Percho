'use client';

/**
 * To review, as a page of photos (phase1264) — the form of the owner's photo
 * pages, on /review with a button: 「想能快速审核 不用点进去就能看到所有照片 …
 * 能做到inline approval」, 「类似 photo-review-001 这种形式」. A block a
 * community, its photos in a grid with the line each plays under; tap the ones
 * that will not do; then one button answers for the page, or each block's own
 * for it alone.
 *
 * A board already looked at shows only what nobody has seen, as those pages
 * do; the rest is a tap away.
 *
 * A block judged keeps its place, greyed, until the next page is asked for:
 * if the page closed up, the next block's Pass would slide under the pointer.
 * For the same reason nothing here re-reads the queue by itself. Marks are
 * kept in the browser, so a reload loses none.
 *
 * Under a community's photos are its facts (phase1288): a tap leaves one out,
 * with whatever the board is answered. It sends nothing back by itself.
 *
 * A board's photos may be put in another order (phase1392, a city's and a metro
 * area's too since phase1410): dragged beside another, or made the first with
 * one tap. The line under each says which it is spoken over now. The order is
 * kept in the browser as marks are, and goes with the board's answer; new lines
 * for it may be asked for instead, of a community's film.
 *
 * Looking holds no board; the first mark on one does, so two reviewers cannot
 * both be marking it, and the server refuses a pass of one somebody else has.
 */
import type { BoardDetail } from '@/lib/review/boards';
import { type FactMarks, packFacts, tapFact, unpackFacts } from '@/lib/review/fact-marks';
import {
  type Order,
  isOrderOf,
  movable,
  orderKey,
  orderOf,
  packOrders,
  sameOrder,
  unpackOrders,
} from '@/lib/review/order';
import {
  type Mark,
  type Marks,
  markPhoto,
  marksBody,
  packMarks,
  placedMarks,
  tally,
  toLookAt,
  unpackMarks,
} from '@/lib/review/photo-marks';
import type { BoardActionBody } from '@/lib/zod/film-board';
import { useRouter } from 'next/navigation';
import { useEffect, useState, useTransition } from 'react';
import { BoardFactsList } from './BoardFactsList';
import { BoardHead, PLAIN_BUTTON } from './BoardHead';
import { MarkKeys, PhotoGrid } from './PhotoGrid';
import { answerBoard, boardAction, inOrder, releaseOnLeave } from './board-api';
import { useWords } from './lang';

const KEPT = 'percho-review-marks';
const KEPT_FACTS = 'percho-review-facts';
const KEPT_ORDER = 'percho-review-order';
const NONE: Marks = new Map();
const NO_FACTS: ReadonlySet<string> = new Set();

/** What became of a board on this page. */
type Outcome = { ok: boolean; words: string };

export function PhotoReview({ boards, now }: { boards: BoardDetail[]; now: number }) {
  const router = useRouter();
  const w = useWords();
  const [marks, setMarks] = useState<ReadonlyMap<string, Marks>>(new Map());
  const [factsOut, setFactsOut] = useState<FactMarks>(new Map());
  const [orders, setOrders] = useState<ReadonlyMap<string, Order>>(new Map());
  const [read, setRead] = useState(false);
  const [outcomes, setOutcomes] = useState<ReadonlyMap<string, Outcome>>(new Map());
  const [busy, setBusy] = useState(false);
  const [loading, startLoading] = useTransition();

  useEffect(() => {
    try {
      setMarks(unpackMarks(localStorage.getItem(KEPT)));
      setFactsOut(unpackFacts(localStorage.getItem(KEPT_FACTS)));
      setOrders(unpackOrders(localStorage.getItem(KEPT_ORDER)));
    } catch {
      // A browser that keeps nothing still marks.
    }
    setRead(true);
  }, []);
  useEffect(() => {
    if (!read) return;
    try {
      localStorage.setItem(KEPT, packMarks(marks));
      localStorage.setItem(KEPT_FACTS, packFacts(factsOut));
      const answered = [...outcomes].flatMap(([id, o]) => (o.ok ? [id] : []));
      localStorage.setItem(
        KEPT_ORDER,
        packOrders(
          new Map([...orders].filter(([key]) => !answered.some((id) => key.startsWith(id)))),
        ),
      );
    } catch {
      // As above.
    }
  }, [marks, factsOut, orders, outcomes, read]);

  const open = boards.filter((b) => !b.heldBy && !b.stale && !outcomes.get(b.id)?.ok);
  const setMark = (id: string, n: number, mark: Mark | null) =>
    setMarks((all) => markPhoto(all, open, { board: id, n }, mark));
  /** The facts marked on a board that it still shows: a page built since may have dropped one. */
  const outOf = (id: string): ReadonlySet<string> => {
    const f = boards.find((b) => b.id === id)?.facts;
    const shown = new Set([...(f?.good ?? []), ...(f?.watch ?? [])].map((x) => x.line));
    return new Set([...(factsOut.get(id) ?? NO_FACTS)].filter((line) => shown.has(line)));
  };
  /** The order its photos were put in, where they were moved and the board is still the one they were moved on. */
  const orderFor = (id: string): Order | undefined => {
    const b = boards.find((x) => x.id === id);
    const order = b && orders.get(orderKey(b));
    return order && movable(b) && isOrderOf(order, b) && !sameOrder(order, orderOf(b))
      ? order
      : undefined;
  };
  const act = async (id: string, body: BoardActionBody, words: string) => {
    const r = await answerBoard(id, inOrder(body, orderFor(id)), outOf(id));
    setOutcomes((all) =>
      new Map(all).set(
        id,
        r.ok
          ? { ok: true, words: r.swapping ? w.passedSwap(r.swapping) : words }
          : { ok: false, words: r.error ?? w.failed },
      ),
    );
    if (!r.ok) return;
    setMarks((all) => new Map([...all].filter(([other]) => other !== id)));
    setFactsOut((all) => new Map([...all].filter(([other]) => other !== id)));
  };
  const placed = (id: string, mine: Marks): Marks => {
    const b = boards.find((x) => x.id === id);
    return b ? placedMarks(b, orderFor(id), mine) : mine;
  };
  /** Its marked photos sent back, or the board passed where there are none. */
  const answer = (id: string) => {
    const mine = marks.get(id) ?? NONE;
    return mine.size > 0
      ? act(
          id,
          { action: 'send-back', marks: marksBody(placed(id, mine)) },
          w.sentBackToReplace(mine.size),
        )
      : act(
          id,
          { action: 'pass' },
          boards.find((b) => b.id === id)?.level === 'area' ? w.passedLook : w.passedShow,
        );
  };
  const alone = async (work: () => Promise<void>) => {
    setBusy(true);
    await work();
    setBusy(false);
  };

  const count = tally(open.map((b) => marks.get(b.id) ?? NONE));
  const facts = open.reduce((n, b) => n + outOf(b.id).size, 0);
  const photos = open.reduce((n, b) => n + toLookAt(b.shots).length, 0);
  const moved = open.filter((b) => orderFor(b.id)).length;
  const submit = () => {
    const what = [
      count.clean ? w.confirmPass(count.clean) : '',
      open.some((b) => b.level === 'area') ? w.confirmArea : '',
      count.marked ? w.confirmSendBack(count.marked, count.bad + count.off) : '',
      moved ? w.confirmMoved(moved) : '',
      facts ? w.confirmFacts(facts) : '',
    ].filter(Boolean);
    if (!window.confirm(what.join('\n'))) return;
    alone(async () => {
      for (const b of open) await answer(b.id);
    });
  };

  return (
    <div>
      <MarkKeys moving />
      {boards.map((b) => (
        <Block
          key={b.id}
          board={b}
          now={now}
          marks={marks.get(b.id) ?? NONE}
          factsOut={outOf(b.id)}
          order={orderFor(b.id)}
          outcome={outcomes.get(b.id)}
          busy={busy}
          onMark={(n, mark) => setMark(b.id, n, mark)}
          onFact={(line) => setFactsOut((all) => tapFact(all, b.id, line))}
          onOrder={(order) => setOrders((all) => new Map(all).set(orderKey(b), order))}
          onTellAgain={() => alone(() => act(b.id, { action: 'retell' }, w.tellingAgain))}
          onAnswer={() => alone(() => answer(b.id))}
          onTooFew={() => alone(() => act(b.id, { action: 'too-few' }, w.lookingForMore))}
        />
      ))}
      <div className="fixed inset-x-0 bottom-0 z-30 border-line border-t bg-surface px-4 pt-2.5 pb-[calc(10px+env(safe-area-inset-bottom))] shadow-[0_-4px_16px_rgba(0,0,0,.08)]">
        <div className="mx-auto flex max-w-screen-2xl flex-wrap items-center gap-x-4 gap-y-2 text-sm sm:px-2">
          <span className="mr-auto">
            {open.length > 0 ? (
              <>
                {w.photos(photos)} ·{' '}
                <span className={count.bad ? 'font-semibold text-red-700' : ''}>
                  {w.nBad(count.bad)}
                </span>{' '}
                ·{' '}
                <span className={count.off ? 'font-semibold text-amber-700' : ''}>
                  {w.nOff(count.off)}
                </span>
                {facts ? <> · {w.nFactsOut(facts)}</> : null}
                {moved ? <> · {w.nMoved(moved)}</> : null}
              </>
            ) : (
              w.pageDone
            )}
          </span>
          {open.length > 0 ? (
            <button
              type="button"
              disabled={busy}
              onClick={submit}
              className="rounded-[9px] bg-green px-4 py-2.5 font-semibold text-white disabled:opacity-60"
            >
              {busy
                ? w.sending
                : [
                    count.clean ? w.passN(count.clean) : '',
                    count.marked ? w.sendBackN(count.marked) : '',
                  ]
                    .filter(Boolean)
                    .join(' · ')}
            </button>
          ) : (
            <button
              type="button"
              disabled={loading}
              onClick={() =>
                startLoading(() => {
                  router.refresh();
                  window.scrollTo({ top: 0 });
                })
              }
              className="rounded-[9px] bg-green px-4 py-2.5 font-semibold text-white disabled:opacity-60"
            >
              {loading ? w.loading : w.nextPage}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function Block({
  board,
  now,
  marks,
  factsOut,
  order,
  outcome,
  busy,
  onMark,
  onFact,
  onOrder,
  onTellAgain,
  onAnswer,
  onTooFew,
}: {
  board: BoardDetail;
  now: number;
  marks: Marks;
  factsOut: ReadonlySet<string>;
  /** Its photos as they were put; left out where none was moved. */
  order: Order | undefined;
  outcome: Outcome | undefined;
  busy: boolean;
  onMark: (n: number, mark: Mark | null) => void;
  onFact: (line: string) => void;
  onOrder: (order: Order) => void;
  onTellAgain: () => void;
  onAnswer: () => void;
  onTooFew: () => void;
}) {
  const [all, setAll] = useState(false);
  const mine = !board.heldBy && !board.stale && !outcome?.ok;
  const dim = mine ? '' : 'opacity-45';

  const holding = (marks.size > 0 || factsOut.size > 0 || order !== undefined) && mine;
  useEffect(() => {
    if (!holding) return;
    boardAction(board.id, { action: 'hold' });
    const leave = () => releaseOnLeave(board.id);
    window.addEventListener('pagehide', leave);
    return () => {
      window.removeEventListener('pagehide', leave);
      leave();
    };
  }, [holding, board.id]);

  const look = toLookAt(board.shots);
  const part = look.length < board.shots.length;
  // A photo marked on another block is marked here too, one already seen as well.
  const wanted = new Set(
    board.shots.filter((s) => all || look.includes(s) || marks.has(s.n)).map((s) => s.n),
  );
  const w = useWords();
  const k = marks.size;
  return (
    <section className="mb-3.5 rounded-[12px] border border-line bg-surface">
      <BoardHead
        board={board}
        now={now}
        facts={[
          w.photos(board.shots.length),
          board.seconds ? w.aboutSeconds(board.seconds) : '',
          part ? w.nobodyLooked(look.length) : '',
        ]}
      >
        {outcome ? (
          <span className={`font-semibold text-sm ${outcome.ok ? 'text-green' : 'text-red-700'}`}>
            {outcome.words}
          </span>
        ) : null}
        {board.heldBy ? (
          <span className="text-amber-700 text-sm">{w.reviewing(board.heldBy)}</span>
        ) : null}
        {part ? (
          <button type="button" onClick={() => setAll(!all)} className={PLAIN_BUTTON}>
            {all ? w.onlyTheNew(look.length) : w.showAll(board.shots.length)}
          </button>
        ) : null}
        {mine && k === 0 && board.kind === 'community' ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              if (window.confirm(w.tooFewAsk)) onTooFew();
            }}
            className={PLAIN_BUTTON}
          >
            {w.tooFew}
          </button>
        ) : null}
        {mine ? (
          <button
            type="button"
            disabled={busy}
            onClick={onAnswer}
            className={`whitespace-nowrap rounded-lg border px-3 py-1.5 font-semibold text-sm disabled:opacity-50 ${
              k > 0
                ? 'border-red-700 text-red-700 hover:bg-red-700 hover:text-white'
                : 'border-green text-green hover:bg-green hover:text-white'
            }`}
          >
            {k > 0 ? w.sendBackN(k) : w.pass}
          </button>
        ) : null}
      </BoardHead>
      <div className="px-3 pb-3">
        <div className={dim}>
          {board.stale ? <p className="mt-0 mb-2 text-red-700 text-sm">{w.stale}</p> : null}
          {board.note ? <p className="mt-0 mb-2 text-[13px] text-amber-800">{board.note}</p> : null}
        </div>
        <PhotoGrid
          board={board}
          marks={marks}
          order={order}
          only={wanted}
          sayNew={all}
          mine={mine}
          busy={busy}
          onMark={onMark}
          onOrder={onOrder}
          onTellAgain={onTellAgain}
        />
        {board.kind === 'community' || board.facts ? (
          <div className={dim}>
            <BoardFactsList facts={board.facts} out={factsOut} onTap={mine ? onFact : undefined} />
          </div>
        ) : null}
      </div>
    </section>
  );
}
