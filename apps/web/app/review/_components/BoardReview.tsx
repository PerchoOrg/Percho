'use client';

/**
 * A storyboard under review (phase1032): every shot in film order with the
 * line spoken over it. Tap a photo to mark it, with one reason; then Pass
 * (rendered, off air) or Send back the marked shots (only they are replaced).
 *
 * The board is held while it is open — taken on arrival, kept every few
 * minutes, let go on leaving — so two reviewers never judge one film.
 */
import {
  type MarkReason,
  PHOTO_REASONS,
  PLACE_REASONS,
  REVIEW_CHECKLIST,
  needsNote,
} from '@/lib/review/board-view';
import type { BoardDetail, BoardShot } from '@/lib/review/boards';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { boardAction, releaseOnLeave } from './board-api';

const KEEP_HOLD_MS = 5 * 60_000;

type Mark = { reason: MarkReason; note: string | null };

function Checklist() {
  return (
    <>
      <ul className="m-0 list-disc pl-4">
        {REVIEW_CHECKLIST.map((c) => (
          <li key={c} className="mb-1">
            {c}
          </li>
        ))}
      </ul>
      <p className="mt-2 mb-0 text-ink2">
        Look at the photos and their order. The lines rarely need a second look.
      </p>
      <p className="mt-2 mb-0 text-ink2">
        Shots you do not mark stay exactly as they are. Only marked shots are replaced.
      </p>
    </>
  );
}

function Shot({
  shot,
  mark,
  picking,
  onTap,
  onMark,
}: {
  shot: BoardShot;
  mark: Mark | undefined;
  picking: boolean;
  onTap: () => void;
  onMark: (reason: MarkReason) => void;
}) {
  const details = [
    shot.kind ? `${shot.kind}${shot.distance ? ` ${shot.distance}` : ''}` : '',
    shot.source,
    shot.paid ? 'AI motion' : '',
    shot.photoId.slice(0, 8),
  ].filter(Boolean);
  return (
    <figure className="m-0">
      <button
        type="button"
        onClick={onTap}
        aria-label={`Shot ${shot.n}`}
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
            className={`h-full w-full object-cover ${mark ? 'brightness-[.55] grayscale' : ''}`}
          />
        ) : null}
        <span className="absolute top-1.5 left-1.5 rounded bg-black/60 px-1.5 font-semibold text-white text-xs">
          {shot.n}
        </span>
        {shot.fresh ? (
          <span className="absolute top-1.5 right-1.5 rounded bg-red-700 px-1.5 font-semibold text-[11px] text-white">
            New
          </span>
        ) : null}
        {mark ? (
          <span className="absolute inset-x-0 bottom-0 bg-red-700 px-2 py-1 text-left text-white text-xs">
            {mark.reason}
            {mark.note ? `: ${mark.note}` : ''} · tap to undo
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
            <span className={shot.flagBad ? 'text-red-700' : ''}>{shot.flag}</span>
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
        {/* Two kinds (owner 2026-12-19): the photo itself is out of every film;
            a good photo in the wrong film is out of this one only. */}
        {picking && !mark ? (
          <>
            <span className="mt-1.5 block text-[11px] text-ink2">
              The photo itself — out of every film
            </span>
            <span className="mt-0.5 flex flex-wrap gap-1">
              {PHOTO_REASONS.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => onMark(r)}
                  className="rounded-full border border-line bg-surface px-2 py-0.5 text-ink text-xs hover:border-red-700 hover:text-red-700"
                >
                  {r}
                </button>
              ))}
            </span>
            <span className="mt-1.5 block text-[11px] text-ink2">
              A good photo, not right here — out of this film only
            </span>
            <span className="mt-0.5 flex flex-wrap gap-1">
              {PLACE_REASONS.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => onMark(r)}
                  className="rounded-full border border-line bg-surface px-2 py-0.5 text-ink text-xs hover:border-amber-700 hover:text-amber-700"
                >
                  {r}
                </button>
              ))}
            </span>
          </>
        ) : null}
      </figcaption>
    </figure>
  );
}

export function BoardReview({ board }: { board: BoardDetail }) {
  const router = useRouter();
  const [held, setHeld] = useState<'asking' | 'mine' | 'taken'>(board.heldBy ? 'taken' : 'asking');
  const [marks, setMarks] = useState<Map<number, Mark>>(new Map());
  const [picking, setPicking] = useState<number | null>(null);
  const [onlyNew, setOnlyNew] = useState(false);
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
  const mark = (n: number, reason: MarkReason) => {
    let note: string | null = null;
    if (needsNote(reason)) {
      note = (window.prompt('What is wrong with it?') ?? '').trim();
      if (!note) return;
    }
    setMarks(new Map(marks).set(n, { reason, note }));
    setPicking(null);
  };
  const act = async (body: Parameters<typeof boardAction>[1]) => {
    setBusy(true);
    setError(null);
    const r = await boardAction(board.id, body);
    setBusy(false);
    if (r.ok) router.push('/review');
    else setError(r.error ?? 'failed');
  };

  if (held === 'taken') {
    return (
      <div className="rounded-[10px] border border-line bg-surface p-4">
        <p className="m-0">
          {board.heldBy ?? 'Someone else'} is reviewing {board.name}.{' '}
          <Link href="/review" className="text-green underline">
            Back to the queue
          </Link>
        </p>
      </div>
    );
  }

  const facts = [
    board.place,
    `${board.shots.length} shots`,
    board.kind === 'community' ? `${board.own} in the community` : `${board.groups.length} lines`,
    board.seconds ? `about ${board.seconds} s` : '',
    `board v${board.version}`,
  ].filter(Boolean);
  const k = marks.size;

  return (
    <div className="pb-24">
      <div className="mb-2.5 flex flex-wrap items-baseline gap-x-3.5 gap-y-1">
        <Link href="/review" onClick={() => releaseOnLeave(board.id)} className="text-ink2">
          ← Queue
        </Link>
        <span className="font-semibold text-[17px]">
          {board.name}
          <span className="ml-1.5 rounded border border-line px-1 align-[2px] font-normal text-[11px] text-ink2 capitalize">
            {board.kind}
          </span>
        </span>
        <span className="text-ink2">{facts.join(' · ')}</span>
        {fresh > 0 ? (
          <span className="text-ink2">
            <b className="text-red-700">{fresh} new</b> since the last look
            {board.gone ? `, ${board.gone} gone` : ''} ·{' '}
            <label>
              <input
                type="checkbox"
                checked={onlyNew}
                onChange={(e) => setOnlyNew(e.target.checked)}
              />{' '}
              only the new ones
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
          The film was planned again since this board was opened, so it no longer shows the film.
          Leave it; a new board comes with the new plan.
        </div>
      ) : null}
      <details className="mb-3 rounded-[10px] border border-line bg-surface p-3 text-[13px] md:hidden">
        <summary className="font-semibold">Mark a photo when it is</summary>
        <div className="mt-1.5">
          <Checklist />
        </div>
      </details>
      <div className="grid items-start gap-4 md:grid-cols-[minmax(0,1fr)_250px]">
        <div>
          {board.groups.map((g) => {
            const shots = board.shots.slice(g.from - 1, g.to).filter((s) => !onlyNew || s.fresh);
            if (shots.length === 0) return null;
            const grid = (
              <div className="grid grid-cols-[repeat(auto-fill,minmax(110px,1fr))] gap-2.5 sm:grid-cols-[repeat(auto-fill,minmax(150px,1fr))]">
                {shots.map((s) => (
                  <Shot
                    key={s.n}
                    shot={s}
                    mark={marks.get(s.n)}
                    picking={picking === s.n}
                    onTap={() => tap(s.n)}
                    onMark={(r) => mark(s.n, r)}
                  />
                ))}
              </div>
            );
            return (
              <div
                key={g.from}
                className="mb-2.5 rounded-[10px] border border-line bg-surface p-2.5"
              >
                {g.say ? <p className="mt-0 mb-2 text-[14px]">{g.say}</p> : null}
                {grid}
              </div>
            );
          })}
        </div>
        <aside className="sticky top-16 hidden rounded-[10px] border border-line bg-surface p-3 text-[13px] md:block">
          <div className="mb-1.5 font-semibold">Mark a photo when it is</div>
          <Checklist />
        </aside>
      </div>
      <div className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-end gap-2.5 border-line border-t bg-surface px-4 py-2.5">
        <span className="mr-auto hidden text-ink2 sm:inline">
          {board.shots.length} shots ·{' '}
          {k ? <b className="text-red-700">{k} marked</b> : 'none marked'} · tap a photo to mark it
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
          Leave for someone else
        </button>
        {k ? (
          <button
            type="button"
            disabled={busy || board.stale}
            onClick={() =>
              act({
                action: 'send-back',
                marks: [...marks].map(([position, m]) => ({
                  position,
                  reason: m.reason,
                  note: m.note,
                })),
              })
            }
            className="whitespace-nowrap rounded-lg bg-red-700 px-3 py-2 font-semibold text-white disabled:opacity-50 sm:px-4"
          >
            Send back {k} shot{k > 1 ? 's' : ''}
          </button>
        ) : (
          <>
            {board.kind === 'community' ? (
              <button
                type="button"
                disabled={busy || board.stale || held !== 'mine'}
                onClick={() => {
                  if (
                    window.confirm(
                      'Too few photos inside the community? Percho looks for more once; if it finds none, the film waits for someone to add photos.',
                    )
                  )
                    act({ action: 'too-few' });
                }}
                className="whitespace-nowrap rounded-lg border border-line bg-surface px-3 py-2 disabled:opacity-50 sm:px-4"
              >
                Too few photos
              </button>
            ) : null}
            <button
              type="button"
              disabled={busy || board.stale || held !== 'mine'}
              onClick={() => act({ action: 'pass' })}
              className="whitespace-nowrap rounded-lg bg-green px-3 py-2 font-semibold text-white disabled:opacity-50 sm:px-4"
            >
              Pass — render
            </button>
          </>
        )}
      </div>
    </div>
  );
}
