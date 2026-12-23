/**
 * When to ask for an App Store rating (phase1158) — the rule alone, kept
 * apart from `ask.ts` so its tests never load react-native.
 *
 * Owner 2026-12-23, on why an App Store search for the app's own name finds
 * nothing: 3 ratings, and no way to leave one without finding the store page.
 * 「做」 to asking inside the app.
 *
 * Asked as a film ends, never at launch: on the third day somebody has
 * watched a film through, with five such films behind them — a person who
 * came back and stayed for the films. Once asked, not again for four months
 * (iOS itself shows its sheet three times a year at most, and not at all to
 * somebody who has switched it off).
 */

export const MIN_DAYS = 3;
export const MIN_FILMS = 5;
export const ASK_AGAIN_MS = 120 * 86_400_000;

export interface ReviewAsk {
	/** The first `MIN_DAYS` days (UTC, `2026-12-23`) a film was watched through. */
	days: string[];
	/** Films watched through, of all time. */
	films: number;
	/** When the sheet was last asked for, ms; null before the first time. */
	askedAt: number | null;
}

export const NEVER_ASKED: ReviewAsk = { days: [], films: 0, askedAt: null };

/** The state after a film ran to its end at `now`, and whether to ask. */
export function afterFilm(
	state: ReviewAsk,
	now: number,
): { next: ReviewAsk; ask: boolean } {
	const day = new Date(now).toISOString().slice(0, 10);
	const days =
		state.days.includes(day) || state.days.length >= MIN_DAYS
			? state.days
			: [...state.days, day];
	const films = state.films + 1;
	const ask =
		days.length >= MIN_DAYS &&
		films >= MIN_FILMS &&
		(state.askedAt === null || now - state.askedAt >= ASK_AGAIN_MS);
	return {
		next: { days, films, askedAt: ask ? now : state.askedAt },
		ask,
	};
}

/** A film counts as watched through at nine tenths of its length, or once round. */
export function watchedThrough(
	playedS: number,
	durationS: number,
	loops: number,
): boolean {
	return loops > 0 || (durationS > 0 && playedS >= 0.9 * durationS);
}
