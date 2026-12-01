/**
 * FmlsListingTag — what every FMLS listing carries wherever it is shown:
 * the FMLS logo (VOW rule 12.3(i)), the FMLS number (IDX 13.7.b) and the date
 * the listing was last updated from FMLS (VOW 12.3(h)). Renders nothing for a
 * listing with no FMLS number. No hooks, so it works in server and client trees.
 */

import { fmlsNumberLabel, fmlsUpdatedLabel } from '@percho/shared/fmls';

/** The FMLS logo as FMLS supplied it (2026-12-01 email), at `height` px. */
export function FmlsLogo({ height = 12, className = '' }: { height?: number; className?: string }) {
  return (
    <img
      src="/fmls-logo.png"
      alt="FMLS"
      width={Math.round(height * (247 / 108))}
      height={height}
      className={`inline-block shrink-0 align-middle ${className}`}
    />
  );
}

export function FmlsListingTag({
  mlsNumber,
  updatedAt,
  className = '',
}: {
  mlsNumber: string | null | undefined;
  updatedAt: string | null | undefined;
  className?: string;
}) {
  const number = fmlsNumberLabel(mlsNumber);
  if (!number) return null;
  const updated = fmlsUpdatedLabel(updatedAt);
  // Two lines: a card is often too narrow for the number and the date on one.
  return (
    <span className={`flex min-w-0 flex-col ${className}`}>
      <span className="flex min-w-0 items-center gap-1.5">
        <FmlsLogo />
        <span className="truncate">{number}</span>
      </span>
      {updated && <span className="truncate">{updated}</span>}
    </span>
  );
}
