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
 * Looking holds no board; the first mark on one does, so two reviewers cannot
 * both be marking it, and the server refuses a pass of one somebody else has.
 */
import type { BoardDetail, BoardShot } from '@/lib/review/boards';
import { type FactMarks, packFacts, tapFact, unpackFacts } from '@/lib/review/fact-marks';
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
import { ChevronDown, Maximize2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState, useTransition } from 'react';
import { BoardFactsList } from './BoardFactsList';
import { BoardHead, PLAIN_BUTTON } from './BoardHead';
import { ShotViewer } from './ShotViewer';
import { answerBoard, boardAction, releaseOnLeave } from './board-api';
import { useWords } from './lang';

const KEPT = 'percho-review-marks';
const KEPT_FACTS = 'percho-review-facts';
const NONE: Marks = new Map();
const NO_FACTS: ReadonlySet<string> = new Set();

/** What became of a board on this page. */
type Outcome = { ok: boolean; words: string };

export function PhotoReview({ boards, now }: { boards: BoardDetail[]; now: number }) {
  const router = useRouter();
  const w = useWords();
  const [marks, setMarks] = useState<ReadonlyMap<string, Marks>>(new Map());
  const [factsOut, setFactsOut] = useState<FactMarks>(new Map());
  const [read, setRead] = useState(false);
  const [outcomes, setOutcomes] = useState<ReadonlyMap<string, Outcome>>(new Map());
  const [busy, setBusy] = useState(false);
  const [loading, startLoading] = useTransition();

  useEffect(() => {
    try {
      setMarks(unpackMarks(localStorage.getItem(KEPT)));
      setFactsOut(unpackFacts(localStorage.getItem(KEPT_FACTS)));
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
    } catch {
      // As above.
    }
  }, [marks, factsOut, read]);

  const open = boards.filter((b) => !b.heldBy && !b.stale && !outcomes.get(b.id)?.ok);
  const setMark = (id: string, n: number, mark: Mark | null) =>
    setMarks((all) => markPhoto(all, open, { board: id, n }, mark));
  /** The facts marked on a board that it still shows: a page built since may have dropped one. */
  const outOf = (id: string): ReadonlySet<string> => {
    const f = boards.find((b) => b.id === id)?.facts;
    const shown = new Set([...(f?.good ?? []), ...(f?.watch ?? [])].map((x) => x.line));
    return new Set([...(factsOut.get(id) ?? NO_FACTS)].filter((line) => shown.has(line)));
  };
  const act = async (id: string, body: BoardActionBody, words: string) => {
    const r = await answerBoard(id, body, outOf(id));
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
  /** Its marked photos sent back, or the board passed where there are none. */
  const answer = (id: string) => {
    const mine = marks.get(id) ?? NONE;
    return mine.size > 0
      ? act(id, { action: 'send-back', marks: marksBody(mine) }, w.sentBackToReplace(mine.size))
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
  const submit = () => {
    const what = [
      count.clean ? w.confirmPass(count.clean) : '',
      open.some((b) => b.level === 'area') ? w.confirmArea : '',
      count.marked ? w.confirmSendBack(count.marked, count.bad + count.off) : '',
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
      </p>
      {boards.map((b) => (
        <Block
          key={b.id}
          board={b}
          now={now}
          marks={marks.get(b.id) ?? NONE}
          factsOut={outOf(b.id)}
          outcome={outcomes.get(b.id)}
          busy={busy}
          onMark={(n, mark) => setMark(b.id, n, mark)}
          onFact={(line) => setFactsOut((all) => tapFact(all, b.id, line))}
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
  outcome,
  busy,
  onMark,
  onFact,
  onAnswer,
  onTooFew,
}: {
  board: BoardDetail;
  now: number;
  marks: Marks;
  factsOut: ReadonlySet<string>;
  outcome: Outcome | undefined;
  busy: boolean;
  onMark: (n: number, mark: Mark | null) => void;
  onFact: (line: string) => void;
  onAnswer: () => void;
  onTooFew: () => void;
}) {
  const [at, setAt] = useState<number | null>(null);
  const [all, setAll] = useState(false);
  const close = useCallback(() => setAt(null), []);
  const mine = !board.heldBy && !board.stale && !outcome?.ok;

  const holding = (marks.size > 0 || factsOut.size > 0) && mine;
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
  const shown = all ? board.shots : board.shots.filter((s) => look.includes(s) || marks.has(s.n));
  const w = useWords();
  const line = (n: number) => board.groups.find((g) => n >= g.from && n <= g.to)?.say;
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
        <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-2.5 sm:grid-cols-[repeat(auto-fill,minmax(165px,1fr))]">
          {shown.map((s) => (
            <Photo
              key={s.n}
              shot={s}
              line={line(s.n)}
              mark={marks.get(s.n)}
              isNew={all && s.fresh}
              onTap={mine ? () => onMark(s.n, nextMark(marks.get(s.n))) : undefined}
              onReason={(reason) => onMark(s.n, { reason, note: marks.get(s.n)?.note ?? null })}
              onOpen={() => setAt(s.n)}
            />
          ))}
        </div>
        {board.kind === 'community' || board.facts ? (
          <BoardFactsList facts={board.facts} out={factsOut} onTap={mine ? onFact : undefined} />
        ) : null}
      </div>
      {at !== null ? (
        <ShotViewer
          shots={board.shots}
          groups={board.groups}
          n={at}
          mark={marks.get(at)}
          onMark={mine ? (mark) => onMark(at, mark) : undefined}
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
}: {
  shot: BoardShot;
  line: string | null | undefined;
  mark: Mark | undefined;
  isNew: boolean;
  /** Marks it; left out where the board is not this reviewer's to judge. */
  onTap: (() => void) | undefined;
  onReason: (reason: MarkReason) => void;
  onOpen: () => void;
}) {
  const w = useWords();
  const bad = mark ? isPhotoProblem(mark.reason) : false;
  const edge = mark ? (bad ? 'border-red-700' : 'border-amber-600') : 'border-transparent';
  return (
    <div className="relative">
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
              className={`block aspect-[4/3] w-full object-cover ${mark ? 'opacity-45' : ''}`}
            />
          ) : (
            <span className="block aspect-[4/3] w-full" />
          )}
          <span className="px-1.5 py-1.5 text-[12px] text-ink2 leading-[1.35]">
            <b className="font-semibold text-ink">{shot.label}</b> · {shot.n}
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
    </div>
  );
}
