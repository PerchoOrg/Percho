'use client';

import {
  MARK_REASONS,
  type MarkReason,
  PHOTO_REASONS,
  PLACE_REASONS,
  isPhotoProblem,
} from '@/lib/review/board-view';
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
 * A community's photos may be put in another order (phase1392): dragged beside
 * another, or made the first with one tap. The line under each says which it is
 * spoken over now. The order is kept in the browser as marks are, and goes with
 * the board's answer; new lines for it may be asked for instead.
 *
 * Looking holds no board; the first mark on one does, so two reviewers cannot
 * both be marking it, and the server refuses a pass of one somebody else has.
 */
import type { BoardDetail, BoardShot } from '@/lib/review/boards';
import { type FactMarks, packFacts, tapFact, unpackFacts } from '@/lib/review/fact-marks';
import {
  type DropAt,
  type Order,
  arranged,
  isOrderOf,
  movable,
  movePhoto,
  orderKey,
  orderOf,
  packOrders,
  putFirst,
  runsOf,
  sameOrder,
  unpackOrders,
} from '@/lib/review/order';
import {
  type Mark,
  type Marks,
  markPhoto,
  marksBody,
  nextMark,
  packMarks,
  tally,
  toLookAt,
  unpackMarks,
} from '@/lib/review/photo-marks';
import type { BoardActionBody } from '@/lib/zod/film-board';
import { ArrowUpToLine, ChevronDown, Maximize2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { Fragment, useCallback, useEffect, useState, useTransition } from 'react';
import { BoardFactsList } from './BoardFactsList';
import { BoardHead, PLAIN_BUTTON } from './BoardHead';
import { GroupHead } from './GroupHead';
import { OrderBar } from './OrderBar';
import { ShotViewer } from './ShotViewer';
import { answerBoard, boardAction, inOrder, releaseOnLeave } from './board-api';
import { DropBar, useDragPhotos } from './drag-photos';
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
  /** Its marks by where each photo stands now: they are kept by the number it came with. */
  const placed = (id: string, mine: Marks): Marks => {
    const order = orderFor(id);
    const b = boards.find((x) => x.id === id);
    if (!order || !b) return mine;
    return new Map(
      arranged(b, order).shots.flatMap((s) => {
        const mark = mine.get(s.was);
        return mark ? [[s.n, mark] as const] : [];
      }),
    );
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
      <p className="mt-0 mb-3 flex flex-wrap gap-x-4 gap-y-1 text-[13px]">
        <Key tone="bg-red-700">{w.keyBad}</Key>
        <Key tone="bg-amber-600">{w.keyOff}</Key>
        <Key tone="bg-line-strong">{w.keyClear}</Key>
        <span className="text-ink2">{w.keyWhy}</span>
        <span className="text-ink2">{w.keyMove}</span>
      </p>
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

function Key({ tone, children }: { tone: string; children: React.ReactNode }) {
  return (
    <span className="flex items-center gap-1.5">
      <i className={`block h-3 w-3 rounded-[3px] ${tone}`} />
      {children}
    </span>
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
  const [at, setAt] = useState<number | null>(null);
  const [all, setAll] = useState(false);
  const close = useCallback(() => setAt(null), []);
  const mine = !board.heldBy && !board.stale && !outcome?.ok;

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
  const came = orderOf(board);
  const placedNow = order ?? came;
  const view = arranged(board, placedNow);
  const shown = view.shots.filter((s) => wanted.has(s.was));
  const canMove = mine && !busy && movable(board);
  const drag = useDragPhotos(
    canMove ? (photo: string, to: DropAt) => onOrder(movePhoto(placedNow, photo, to)) : undefined,
  );
  const w = useWords();
  const line = (n: number) => {
    const g = view.groups.find((g) => n >= g.from && n <= g.to);
    return g?.zh ?? g?.say;
  };
  // Of what is shown: with some of its photos out of sight a kind is as many as can be seen.
  const heads = board.byKind ? runsOf(shown) : null;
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
      <div className={`px-3 pb-3 ${mine ? '' : 'opacity-45'}`}>
        {board.stale ? <p className="mt-0 mb-2 text-red-700 text-sm">{w.stale}</p> : null}
        {board.note ? <p className="mt-0 mb-2 text-[13px] text-amber-800">{board.note}</p> : null}
        {order && mine ? (
          <OrderBar
            openingMoved={order[0]?.line !== 0}
            busy={busy}
            canTellAgain={k === 0}
            onTellAgain={onTellAgain}
            onUndo={() => onOrder(came)}
          />
        ) : null}
        <div
          ref={drag.box}
          className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-2.5 sm:grid-cols-[repeat(auto-fill,minmax(165px,1fr))]"
        >
          {shown.map((s) => (
            <Fragment key={s.photoId}>
              <GroupHead of={heads?.get(s.n)} />
              <div
                {...drag.photoProps(s.photoId)}
                className={`group relative ${drag.dragging === s.photoId ? 'opacity-30' : ''}`}
              >
                {drag.over?.photo === s.photoId ? <DropBar side={drag.over.side} /> : null}
                <Photo
                  shot={s}
                  line={line(s.n)}
                  mark={marks.get(s.was)}
                  isNew={all && s.fresh}
                  onTap={mine ? () => onMark(s.was, nextMark(marks.get(s.was))) : undefined}
                  onReason={(reason) =>
                    onMark(s.was, { reason, note: marks.get(s.was)?.note ?? null })
                  }
                  onOpen={() => setAt(s.n)}
                  onFirst={
                    canMove && s.n > 1 ? () => onOrder(putFirst(placedNow, s.photoId)) : undefined
                  }
                  group={heads ? null : s.group}
                />
              </div>
            </Fragment>
          ))}
        </div>
        {drag.ghost(board.shots.find((s) => s.photoId === drag.dragging)?.tile)}
        {board.kind === 'community' || board.facts ? (
          <BoardFactsList facts={board.facts} out={factsOut} onTap={mine ? onFact : undefined} />
        ) : null}
      </div>
      {at !== null ? (
        <ShotViewer
          shots={view.shots}
          groups={view.groups}
          n={at}
          mark={marks.get(view.shots[at - 1]?.was ?? at)}
          onMark={mine ? (mark) => onMark(view.shots[at - 1]?.was ?? at, mark) : undefined}
          onFirst={
            canMove
              ? (photo) => {
                  onOrder(putFirst(placedNow, photo));
                  setAt(null);
                }
              : undefined
          }
          onGo={setAt}
          onClose={close}
        />
      ) : null}
    </section>
  );
}

function Photo({
  shot,
  line,
  mark,
  isNew,
  onTap,
  onReason,
  onOpen,
  onFirst,
  group,
}: {
  shot: BoardShot;
  line: string | null | undefined;
  mark: Mark | undefined;
  isNew: boolean;
  /** Marks it; left out where the board is not this reviewer's to judge. */
  onTap: (() => void) | undefined;
  onReason: (reason: MarkReason) => void;
  onOpen: () => void;
  /** Makes it the film's first; left out for the one that is, and where photos do not move. */
  onFirst: (() => void) | undefined;
  /** Its kind, said on the photo where the photos are not headed by kind. */
  group: BoardShot['group'];
}) {
  const w = useWords();
  const bad = mark ? isPhotoProblem(mark.reason) : false;
  const edge = mark ? (bad ? 'border-red-700' : 'border-amber-600') : 'border-transparent';
  return (
    <div className="relative h-full">
      <button
        type="button"
        onClick={onTap ?? onOpen}
        aria-label={w.photoAria(shot.n, shot.label)}
        aria-pressed={onTap ? Boolean(mark) : undefined}
        className={`block h-full w-full select-none overflow-hidden rounded-[9px] border-[3px] bg-[#eef1ee] p-0 text-left align-top ${edge}`}
      >
        <span className="flex h-full flex-col">
          {shot.tile ? (
            <img
              src={shot.tile}
              alt=""
              loading="lazy"
              draggable={false}
              className={`block aspect-[4/3] w-full object-cover ${mark ? 'opacity-45' : ''}`}
            />
          ) : (
            <span className="block aspect-[4/3] w-full" />
          )}
          <span className="px-1.5 py-1.5 text-[12px] text-ink2 leading-[1.35]">
            <b className="font-semibold text-ink">{shot.label}</b> · {shot.n}
            {shot.n === 1 ? <b className="font-semibold text-green"> · {w.opener}</b> : null}
            {group ? <span className="text-green"> · {w.groups[group]}</span> : null}
            {isNew ? <b className="font-semibold text-red-700"> · {w.isNew}</b> : null}
            {shot.flagBad && shot.flag ? (
              <span className="block text-red-700">{w.term(shot.flag)}</span>
            ) : null}
            {line ? <span className="line-clamp-4 font-serif">{line}</span> : null}
          </span>
        </span>
      </button>
      {mark && onTap ? (
        // A tap marks the kind; the label says why, so the reason is kept too.
        // The menu lies over the words, unseen, so a long reason can wrap.
        <span
          className={`absolute top-2 left-2 flex max-w-[calc(100%-3.25rem)] items-start gap-1 rounded-[10px] px-2.5 py-0.5 font-bold text-[13px] text-white leading-snug ${
            bad ? 'bg-red-700' : 'bg-amber-600'
          }`}
        >
          {w.markLabel(mark)}
          <ChevronDown size={14} className="mt-[3px] shrink-0" aria-hidden />
          <select
            value={mark.reason}
            onChange={(e) => {
              const reason = MARK_REASONS.find((r) => r === e.target.value);
              if (reason) onReason(reason);
            }}
            aria-label={w.whyAria(shot.n)}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          >
            {(bad ? PHOTO_REASONS : PLACE_REASONS).map((r) => (
              <option key={r} value={r}>
                {w.markLabel({ reason: r, note: r === mark.reason ? mark.note : null })}
              </option>
            ))}
          </select>
        </span>
      ) : mark ? (
        <span
          className={`pointer-events-none absolute top-2 left-2 rounded-full px-2.5 py-0.5 font-bold text-[13px] text-white ${
            bad ? 'bg-red-700' : 'bg-amber-600'
          }`}
        >
          {w.markLabel(mark)}
        </span>
      ) : null}
      {onTap ? (
        <button
          type="button"
          onClick={onOpen}
          aria-label={w.largeAria(shot.n)}
          title={w.largeTitle}
          className="absolute top-2 right-2 rounded bg-black/50 p-1.5 text-white hover:bg-black"
        >
          <Maximize2 size={13} />
        </button>
      ) : null}
      {onFirst ? (
        <button
          type="button"
          onClick={onFirst}
          title={w.putFirst}
          aria-label={w.putFirst}
          className="absolute top-10 right-2 rounded bg-black/50 p-1.5 text-white hover:bg-black"
        >
          <ArrowUpToLine size={13} />
        </button>
      ) : null}
    </div>
  );
}
