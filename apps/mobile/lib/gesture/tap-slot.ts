/**
 * Shared values that let interactive chrome (a card's tap targets) live inside
 * the pan-gesture area without a Pressable-vs-Pan conflict, plus the tiny
 * tap detector both readers use.
 *
 * ── Why this exists ─────────────────────────────────────────────────────────
 *
 * The stack's card is wrapped in `GestureDetector` running the `Gesture.Pan`.
 * RNGH's pan, configured with `activeOffsetX(±10)` (see use-swipe-card), FAILS
 * (never activates) on a stationary tap — so it cannot be the thing that
 * swallows taps. But once a native `Pressable` sits inside the detector, its
 * touch + the pan's touch race, and the pan's `activeOffsetX` wins: a child
 * button inside the pan area silently stops firing (RNGH discussion #3172).
 * The feed has exactly two such interactive children:
 *
 *   1. the card's save heart (top-right) — must fire on tap only,
 *   2. (via `TapDecision`) the explore link — a tap on the card face that
 *      does NOT reach the swipe threshold.
 *
 * The cure for both is a second gesture composed with the pan via
 * `Gesture.Exclusive(pan, tap)`:
 *
 *   - the Tap has NO `maxDistance` beyond its activation (RNGH only activates
 *     a tap whose finger stays still), so a swipe never fires it — the pan
 *     wins the exclusive because the finger moved,
 *   - the child `Pressable`s inside the card keep their own touches (the tap
 *     gesture is attached to the same container, not to the buttons), and
 *     their native touches are no longer fighting a pan that the tap now
 *     represents at the RNGH level — the press fires, the tap does not.
 *
 * `tapSlot`/`tapStatus` are consumed by `useSwipeCard`'s worklets and by the
 * faces' tiny `tapSlot` readers; `isTapEnd` is the pure detector, tested in
 * `tap-slot.test.ts`.
 */

/**
 * How far a finger may travel before a release stops being a tap.
 *
 * `decideSwipe` commits at 35% of the card width; this is far below it, so a
 * tap and a swipe cannot overlap: either the finger stayed still (tap) or the
 * pan activated and owned the release (swipe). Not zero: a finger resting on
 * the heart jitters by a couple of points.
 */
export const TAP_MAX_DX = 6;

/**
 * A release faster than this is a FLICK, not a tap, even if the finger barely
 * moved (a quick tap is ~10-20 pt/s; a flick is 800+). The velocity guard
 * keeps a fast but tiny flick on the heart from reading as a tap.
 */
export const TAP_MAX_VX = 200;

/**
 * The target the tap gesture dispatches when the touch began on NO
 * interactive target — a bare tap on the card face. The feed toggles the top
 * card's playback on it (owner, 2026-08-25: "when tapping on the card, we
 * should pause and resume"). Never written into `tapSlot` by anyone; the tap
 * gesture substitutes it for an empty slot at release.
 */
export const CARD_TAP_TARGET = "card";

/**
 * The card-corner sound control's tap id (phase140). Lives here rather than on
 * a face because the corner control is shared by two of them, and a face that
 * imported it from another face would close an import cycle.
 */
export const SOUND_TAP_TARGET = "sound";

/** The card-corner share control's tap id (phase335); same reason to live here. */
export const SHARE_TAP_TARGET = "share";

/**
 * The card-corner thumbs-down (phase414): this card is not for the buyer. Here for
 * the same reason as the other corner controls.
 */
export const HIDE_TAP_TARGET = "hide";

/**
 * The agent's button under the heart (phase442), on a card whose film is an
 * agent's Spotlight. Here for the same reason as the other corner controls.
 */
export const AGENT_TAP_TARGET = "agent";

/**
 * The card's way into its own deck — "Communities ›", "Homes ›" at the bottom
 * right (phase404.9). Here for the same reason: the face arms it, the feed
 * screen answers it.
 */
export const DECK_TAP_TARGET = "deck";

/**
 * The place label at a film card's top left (phase596): a tap opens the map
 * on the place the film is showing. The label changes as the film plays, so
 * the target carries WHICH place — its index in the card's `tourSegments`.
 */
const PLACE_TAP_PREFIX = "place:";
export const placeTapTarget = (index: number) => `${PLACE_TAP_PREFIX}${index}`;
/** The index a place target carries, or null for any other target. */
export function placeTapIndex(target: string): number | null {
	if (!target.startsWith(PLACE_TAP_PREFIX)) return null;
	const digits = target.slice(PLACE_TAP_PREFIX.length);
	return /^\d+$/.test(digits) ? Number(digits) : null;
}

/**
 * The page after a community's film (phase663). `AROUND_PAGE` arms any touch
 * on the page so a stray tap is not read as "pause"; the others are its
 * controls, which the feed answers through `state/around.ts`.
 */
export const AROUND_PAGE_TAP_TARGET = "around-page";
export const AROUND_PHOTOS_TAP_TARGET = "around-photos";
export const AROUND_MAP_TAP_TARGET = "around-map";
export const AROUND_RESOURCES_TAP_TARGET = "around-resources";
export const AROUND_OPEN_TAP_TARGET = "around-open";
export const AROUND_REPLAY_TAP_TARGET = "around-replay";
/** The two views of a city's map on that page (phase717). */
export const AROUND_CITY_TAP_TARGET = "around-level-city";
export const AROUND_REGION_TAP_TARGET = "around-level-region";
/** A photo on the page: show that place on the map (phase676). */
const AROUND_PLACE_PREFIX = "around-place:";
export const aroundPlaceTarget = (placeId: string) =>
	`${AROUND_PLACE_PREFIX}${placeId}`;
/** The place a photo's target carries, or null for any other target. */
export function aroundPlaceId(target: string): string | null {
	return target.startsWith(AROUND_PLACE_PREFIX)
		? target.slice(AROUND_PLACE_PREFIX.length) || null
		: null;
}
/** A link on the page's Resources side (phase686): the target carries its URL. */
const AROUND_LINK_PREFIX = "around-link:";
export const aroundLinkTarget = (url: string) => `${AROUND_LINK_PREFIX}${url}`;
export function aroundLinkUrl(target: string): string | null {
	return target.startsWith(AROUND_LINK_PREFIX)
		? target.slice(AROUND_LINK_PREFIX.length) || null
		: null;
}

/**
 * A question card's two doors (phase427): since a swipe only turns the page
 * (phase414), a question is answered by tapping one. Here for the same reason
 * as the corner controls.
 */
export const DOOR_LEFT_TAP_TARGET = "door-left";
export const DOOR_RIGHT_TAP_TARGET = "door-right";

/**
 * A row of a list question (phase759): the target carries WHICH option — its
 * index in the card's `options`.
 */
const OPTION_TAP_PREFIX = "option:";
export const optionTapTarget = (index: number) =>
	`${OPTION_TAP_PREFIX}${index}`;
/** The index an option target carries, or null for any other target. */
export function optionTapIndex(target: string): number | null {
	if (!target.startsWith(OPTION_TAP_PREFIX)) return null;
	const digits = target.slice(OPTION_TAP_PREFIX.length);
	return /^\d+$/.test(digits) ? Number(digits) : null;
}

/**
 * "Skip" on a question card (phase763): turns the page, as a swipe past the
 * question does — the control says that it may be left unanswered.
 */
export const QUESTION_SKIP_TAP_TARGET = "question-skip";

/**
 * A question card's reply line (phase979): "Next up · …" opens what comes
 * next, and the arrow beside it takes the answer (or the skip) back.
 */
export const QUESTION_NEXT_TAP_TARGET = "question-next";
export const QUESTION_UNDO_TAP_TARGET = "question-undo";

/** The exclusive-tap gesture's slot; never read by the card faces. */
export interface TapSlot {
	/** Latest tap-target id, or `null` when the last release was not a tap. */
	target: string | null;
}

/** The tap gesture's state; read by `isTapEnd` on every pan release. */
export interface TapStatus {
	/** Whether the tap gesture ever activated during this touch. */
	active: boolean;
}

/** Both live inside a single `useSharedValue` each, created in `useSwipeCard`. */
export type TapSlotValue = SharedValueLike<TapSlot>;
export type TapStatusValue = SharedValueLike<TapStatus>;

/** Minimal SharedValue shape — keeps this module free of reanimated imports. */
interface SharedValueLike<T> {
	value: T;
}

/**
 * Whether a pan release was really a tap on a target.
 *
 * `target` arrives from `tapSlot` (the exclusive tap gesture only writes it
 * when it ACTIVATED, and the pan only runs `onEnd` when IT activated — the
 * two can never both have activated, so the slot can never be stale).
 * `tapStatus` is the `onTouchesDown`-set "tap gesture is live" flag, which
 * clears the moment the tap activates.
 *
 * `"worklet"` is LOAD-BEARING: the only caller is the pan's `onEnd`, which runs
 * on the UI thread. Without the directive Reanimated captures this as a plain JS
 * function in the worklet's closure — callable only through `runOnJS` — and the
 * synchronous call throws "Tried to synchronously call a non-worklet function on
 * the UI thread" out of the gesture callback, i.e. the app dies at the end of
 * every swipe. Every other helper the gesture worklets call (`decideSwipe`,
 * `clampDisplacement`, `panLive`, `advanceFromDrag`, …) carries it for the same
 * reason. The directive is an inert string statement under vitest, so this stays
 * a plain pure function to its tests.
 */
export function isTapEnd(
	slot: TapSlot | undefined | null,
	status: TapStatus | undefined | null,
	dx: number,
	vx: number,
): { target: string | null; tapped: boolean } {
	"worklet";
	if (!slot || !slot.target) return { target: null, tapped: false };
	if (!status || !status.active) return { target: null, tapped: false };
	if (Math.abs(dx) > TAP_MAX_DX || Math.abs(vx) > TAP_MAX_VX) {
		return { target: null, tapped: false };
	}
	return { target: slot.target, tapped: true };
}
