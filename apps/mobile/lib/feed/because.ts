/**
 * "Because you liked Windward" (phase463): the one line that lets a buyer see
 * the feed following them (owner, 2026-11-29: 「要做」 to making the
 * recommendation visible).
 *
 * It names the like — or the answer — a card is in the deck because of, and
 * says nothing on any other card: a card dealt to explore, a card the opening
 * hand chose, a card no like explains. A line on every card would be noise; a
 * line on the cards a like brought is the evidence.
 *
 * In order, the first that holds:
 *
 *   1. a home in a neighbourhood the buyer hearted — that neighbourhood;
 *   2. a neighbourhood in a city whose film they hearted — that city;
 *   3. a place in the same city as a neighbourhood they hearted — that
 *      neighbourhood (the newest, if several);
 *   4. a place like one they hearted elsewhere — within 15% of its price and
 *      sharing its character — that place;
 *   5. a place on the side of a question they answered — "Because you chose A
 *      quiet street", "Around your budget".
 *
 * Read off the same figures the score reads (`place-score.ts`), so the line
 * cannot claim a likeness the ranking did not see. Pure.
 */
import type { ItemFeatures } from "@percho/shared/recommend";
import { placeMatches } from "@percho/shared/recommend";
import type { FeedCardV3 } from "./card-types";
import { TRADEOFFS } from "./content";
import type { FeedPool } from "./generate-feed";
import {
	areaFeatures,
	communityFeatures,
	communityLookup,
	homeFeatures,
	scoreContext,
} from "./place-score";
import type { SignalState } from "./signals";

/** A like a line can name, newest first. */
export interface NamedLike {
	/** A neighbourhood's id, or `area-<unit id>` for a city's film. */
	id: string;
	name: string;
}

/** Within this much of a liked place's price is "like it" (as the score's near band). */
const PRICE_NEAR = 0.15;

function featuresOf(
	card: FeedCardV3,
	pool: FeedPool,
): ItemFeatures | undefined {
	switch (card.kind) {
		case "community":
			return communityFeatures(card);
		case "area":
			return areaFeatures(card.unit);
		case "listing":
			return homeFeatures(
				card,
				communityLookup(pool.communities)(card.communityId),
			);
		case "tradeoff":
			return undefined;
	}
}

export function becauseLine(
	card: FeedCardV3,
	signals: SignalState,
	pool: FeedPool,
	/** The buyer's hearts, newest first, with the names to say. */
	likes: readonly NamedLike[],
): string | undefined {
	const f = featuresOf(card, pool);
	if (f === undefined) return undefined;
	const own = card.kind === "area" ? `area-${card.unit.id}` : card.id;
	const others = likes.filter((l) => l.id !== own);
	if (others.length === 0 && (signals.answers ?? []).length === 0) {
		return undefined;
	}
	const byId = new Map(pool.communities.map((c) => [c.id, c]));
	const liked = (id: string) => others.find((l) => l.id === id);

	// 1. A home in a hearted neighbourhood.
	if (f.kind === "home" && f.communityId !== undefined) {
		const l = liked(f.communityId);
		if (l) return `Because you liked ${l.name}`;
	}
	// 2. A neighbourhood in a hearted city.
	if (f.kind === "community" && f.unitId !== undefined) {
		const l = liked(`area-${f.unitId}`);
		if (l) return `Because you liked ${l.name}`;
	}
	// 3. The same city as a hearted neighbourhood.
	if (f.unitId !== undefined) {
		for (const l of others) {
			const c = byId.get(l.id);
			if (c?.geoUnitId === f.unitId) return `Because you liked ${l.name}`;
		}
	}
	// 4. Like a hearted place elsewhere: near its price, sharing its character.
	if (f.kind !== "area" && f.price !== undefined) {
		for (const l of others) {
			const c = byId.get(l.id);
			if (c === undefined) continue;
			const g = communityFeatures(c);
			if (g.price === undefined) continue;
			const near = Math.abs(Math.log(f.price / g.price)) <= PRICE_NEAR;
			const shared = f.tags.some((t) => g.tags.includes(t));
			if (near && shared) return `Because you liked ${l.name}`;
		}
	}
	// 5. On the side of an answered question, newest answer first.
	const ctx = scoreContext(signals, pool);
	for (const a of [...(signals.answers ?? [])].reverse()) {
		const q = TRADEOFFS.find((t) => t.id === a.cardId);
		if (!q?.places) continue;
		const side = a.chose === "left" ? q.left : q.right;
		const m = side.place;
		if (m === undefined) continue;
		if (m.field === "priceNear") {
			if (
				a.value !== undefined &&
				placeMatches(f, { field: "priceNear", value: a.value }, ctx)
			) {
				return "Around your budget";
			}
			continue;
		}
		if (placeMatches(f, m, ctx)) return `Because you chose ${side.label}`;
	}
	return undefined;
}

/**
 * The buyer's hearts as names, newest first: from RECENT, which keeps each
 * verdict with its title — the place's own name as its card printed it.
 */
export function namedLikes(
	recent: readonly { id: string; verdict: string; title: string }[],
): NamedLike[] {
	return recent
		.filter((e) => e.verdict === "right")
		.map((e) => ({ id: e.id, name: e.title }));
}
