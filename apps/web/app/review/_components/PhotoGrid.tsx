'use client';

/**
 * A board's photos to judge and to put in order (phase1264, phase1392): a tap
 * marks one, a drag moves it, the arrow on it makes it the first, and it opens
 * large. On To review's list a block a board; on a film on show, once its
 * reviewer asks to change it (phase1404).
 */
import {
  MARK_REASONS,
  type MarkReason,
  PHOTO_REASONS,
  PLACE_REASONS,
  isPhotoProblem,
} from '@/lib/review/board-view';
import type { BoardDetail, BoardShot } from '@/lib/review/boards';
import {
  type DropAt,
  type Order,
  arranged,
  lineMax,
  movable,
  movePhoto,
  orderOf,
  putFirst,
  runsOf,
} from '@/lib/review/order';
import { type Mark, type Marks, nextMark } from '@/lib/review/photo-marks';
import { ArrowUpToLine, ChevronDown, Maximize2 } from 'lucide-react';
import { Fragment, useCallback, useState } from 'react';
import { GroupHead } from './GroupHead';
import { OrderBar } from './OrderBar';
import { ShotViewer } from './ShotViewer';
import { DropBar, useDragPhotos } from './drag-photos';
import { useWords } from './lang';

/** What a tap makes of a photo, and how one is moved. */
export function MarkKeys({ moving }: { moving: boolean }) {
  const w = useWords();
  return (
    <p className="mt-0 mb-3 flex flex-wrap gap-x-4 gap-y-1 text-[13px]">
      <Key tone="bg-red-700">{w.keyBad}</Key>
      <Key tone="bg-amber-600">{w.keyOff}</Key>
      <Key tone="bg-line-strong">{w.keyClear}</Key>
      <span className="text-ink2">{w.keyWhy}</span>
      {moving ? <span className="text-ink2">{w.keyMove}</span> : null}
    </p>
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

export function PhotoGrid({
  board,
  marks,
  order,
  only,
  sayNew = false,
  mine,
  busy,
  onMark,
  onOrder,
  onTellAgain,
}: {
  board: BoardDetail;
  /** By the number each photo came with. */
  marks: Marks;
  /** Its photos as they were put; left out where none was moved. */
  order: Order | undefined;
  /** The photos to show, by the number each came with; every one where it is left out. */
  only?: ReadonlySet<number>;
  /** Whether a photo nobody has looked at says so. */
  sayNew?: boolean;
  /** Whether it is this reviewer's to judge now. */
  mine: boolean;
  busy: boolean;
  onMark: (n: number, mark: Mark | null) => void;
  onOrder: (order: Order) => void;
  onTellAgain: () => void;
}) {
  const [at, setAt] = useState<number | null>(null);
  const close = useCallback(() => setAt(null), []);
  const came = orderOf(board);
  const placedNow = order ?? came;
  const view = arranged(board, placedNow);
  const shown = view.shots.filter((s) => !only || only.has(s.was));
  const canMove = mine && !busy && movable(board);
  const most = lineMax(board);
  const drag = useDragPhotos(
    canMove
      ? (photo: string, to: DropAt) => onOrder(movePhoto(placedNow, photo, to, most))
      : undefined,
  );
  /** Whether the photo being dragged would go where the pointer is: not under a line that has all it may hold. */
  const lands =
    drag.dragging !== null &&
    drag.over !== null &&
    movePhoto(placedNow, drag.dragging, drag.over, most) !== placedNow;
  const line = (n: number) => {
    const g = view.groups.find((g) => n >= g.from && n <= g.to);
    return g?.zh ?? g?.say;
  };
  // Of what is shown: with some of its photos out of sight a group is as many as can be seen.
  const heads = board.byKind ? runsOf(shown) : null;
  return (
    <>
      <div className={mine ? '' : 'opacity-45'}>
        {order && mine ? (
          <OrderBar
            openingMoved={order[0]?.line !== 0}
            cardsLeft={view.left}
            busy={busy}
            tellable={board.kind === 'community'}
            canTellAgain={marks.size === 0}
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
                {lands && drag.over?.photo === s.photoId ? <DropBar side={drag.over.side} /> : null}
                <Photo
                  shot={s}
                  line={line(s.n)}
                  mark={marks.get(s.was)}
                  isNew={sayNew && s.fresh}
                  onTap={mine ? () => onMark(s.was, nextMark(marks.get(s.was))) : undefined}
                  onReason={(reason) =>
                    onMark(s.was, { reason, note: marks.get(s.was)?.note ?? null })
                  }
                  onOpen={() => setAt(s.n)}
                  onFirst={
                    canMove && s.n > 1
                      ? () => onOrder(putFirst(placedNow, s.photoId, most))
                      : undefined
                  }
                  group={heads ? null : s.group}
                />
              </div>
            </Fragment>
          ))}
        </div>
        {drag.ghost(board.shots.find((s) => s.photoId === drag.dragging)?.tile)}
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
                  onOrder(putFirst(placedNow, photo, most));
                  setAt(null);
                }
              : undefined
          }
          onGo={setAt}
          onClose={close}
        />
      ) : null}
    </>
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
  /** Its group, said on the photo where the photos are not headed by group. */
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
            {shot.card ? (
              <span className="my-0.5 block w-fit rounded bg-green/10 px-1 text-green">
                {shot.card}
              </span>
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
