'use client';

/**
 * Why a shot is sent back, in the owner's two kinds (2026-12-19, and again
 * 2026-12-25: 「分成两类 照片不好 … 照片好但是和地方不符合」): a bad photo is out
 * of every film; a good one in the wrong film is out of this one only.
 *
 * A reason is one tap. The note is the reviewer's own words, kept with the
 * mark; only "Something else" asks for it. Where the shot is marked already,
 * its reason stands chosen and the note can still be written.
 */
import {
  type MarkReason,
  PHOTO_REASONS,
  PLACE_REASONS,
  REASON_HINTS,
  needsNote,
} from '@/lib/review/board-view';
import type { Mark } from '@/lib/review/photo-marks';
import { useRef, useState } from 'react';

const TONES = {
  red: {
    head: 'text-red-700',
    dot: 'border-red-700 bg-red-700',
    on: 'bg-red-50',
    hover: 'hover:bg-red-50/60',
  },
  amber: {
    head: 'text-amber-700',
    dot: 'border-amber-600 bg-amber-600',
    on: 'bg-amber-50',
    hover: 'hover:bg-amber-50/60',
  },
} as const;

export function ReasonPicker({
  mark,
  onPick,
  onClear,
  wide = false,
}: {
  mark?: Mark;
  onPick: (mark: Mark) => void;
  /** Takes the mark back; left out where a tap on the photo does it. */
  onClear?: () => void;
  /**
   * The large view: what each reason covers under it, and on a wide screen
   * the two kinds side by side, so all of it is seen without scrolling.
   */
  wide?: boolean;
}) {
  const [note, setNote] = useState(mark?.note ?? '');
  const [asking, setAsking] = useState<MarkReason | null>(null);
  const box = useRef<HTMLInputElement>(null);

  const pick = (reason: MarkReason) => {
    const said = note.trim() || null;
    if (needsNote(reason) && !said) {
      setAsking(reason);
      box.current?.focus();
      return;
    }
    setAsking(null);
    onPick({ reason, note: said });
  };
  const write = (text: string) => {
    setNote(text);
    const said = text.trim() || null;
    if (mark && !asking && (said || !needsNote(mark.reason))) {
      onPick({ reason: mark.reason, note: said });
    }
  };

  const chosen = asking ?? mark?.reason;
  return (
    <div className={`grid gap-3 ${wide ? 'lg:grid-cols-2 lg:items-start' : ''}`}>
      <Kind
        title="Bad photo"
        says="out of every film"
        tone="red"
        reasons={PHOTO_REASONS}
        chosen={chosen}
        hints={wide}
        onPick={pick}
      />
      <div className="grid gap-3">
        <Kind
          title="Good photo, not for this film"
          says="other films may use it"
          tone="amber"
          reasons={PLACE_REASONS}
          chosen={chosen}
          hints={wide}
          onPick={pick}
        />
        <label className="block">
          <span className={`mb-1 block text-[11px] ${asking ? 'text-red-700' : 'text-ink2'}`}>
            {asking ? 'Say what is wrong, then Enter' : 'Note, if you like — kept with the mark'}
          </span>
          <input
            ref={box}
            value={note}
            onChange={(e) => write(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && asking) pick(asking);
            }}
            placeholder={
              asking ? 'What is wrong with it?' : 'e.g. the pool is under its winter cover'
            }
            className="w-full rounded-md border border-line bg-surface px-2 py-1.5 text-[13px] text-ink placeholder:text-ink2/60 focus:border-green focus:outline-none"
          />
        </label>
        {mark && onClear ? (
          <button
            type="button"
            onClick={onClear}
            className="justify-self-start rounded-lg border border-line bg-surface px-3 py-1.5 hover:border-green"
          >
            Take the mark back
          </button>
        ) : null}
      </div>
    </div>
  );
}

function Kind({
  title,
  says,
  tone,
  reasons,
  chosen,
  hints,
  onPick,
}: {
  title: string;
  says: string;
  tone: keyof typeof TONES;
  reasons: readonly MarkReason[];
  chosen: MarkReason | undefined;
  hints: boolean;
  onPick: (reason: MarkReason) => void;
}) {
  const t = TONES[tone];
  return (
    <section>
      <div className="mb-1 flex flex-wrap items-baseline gap-x-2">
        <span className={`font-semibold text-[13px] ${t.head}`}>{title}</span>
        <span className="text-[11px] text-ink2">{says}</span>
      </div>
      <div className="overflow-hidden rounded-lg border border-line">
        {reasons.map((r) => {
          const on = r === chosen;
          const hint = REASON_HINTS[r];
          return (
            <button
              key={r}
              type="button"
              onClick={() => onPick(r)}
              aria-pressed={on}
              title={hint}
              className={`flex w-full items-start gap-2 border-line border-t px-2.5 py-1 text-left first:border-t-0 ${
                on ? t.on : t.hover
              }`}
            >
              <span
                className={`mt-[3px] h-3 w-3 shrink-0 rounded-full border-2 ${
                  on ? t.dot : 'border-line-strong'
                }`}
              />
              <span className="min-w-0">
                <span
                  className={`block text-[13px] leading-tight ${
                    on ? `font-semibold ${t.head}` : 'text-ink'
                  }`}
                >
                  {needsNote(r) ? 'Something else…' : r}
                </span>
                {hints && hint ? (
                  <span className="mt-0.5 block text-[11px] text-ink2 leading-tight">{hint}</span>
                ) : null}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
