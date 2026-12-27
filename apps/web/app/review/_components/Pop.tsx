'use client';

import { type ReactNode, useRef } from 'react';

/**
 * A name that opens what is behind it over the page (phase1349; owner
 * 2026-12-27, of the Versions table: 「具体的prompt可以做成一个点击才出现的悬浮框」).
 * A click outside it, or Esc, puts it away.
 */
export function Pop({
  label,
  title,
  close,
  children,
}: { label: ReactNode; title: ReactNode; close: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button
        type="button"
        onClick={() => ref.current?.showModal()}
        className="text-left font-semibold text-green underline decoration-dotted underline-offset-2"
      >
        {label}
      </button>
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: a dialog is put away by Esc by itself; the click is for its backdrop */}
      <dialog
        ref={ref}
        // The backdrop is the dialog itself: a click that lands on it is outside the box.
        onClick={(e) => {
          if (e.target === ref.current) ref.current?.close();
        }}
        className="w-[min(880px,94vw)] whitespace-normal rounded-[12px] border border-line bg-surface p-0 text-ink backdrop:bg-black/40"
      >
        <div className="flex items-center justify-between gap-3 border-line border-b px-4 py-2.5">
          <div className="font-semibold text-[14px]">{title}</div>
          <button
            type="button"
            onClick={() => ref.current?.close()}
            className="rounded-lg border border-line px-2.5 py-1 text-[12.5px]"
          >
            {close}
          </button>
        </div>
        <div className="max-h-[78vh] overflow-auto px-4 py-3 text-[13px]">{children}</div>
      </dialog>
    </>
  );
}
