/**
 * When a long batch may ask the FMLS feed again. One token serves everything:
 * the addresses buyers look up, the refresh of the homes for sale and any
 * batch, 5,000 requests in an hour between them. On 2026-12-30 a photograph
 * batch at 2,400 an hour met the refresh at 13:17, the hour was used up, and
 * all three were refused. So a batch reads what the feed says is left, and
 * keeps out of the refresh's way.
 */

/** What the feed's last answer said is left of the hour, and when the next one begins. */
export interface FeedAllowance {
  left: number;
  resets: number;
}

/** Half of the hour is never a batch's to use. */
export const KEEP_FOR_OTHERS = 2_500;

const HOUR = 3_600_000;
/** `com.percho.fmls-refresh`: 01:17, 07:17, 13:17 and 19:17, the Mac's own time. */
const REFRESH_FIRST_MINUTE = 77;
const REFRESH_EVERY_MINUTES = 360;

/** The allowance in an answer's headers; null where they are missing. */
export function allowanceIn(headers: Headers): FeedAllowance | null {
  const left = headers.get('application-ratelimit-remaining');
  const resets = Date.parse(headers.get('application-ratelimit-reset') ?? '');
  if (left === null || !Number.isFinite(Number(left)) || Number.isNaN(resets)) return null;
  return { left: Number(left), resets };
}

/**
 * How long a batch waits before its next request, in ms; 0 is go. It rests
 * from an hour before each refresh, so that the refresh begins on an hour the
 * batch has not used, to an hour after it began.
 */
export function batchWait(now: Date, allowance: FeedAllowance | null): number {
  const minutes = now.getHours() * 60 + now.getMinutes();
  const since = (minutes - REFRESH_FIRST_MINUTE + 1_440) % REFRESH_EVERY_MINUTES;
  const toEnd = since < 60 ? 60 - since : REFRESH_EVERY_MINUTES - since + 60;
  const refresh = since < 60 || since >= REFRESH_EVERY_MINUTES - 60 ? toEnd * 60_000 : 0;
  const spent =
    allowance && allowance.left <= KEEP_FOR_OTHERS
      ? Math.min(HOUR, Math.max(0, allowance.resets - now.getTime()))
      : 0;
  return Math.max(refresh, spent);
}
