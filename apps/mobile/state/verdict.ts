/**
 * The heart, as every screen gives it (phase416): a feed card, an Explore
 * page's hero, a row of the You tab's RECENT. One place for the rule, so the
 * three cannot drift: a lit heart is always in Saved, and a like is always a
 * save. A buyer who is not signed in is sent to sign in and nothing is recorded
 * yet (`useSavedStore.toggle` hands back the old state); the save and the like
 * are made once they are in (phase1191).
 *
 * There is no thumbs-down beside it (phase1586): nothing in the app turns a
 * place down. A Pass on an agent's list is an answer to the agent
 * (`pick-verdict.ts`).
 *
 * The feed's own cards record through `recordLike` instead of `setLiked` — they
 * have the card, and its time on screen to weigh the like by — and come here
 * only for `clearLike`.
 */
import type { RecentPlace } from "../lib/feed/recent";
import { useFeedSession } from "./feed-session";
import { type SavedKind, useSavedStore } from "./saved";

/**
 * Take a place's heart away, if it has one: out of Saved, and the like undone.
 * Returns whether it had one.
 */
export function clearLike(id: string, kind: SavedKind): boolean {
	const saved = useSavedStore.getState();
	if (!saved.isSaved(id)) return false;
	saved.toggle(id, kind);
	useFeedSession.getState().bringBack(id);
	return true;
}

/** The heart, away from the deck. Returns whether the place is liked now. */
export function toggleLike(place: RecentPlace): boolean {
	const saved = useSavedStore.getState();
	const was = saved.isSaved(place.id);
	const like = () => useFeedSession.getState().setLiked(place, Date.now());
	const now = saved.toggle(place.id, place.kind, like);
	if (now && !was) {
		like();
	} else if (was && !now) {
		useFeedSession.getState().bringBack(place.id);
	}
	return now;
}
