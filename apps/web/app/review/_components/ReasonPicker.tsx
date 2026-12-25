'use client';

/**
 * Why a shot is sent back. Two kinds (owner 2026-12-19): the photo itself is
 * out of every film; a good photo in the wrong film is out of this one only.
 */
import { type MarkReason, PHOTO_REASONS, PLACE_REASONS, needsNote } from '@/lib/review/board-view';
import type { Mark } from '@/lib/review/photo-marks';

export function ReasonPicker({ onPick }: { onPick: (mark: Mark) => void }) {
  const pick = (reason: MarkReason) => {
    let note: string | null = null;
    if (needsNote(reason)) {
      note = (window.prompt('What is wrong with it?') ?? '').trim();
      if (!note) return;
    }
    onPick({ reason, note });
  };
  const pill = 'rounded-full border border-line bg-surface px-2 py-0.5 text-ink text-xs';
  return (
    <>
      <span className="mt-1.5 block text-[11px] text-ink2">
        The photo itself — out of every film
      </span>
      <span className="mt-0.5 flex flex-wrap gap-1">
        {PHOTO_REASONS.map((r) => (
          <button
            key={r}
            type="button"
            onClick={() => pick(r)}
            className={`${pill} hover:border-red-700 hover:text-red-700`}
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
            onClick={() => pick(r)}
            className={`${pill} hover:border-amber-700 hover:text-amber-700`}
          >
            {r}
          </button>
        ))}
      </span>
    </>
  );
}
