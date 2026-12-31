import type { FeedCardV3 } from "./card-types";
import type { FeedPool } from "./generate-feed";

/**
 * A deck dealt from the page kept on the phone (`pool-cache.ts`), brought up
 * to the server's fresh page: a card whose film or poster changed since —
 * a re-cut, a new cover — takes the fresh row (phase844). The old cut's
 * stream may already be gone.
 *
 * Only media: a card whose film is unchanged keeps its object, so the deck
 * comes back by identity when nothing moved and nothing on screen restarts.
 * Positions are never touched, and a card the fresh page lacks stays as it is.
 */
export function refreshDeckMedia(
	deck: readonly FeedCardV3[],
	pool: FeedPool,
): readonly FeedCardV3[] {
	const communities = new Map(pool.communities.map((c) => [c.id, c]));
	const listings = new Map(pool.listings.map((l) => [l.id, l]));
	// A city's card and a metro area's are both a unit's.
	const units = new Map(
		[...pool.geoUnits, ...(pool.areas ?? [])].map((u) => [u.id, u]),
	);
	type Media = {
		videoUrl?: string | undefined;
		heroUrl?: string | undefined;
		stills?: readonly string[] | undefined;
	};
	// A basic card is asked for by itself, and the pool's row of the same city
	// is an older drawing with a stock picture: only a film takes its place
	// (phase1566).
	const changed = (a: Media, b: Media) =>
		a.stills && !b.videoUrl
			? false
			: a.videoUrl !== b.videoUrl || a.heroUrl !== b.heroUrl;

	let moved = false;
	const next = deck.map((card): FeedCardV3 => {
		switch (card.kind) {
			case "community": {
				const fresh = communities.get(card.id);
				if (!fresh || !changed(card, fresh)) return card;
				moved = true;
				return fresh;
			}
			case "listing": {
				const fresh = listings.get(card.id);
				if (!fresh || !changed(card, fresh)) return card;
				moved = true;
				return fresh;
			}
			case "area": {
				const fresh = units.get(card.unit.id);
				if (!fresh || !changed(card.unit, fresh)) return card;
				moved = true;
				return { ...card, unit: fresh };
			}
			case "tradeoff":
				return card;
		}
	});
	return moved ? next : deck;
}
