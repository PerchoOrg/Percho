/**
 * A list's places as feed cards (phase1469): what a deck opened from the list
 * holds. Every list knows its places by the page they have (`/community/…`,
 * `/city/…`), so that is what is asked for here.
 *
 * PURE.
 */
import type { FeedCardV3 } from "../feed/card-types";
import type { FeedPool } from "../feed/generate-feed";
import { type SharedRef, sharedCardInPool } from "../share/share-link";

/** The place whose page a path is, or null — a home's, say. */
export function placeOfPath(path: string): SharedRef | null {
	const m = /^\/(community|city|area)\/([^/?#]+)$/.exec(path);
	return m?.[1] && m[2]
		? { kind: m[1] as SharedRef["kind"], slug: m[2] }
		: null;
}

/**
 * The cards of the places in the list that have one, in the list's order, and
 * where the tapped one is among them. `tapped` is its card, which the pool may
 * not hold; a list that does not name it opens on it alone.
 */
export function listCards(
	pool: Pick<FeedPool, "communities" | "geoUnits" | "areas">,
	paths: readonly string[],
	tappedPath: string,
	tapped: FeedCardV3,
): { cards: readonly FeedCardV3[]; start: number } {
	const cards = paths.flatMap((path) => {
		if (path === tappedPath) return tapped;
		const place = placeOfPath(path);
		return (place && sharedCardInPool(pool, place)) ?? [];
	});
	const start = cards.indexOf(tapped);
	return start < 0 ? { cards: [tapped], start: 0 } : { cards, start };
}
