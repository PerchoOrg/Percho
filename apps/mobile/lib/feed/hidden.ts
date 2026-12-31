/**
 * Cards the buyer hid with the card's thumbs-down (phase414) never come back to a
 * deck: this takes them out of the pool a deck is dealt from.
 *
 * A filter, where a left swipe was only ever a soft downweight (§1.7: "hard
 * filtering under a swipe rhythm produces an empty feed"). That rule was about
 * a verdict every card got; the thumbs-down is one the buyer goes out of their way
 * to give, on a handful of cards.
 *
 * Only DEALING reads this. Search, the map and a place's own page still find a
 * hidden place — and so does everything that looks a card's place up in the
 * pool, which is why the pool itself is left whole.
 */
import type { FeedPool } from "./generate-feed";

export function withoutHidden(
	pool: FeedPool,
	hiddenIds: readonly string[],
): FeedPool {
	if (hiddenIds.length === 0) return pool;
	const hidden = new Set(hiddenIds);
	return {
		...pool,
		// A city's card is its unit under the composer's `area-` id.
		geoUnits: pool.geoUnits.filter((u) => !hidden.has(`area-${u.id}`)),
		// A metro area's card is its unit under the same id.
		...(pool.areas
			? { areas: pool.areas.filter((u) => !hidden.has(`area-${u.id}`)) }
			: {}),
		communities: pool.communities.filter((c) => !hidden.has(c.id)),
		listings: pool.listings.filter((l) => !hidden.has(l.id)),
	};
}

/**
 * The cards that leave an open deck when its screen comes to the front: those
 * the buyer hid since it opened, on an Explore page or the You tab.
 *
 * Not those hidden before a LIST's deck opened (phase1584). A list holds what
 * the buyer searched for, saved or saw, and one of them was tapped by name. A
 * screen comes to the front once as it opens too, with its deck already dealt,
 * and the card tapped was taken out there and then: a tap on Windward, hidden
 * once, opened the place listed after it (owner, 2026-12-30: 「点击windward
 * 但是打开的是caravelle at windward park」).
 *
 * @param hiddenAtOpen what was hidden when a list's deck opened; none for any
 *   other deck, which was dealt without the hidden
 */
export function hiddenSinceOpen(
	hiddenIds: readonly string[],
	hiddenAtOpen: ReadonlySet<string>,
): ReadonlySet<string> {
	return new Set(hiddenIds.filter((id) => !hiddenAtOpen.has(id)));
}
