/**
 * The feed's two lines about the swipe, as data (phase1526; owner, 2026-12-30:
 * 「要有往回滑的提示」): how to go on, over a new phone's first film, and how to
 * come back, over the one after it. `components/feed/SwipeHint.tsx` draws them.
 *
 * And a third since phase1685: that a tap turns to a film's next picture, and
 * (phase1689) that a hold stops it,
 * once the two about the swipe are done with.
 */
import type { PageStep } from "../gesture/page-layer";

export type SwipeHintKind = "on" | "back" | "turn";

export const SWIPE_HINTS: Record<
	SwipeHintKind,
	{
		line: string;
		/** How long the film in front plays before the line comes up. */
		afterMs: number;
		/** The page turn it is about: the card gives way that way as it comes. */
		step?: PageStep;
	}
> = {
	on: { line: "Swipe for the next place", afterMs: 4000, step: 1 },
	back: { line: "Swipe right to go back", afterMs: 2000, step: -1 },
	turn: { line: "Tap for next photo, hold to pause", afterMs: 2000 },
};

/** The way back and the tap go by themselves; the way on stays until it is done. */
export const BACK_HINT_MS = 5000;

/** Which line the phone is owed on the card in front, if either. */
export function swipeHintOwed({
	onFilm,
	onDone,
	backDone,
	canGoBack,
	canTurn = false,
	turnDone = true,
}: {
	/** The card in front is a place's, on the feed itself. */
	onFilm: boolean;
	/** Swiped on from a film once. */
	onDone: boolean;
	/** Swiped back once, or told how. */
	backDone: boolean;
	canGoBack: boolean;
	/** The film in front is cut into pictures a tap turns. */
	canTurn?: boolean;
	/** Turned once, or told how. */
	turnDone?: boolean;
}): SwipeHintKind | null {
	if (!onFilm) return null;
	if (!onDone) return "on";
	if (!backDone && canGoBack) return "back";
	return canTurn && !turnDone ? "turn" : null;
}

/** The card's own give as a line comes up (`useSwipeCard`'s `nudge`) leaves it whole. */
const FADE_FROM = 0.12;
const FADE_TO = 0.4;

/** How much of the line is left when its card is `off` places from the front. */
export function hintFade(off: number): number {
	"worklet";
	const gone = (Math.abs(off) - FADE_FROM) / (FADE_TO - FADE_FROM);
	return 1 - Math.min(1, Math.max(0, gone));
}
