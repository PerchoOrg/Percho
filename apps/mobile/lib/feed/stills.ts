/**
 * How a card with no film shows its photographs (phase1554; owner,
 * 2026-12-30: 「卡要占满 和视频完全一样的感觉」): each holds the card for a while
 * with a slow push in and fades into the next, round and round. The card's
 * `progress`, 0..1 over all of them, says where it is — the film's own number,
 * so the bar, the label, the line and the credit read it as they read a film's.
 *
 * PURE; every function here runs on the UI thread.
 */

/** How long one photograph holds the card. */
export const STILL_MS = 4400;
/** The fade into the next, as a share of that. */
const FADE = 0.16;
/** How far a photograph is pushed in while it shows. */
const PUSH = 0.08;

/**
 * How much of photograph `i` of `n` shows. Each comes in over the one before,
 * which stays until it is covered; back at the start the last goes out over
 * the first, which lies under all of them. `looped`: the start is the end of a
 * round, and not the card's opening.
 */
export function stillOpacity(
	i: number,
	n: number,
	progress: number,
	looped: boolean,
): number {
	"worklet";
	if (n <= 1) return 1;
	const at = progress * n - i;
	if (i === n - 1 && at < 1 - n + FADE) {
		return looped ? 1 - (at + n - 1) / FADE : 0;
	}
	if (at >= 1 + FADE) return 0;
	if (i === 0 || at >= FADE) return at >= 0 ? 1 : 0;
	return Math.max(0, at / FADE);
}

/** How large photograph `i` is drawn: pushed in evenly for as long as it shows. */
export function stillScale(i: number, n: number, progress: number): number {
	"worklet";
	const at = progress * n - i;
	// The last, on its way out over the first.
	const since = i === n - 1 && at < 1 - n + FADE ? at + n : at;
	return 1 + PUSH * Math.min(Math.max(since / (1 + FADE), 0), 1);
}

/** Where the photograph after the one on screen begins. */
export function nextStill(n: number, progress: number): number {
	"worklet";
	if (n <= 1) return 0;
	return ((Math.floor(progress * n + 1e-3) + 1) % n) / n;
}
