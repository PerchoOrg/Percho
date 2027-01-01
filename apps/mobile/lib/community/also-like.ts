/**
 * "You may also like" on a neighbourhood's Explore page (phase469): the filmed
 * neighbourhoods most like this one, best first — the card shows three and
 * "Show others" pages through the rest (phase473). Owner, 2026-11-29, on
 * `/demos/also-like-v2`: 「不用给原因 选a」 — three photos side by side, no
 * reason under them.
 *
 * "Like this one" is what a buyer can see on the two cards: close in price,
 * the same character (quiet, walkable, trails, new-build, a club…), and not
 * far away — with what the buyer has shown nudging the order. Never this
 * place, never one they turned down or hid.
 *
 * Pure: the caller hands over the pool it has.
 */
import { type ItemFeatures, scoreItem } from "@percho/shared/recommend";
import type { CommunityCardV3 } from "../feed/card-types";
import { hasHomes } from "../feed/for-sale";
import { communityFeatures, scoreContext } from "../feed/place-score";
import type { SignalState } from "../feed/signals";

/** How many a buyer can page through with "Show others", best first. */
const RANKED = 12;
/** A price this far apart, in log terms (~2×), counts for nothing. */
const PRICE_SPAN = 0.75;
/** Past this distance, nearness counts for nothing. */
const NEAR_MILES = 12;

function miles(
	a: { lat: number; lng: number },
	b: { lat: number; lng: number },
): number {
	const x = (a.lng - b.lng) * 57.2;
	const y = (a.lat - b.lat) * 69;
	return Math.sqrt(x * x + y * y);
}

/** How alike two neighbourhoods are, 0 and up; the buyer's taste comes on top. */
export function likeness(here: ItemFeatures, other: ItemFeatures): number {
	let s = 0;
	if (here.price !== undefined && other.price !== undefined) {
		const gap = Math.abs(Math.log(other.price / here.price));
		s += 2 * (1 - Math.min(gap, PRICE_SPAN) / PRICE_SPAN);
	}
	s += 0.8 * other.tags.filter((t) => here.tags.includes(t)).length;
	if (here.point && other.point) {
		s += Math.max(0, 1 - miles(here.point, other.point) / NEAR_MILES);
	}
	return s;
}

export function alsoLike(input: {
	/** This page's neighbourhood, by its id; its point when it is not in `pool`. */
	hereId: string;
	herePoint?: { lat: number; lng: number } | undefined;
	pool: {
		communities: readonly CommunityCardV3[];
		geoUnits: Parameters<typeof scoreContext>[1]["geoUnits"];
	};
	signals: SignalState;
	/** How many to return, best first. */
	limit?: number;
}): CommunityCardV3[] {
	const { pool, signals } = input;
	const card = pool.communities.find((c) => c.id === input.hereId);
	// A neighbourhood with no film is not in the pool: only where it is helps.
	const here: ItemFeatures = card
		? communityFeatures(card)
		: {
				id: input.hereId,
				kind: "community",
				...(input.herePoint ? { point: input.herePoint } : {}),
				tags: [],
			};
	const ctx = scoreContext(signals, pool);
	return (
		pool.communities
			.filter((c) => c.id !== input.hereId && c.heroUrl !== "")
			.map((c) => {
				const f = communityFeatures(c);
				// The buyer's taste orders near-equals; it cannot outvote likeness.
				return { c, s: likeness(here, f) + scoreItem(f, ctx).total / 50 };
			})
			.sort((a, b) => b.s - a.s)
			.slice(0, input.limit ?? RANKED)
			.map((x) => x.c)
			// Of the most alike, those with homes for sale first (`for-sale.ts`).
			.sort((a, b) => Number(hasHomes(b)) - Number(hasHomes(a)))
	);
}

/** How many the card shows at once. */
export const BATCH = 3;

/**
 * The `n`th three of `items` for "Show others": three at a time, round to the
 * start again, so every press shows three and none is skipped.
 */
export function batchOf<T>(items: readonly T[], n: number): T[] {
	if (items.length <= BATCH) return [...items];
	const start = (n * BATCH) % items.length;
	return Array.from(
		{ length: BATCH },
		(_, i) => items[(start + i) % items.length] as T,
	);
}
