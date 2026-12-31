/**
 * FmlsListingTag — what every FMLS listing carries wherever it is shown:
 * the FMLS logo (VOW rule 12.3(i)), the FMLS number (IDX 13.7.b) and the date
 * the listing was last updated from FMLS (VOW 12.3(h)) — and, ahead of them,
 * its status when it is under contract or pending. Renders nothing for a
 * listing with no FMLS number. No hooks, so it works in server and client trees.
 */

import { fmlsNumberLabel, fmlsStatusLabel, fmlsUpdatedLabel } from '@percho/shared/fmls';

/** The FMLS IDX logo as FMLS supplied it (2026-12-07 email), at `height` px. */
export function FmlsLogo({ height = 16, className = '' }: { height?: number; className?: string }) {
  return (
    <img
      src="/fmls-logo.png"
      alt="FMLS IDX"
      width={Math.round(height * (480 / 105))}
      height={height}
      className={`inline-block shrink-0 align-middle ${className}`}
    />
  );
}

export function FmlsListingTag({
  mlsNumber,
  updatedAt,
  status,
  className = '',
}: {
  mlsNumber: string | null | undefined;
  updatedAt: string | null | undefined;
  status?: string | null;
  className?: string;
}) {
  const number = fmlsNumberLabel(mlsNumber);
  if (!number) return null;
  const updated = fmlsUpdatedLabel(updatedAt);
  const mark = fmlsStatusLabel(status);
  // Two lines: a card is often too narrow for the number and the date on one.
  return (
    <span className={`flex min-w-0 flex-col ${className}`}>
      {mark && (
        // Solid, so it reads on a page and over a film alike.
        <span className="mb-1 self-start rounded bg-white px-1.5 py-0.5 font-semibold text-neutral-900 ring-1 ring-neutral-900/15">
          {mark}
        </span>
      )}
      {/* The number and the date are owed whole: each goes onto a second line before it is cut. */}
      <span className="flex min-w-0 flex-wrap items-center gap-x-1.5">
        <FmlsLogo />
        <span>{number}</span>
      </span>
      {updated && <span>{updated}</span>}
    </span>
  );
}
