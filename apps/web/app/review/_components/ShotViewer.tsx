'use client';

/**
 * One shot, large and whole — the film shows the middle 9:16 of it — with
 * the line over it, and the reasons to send it back where it may be marked
 * (phase1264). ← and → go through the film; Esc closes.
 */
import type { BoardGroup } from '@/lib/review/board-view';
import type { BoardShot } from '@/lib/review/boards';
import type { Mark } from '@/lib/review/photo-marks';
import { useEffect } from 'react';
import { ReasonPicker } from './ReasonPicker';
import { useWords } from './lang';

export function ShotViewer({
  shots,
  groups,
  n,
  mark,
  onMark,
  onFirst,
  onGo,
  onClose,
}: {
  shots: readonly BoardShot[];
  groups: readonly BoardGroup[];
  n: number;
  mark?: Mark;
  /** Left out where a shot is only to be looked at. Null takes the mark back. */
  onMark?: (mark: Mark | null) => void;
  /** Makes this photo the film's first; left out where photos do not move. */
  onFirst?: (photo: string) => void;
  onGo: (n: number) => void;
  onClose: () => void;
}) {
  const last = shots.length;
  const w = useWords();
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      // The arrows move the caret while a note is being written.
      if (e.target instanceof HTMLInputElement) return;
      if (e.key === 'ArrowLeft' && n > 1) onGo(n - 1);
      if (e.key === 'ArrowRight' && n < last) onGo(n + 1);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [n, last, onGo, onClose]);

  const shot = shots[n - 1];
  if (!shot) return null;
  const line = groups.find((g) => n >= g.from && n <= g.to);
  const say = line?.say;
  const details = [
    shot.kind ? `${w.term(shot.kind)}${shot.distance ? ` ${shot.distance}` : ''}` : '',
    w.term(shot.source),
    shot.paid ? w.aiMotion : '',
    shot.photoId.slice(0, 8),
  ].filter(Boolean);
  const arrow =
    'rounded-lg border border-line bg-surface px-3 py-1.5 hover:border-green disabled:opacity-40';
  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: Esc closes it too, heard on the window
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-3"
      onClick={onClose}
    >
      {/* biome-ignore lint/a11y/useSemanticElements lint/a11y/useKeyWithClickEvents: a <dialog> would need opening by hand, and the click only stays inside the panel */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label={w.shotAria(n)}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-full w-full max-w-5xl flex-col overflow-y-auto rounded-xl bg-surface md:flex-row md:overflow-hidden lg:max-w-7xl"
      >
        <div className="flex min-h-[40vh] flex-none items-center justify-center bg-black md:h-[90vh] md:flex-1">
          {shot.url ? (
            <img
              src={shot.url}
              alt={shot.label}
              className="max-h-[60vh] max-w-full object-contain md:max-h-[90vh]"
            />
          ) : null}
        </div>
        <div className="w-full shrink-0 p-4 text-sm md:w-[340px] md:overflow-y-auto lg:w-[580px]">
          <div className="mb-3 flex items-center gap-2">
            <button type="button" disabled={n <= 1} onClick={() => onGo(n - 1)} className={arrow}>
              ←
            </button>
            <button
              type="button"
              disabled={n >= last}
              onClick={() => onGo(n + 1)}
              className={arrow}
            >
              →
            </button>
            <span className="text-ink2">{w.nOf(n, last)}</span>
            <button type="button" onClick={onClose} className={`ml-auto ${arrow}`}>
              {w.close}
            </button>
          </div>
          <div className="font-semibold">{shot.label || w.noName}</div>
          <div className="text-ink2 text-xs">{details.join(' · ')}</div>
          {shot.flag ? (
            <div className={`text-xs ${shot.flagBad ? 'text-red-700' : 'text-ink2'}`}>
              {w.term(shot.flag)}
            </div>
          ) : null}
          {shot.card ? (
            <span className="mt-1 inline-block rounded bg-green/10 px-1 text-green text-xs">
              {shot.card}
            </span>
          ) : null}
          {line?.zh ? <p className="mt-3 mb-0 leading-snug">{line.zh}</p> : null}
          {say ? (
            <p className={`mb-0 leading-snug ${line?.zh ? 'mt-1.5 text-ink2 text-xs' : 'mt-3'}`}>
              “{say}”
            </p>
          ) : null}
          {onFirst && n > 1 ? (
            <button type="button" onClick={() => onFirst(shot.photoId)} className={`mt-3 ${arrow}`}>
              {w.putFirst}
            </button>
          ) : null}
          {onMark ? (
            <div className="mt-4 border-line border-t pt-3">
              <ReasonPicker key={n} mark={mark} onPick={onMark} onClear={() => onMark(null)} wide />
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
