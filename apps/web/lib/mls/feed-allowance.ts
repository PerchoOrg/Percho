/**
 * When a long batch may ask the FMLS feed again. One token serves everything:
 * the addresses buyers look up, the refresh of the homes for sale and any
 * batch, 5,000 requests in an hour between them. On 2026-12-30 a photograph
 * batch at 2,400 an hour met the refresh at 13:17, the hour was used up, and
 * all three were refused. So a batch reads what the feed says is left. The
 * refresh itself takes some hundred requests and not 4,800 since phase1650,
 * and a batch no longer keeps clear of its hours.
 */

/** What the feed's last answer said is left of the hour, and when the next one begins. */
export interface FeedAllowance {
  left: number;
  resets: number;
}

/** Half of the hour is never a batch's to use. */
export const KEEP_FOR_OTHERS = 2_500;

const HOUR = 3_600_000;

/** The allowance in an answer's headers; null where they are missing. */
export function allowanceIn(headers: Headers): FeedAllowance | null {
  const left = headers.get('application-ratelimit-remaining');
  const resets = Date.parse(headers.get('application-ratelimit-reset') ?? '');
  if (left === null || !Number.isFinite(Number(left)) || Number.isNaN(resets)) return null;
  return { left: Number(left), resets };
}

/** How long a batch waits before its next request, in ms; 0 is go. */
export function batchWait(now: Date, allowance: FeedAllowance | null): number {
  return allowance && allowance.left <= KEEP_FOR_OTHERS
    ? Math.min(HOUR, Math.max(0, allowance.resets - now.getTime()))
    : 0;
}
