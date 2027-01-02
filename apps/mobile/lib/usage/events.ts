/**
 * Usage events (phase586) — what the app records beyond the feed's swipes and
 * the listing page's explore stream, so a small launch can be read back: who
 * came, what they did first, which films held them, whether they returned.
 *
 * They share the device queue and `/api/mobile/events` with the other two
 * streams (`state/event-queue.ts`); the server stores `type`/`seq`/`at` and
 * keeps the rest as payload, so a new type here needs no deploy.
 *
 * Pure module: types and one reducer, no clock and no store.
 */

interface UsageBase {
	seq: number;
	/** Epoch ms. */
	at: number;
}

/** The app came to the front. `cold` is the process's first. */
export interface AppOpenEvent extends UsageBase {
	type: "app_open";
	cold: boolean;
	version: string | null;
	runtime: string | null;
	/** The OTA update running, null on the build's own bundle. */
	updateId: string | null;
	/** The app started over by itself to run that update: not an open. */
	updated?: true;
}

/** The app was put away, after `activeMs` in front. */
export interface AppBackgroundEvent extends UsageBase {
	type: "app_background";
	activeMs: number;
}

export interface ScreenViewEvent extends UsageBase {
	type: "screen_view";
	/** The route with its params filled in, e.g. `/community/vickery`. */
	path: string;
}

/** A universal link opened the app (`app/+native-intent.tsx`). */
export interface LinkOpenEvent extends UsageBase {
	type: "link_open";
	path: string;
	/** True when the link launched the app rather than resumed it. */
	initial: boolean;
}

/**
 * A side-by-side came up with its places loaded (phase1210; of cities and
 * metro areas since phase1553). The screen's path is a `screen_view` already;
 * this says how many were compared.
 */
export interface CompareOpenEvent extends UsageBase {
	type: "compare_open";
	kind: "community" | "city" | "area";
	places: number;
}

/**
 * A tab of the side-by-side was opened: which, among how many places. The bars
 * are "numbers" since phase1553; they were "tradeoff" until then.
 */
export interface CompareTabEvent extends UsageBase {
	type: "compare_tab";
	tab: string;
	places: number;
}

/** A place's facts were opened: from the side-by-side, its own page, or an agent's list. */
export interface FactsOpenEvent extends UsageBase {
	type: "facts_open";
	from: "compare" | "place" | "picks";
	/** The community's slug. */
	place: string;
}

/**
 * One stretch of a film in front of the buyer: from the card reaching the top
 * (or the page opening) to its leaving. `playedMs` is film time that actually
 * ran — not wall time, so a stall, a pause or a seek adds nothing.
 */
export interface FilmWatchEvent extends UsageBase {
	type: "film_watch";
	/** The feed card's id, or `community/<slug>` / `city/<slug>` on a page. */
	filmId: string;
	surface: "feed" | "page";
	playedMs: number;
	durationMs: number;
	/** Times it ran off the end and started over. */
	loops: number;
	/**
	 * The furthest place in the film that was on screen, by playing or by a
	 * turn (phase1685): `playedMs` alone cannot say how far a viewer who turned
	 * the pictures got. Absent from an app older than that.
	 */
	reachedMs?: number;
	/**
	 * How it was gone through beside watching (phase1685, `film-skim.ts`): taps
	 * that turned to the next picture and to the one before, touches on the
	 * bar, holds that stopped it, and presses of the button that does
	 * (phase1687). Each absent when there was none.
	 */
	turns?: number;
	backs?: number;
	drags?: number;
	holds?: number;
	pauses?: number;
}

export interface SaveEvent extends UsageBase {
	type: "save";
	id: string;
	kind: string;
	/** False when the tap took the save back. */
	on: boolean;
}

/** The share sheet opened; `share_sent` follows if it was sent somewhere. */
export interface ShareEvent extends UsageBase {
	type: "share" | "share_sent";
	kind: string;
	/** The place's slug, or a home's listing id. */
	target: string;
}

/** A search the server answered, with how much it found of each kind. */
export interface SearchEvent extends UsageBase {
	type: "search";
	q: string;
	cities: number;
	communities: number;
	listings: number;
	schools: number;
}

/** The feed's walk-through ended, at step `step` of `steps` (0-based). */
export interface TutorialEndEvent extends UsageBase {
	type: "tutorial_end";
	step: number;
	steps: number;
	skipped: boolean;
	/** The Search tab's walk-through (phase758); absent for the feed's. */
	page?: "search";
}

export interface AuthEvent extends UsageBase {
	type: "auth";
	method: "apple" | "google" | "password";
	/** The form the screen was on: `signIn`, `signUp` or `reset`. */
	mode: string;
	ok: boolean;
	/**
	 * Why it did not go through (phase1614): `canceled` when the sheet was put
	 * away, else what failed — a figure of failures says nothing without it.
	 */
	why?: string;
}

/** Something broke (phase1614): see `errors.ts`. */
export interface AppErrorEvent extends UsageBase {
	type: "app_error";
	name: string;
	message: string;
	stack: string | null;
	/** Nothing caught it and the app went down. */
	fatal: boolean;
	/** The route that would not draw; null for an error outside of one. */
	screen: string | null;
	version: string | null;
	updateId: string | null;
}

/**
 * "I'm a real estate agent" tapped, and on which of its rows (phase1514):
 * the first question card, the You tab or the foot of sign-in. Sent before
 * any sign-in. From phase1038 to phase1512 it was the answer to the first
 * open's question, `buyer` or `agent`, with no `from`.
 */
export interface RolePickEvent extends UsageBase {
	type: "role_pick";
	role: "buyer" | "agent";
	from?: "question" | "you" | "sign-in";
}

/** A place opened from the Search tab's finder: what had been asked, and where in the result it was. */
export interface FinderOpenEvent extends UsageBase {
	type: "finder_open";
	/** How many places the conditions left. */
	places: number;
	/** The tile tapped, from 0. */
	index: number;
	/** What was asked, by name: "where", "budget", "kinds:townhome", "traits:ownPool"… */
	conditions: string[];
}

/**
 * A wait, as the phone saw it (phase1054) — see `timing.ts`. `route` and
 * `status` are a request's; `status` 0 is no answer at all. A picture's
 * `route` is what kind of picture it was (`pictureKind`).
 */
export interface TimingEvent extends UsageBase {
	type: "timing";
	what: "request" | "feed_ready" | "film_start" | "picture";
	ms: number;
	route?: string;
	status?: number;
}

export type UsageEvent =
	| AppOpenEvent
	| AppBackgroundEvent
	| ScreenViewEvent
	| LinkOpenEvent
	| FilmWatchEvent
	| SaveEvent
	| ShareEvent
	| SearchEvent
	| FinderOpenEvent
	| CompareOpenEvent
	| CompareTabEvent
	| FactsOpenEvent
	| TutorialEndEvent
	| RolePickEvent
	| AuthEvent
	| AppErrorEvent
	| TimingEvent;

type Unstamped<T> = T extends unknown ? Omit<T, "seq" | "at"> : never;
/** A usage event before the queue numbers and dates it. */
export type UsageEventBody = Unstamped<UsageEvent>;

/** Film time counted so far for one `film_watch`. */
export interface WatchTally {
	/** The last position heard, in seconds; null before the first tick. */
	last: number | null;
	playedS: number;
	loops: number;
	/** The furthest position heard, in seconds. */
	reachedS: number;
}

export const EMPTY_TALLY: WatchTally = {
	last: null,
	playedS: 0,
	loops: 0,
	reachedS: 0,
};

/**
 * The longest step between two ticks that still counts as playing. Ticks come
 * every 0.25 s; anything past this is a seek, and what it jumped over was not
 * watched.
 */
export const MAX_PLAY_STEP_S = 1.5;

/** Folds one `timeUpdate` position into the tally. */
export function addTick(
	tally: WatchTally,
	currentTime: number,
	duration: number,
): WatchTally {
	const reachedS = Math.max(tally.reachedS, currentTime);
	if (tally.last == null) return { ...tally, last: currentTime, reachedS };
	const step = currentTime - tally.last;
	if (step >= 0) {
		return {
			...tally,
			last: currentTime,
			reachedS,
			playedS: step <= MAX_PLAY_STEP_S ? tally.playedS + step : tally.playedS,
		};
	}
	// Backwards: the loop starting over if it left from the end, else a seek.
	const looped =
		duration > 0 &&
		tally.last >= duration - MAX_PLAY_STEP_S &&
		currentTime <= MAX_PLAY_STEP_S;
	return {
		...tally,
		last: currentTime,
		loops: looped ? tally.loops + 1 : tally.loops,
	};
}
