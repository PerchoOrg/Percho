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

export function ShotViewer({
  shots,
  groups,
  n,
  mark,
  onMark,
  onGo,
  onClose,
}: {
  shots: readonly BoardShot[];
  groups: readonly BoardGroup[];
  n: number;
  mark?: Mark;
  /** Left out where a shot is only to be looked at. Null takes the mark back. */
  onMark?: (mark: Mark | null) => void;
  onGo: (n: number) => void;
  onClose: () => void;
}) {
  const last = shots.length;
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft' && n > 1) onGo(n - 1);
      if (e.key === 'ArrowRight' && n < last) onGo(n + 1);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [n, last, onGo, onClose]);

  const shot = shots[n - 1];
  if (!shot) return null;
  const say = groups.find((g) => n >= g.from && n <= g.to)?.say;
  const details = [
    shot.kind ? `${shot.kind}${shot.distance ? ` ${shot.distance}` : ''}` : '',
    shot.source,
    shot.paid ? 'AI motion' : '',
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
        aria-label={`Shot ${n}`}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-full w-full max-w-5xl flex-col overflow-y-auto rounded-xl bg-surface md:flex-row md:overflow-hidden"
      >
        <div className="flex min-h-[40vh] flex-1 items-center justify-center bg-black md:h-[82vh]">
          {shot.url ? (
            <img
              src={shot.url}
              alt={shot.label}
              className="max-h-[60vh] max-w-full object-contain md:max-h-[82vh]"
            />
          ) : null}
        </div>
        <div className="w-full shrink-0 p-4 text-sm md:w-[320px] md:overflow-y-auto">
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
            <span className="text-ink2">
              {n} of {last}
            </span>
            <button type="button" onClick={onClose} className={`ml-auto ${arrow}`}>
              Close
            </button>
          </div>
          <div className="font-semibold">{shot.label || 'No name'}</div>
          <div className="text-ink2 text-xs">{details.join(' · ')}</div>
          {shot.flag ? (
            <div className={`text-xs ${shot.flagBad ? 'text-red-700' : 'text-ink2'}`}>
              {shot.flag}
            </div>
          ) : null}
          {shot.card ? (
            <span className="mt-1 inline-block rounded bg-green/10 px-1 text-green text-xs">
              {shot.card}
            </span>
          ) : null}
          {say ? <p className="mt-3 mb-0 leading-snug">“{say}”</p> : null}
          {onMark ? (
            <div className="mt-4 border-line border-t pt-2">
              {mark ? (
                <>
                  <p className="m-0 text-red-700">
                    {mark.reason}
                    {mark.note ? `: ${mark.note}` : ''}
                  </p>
                  <button type="button" onClick={() => onMark(null)} className={`mt-2 ${arrow}`}>
                    Take the mark back
                  </button>
                </>
              ) : (
                <ReasonPicker onPick={onMark} />
              )}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
