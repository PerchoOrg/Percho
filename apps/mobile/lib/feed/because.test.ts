import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { type NamedLike, becauseLine, namedLikes } from "./because";
import type {
	AreaCardV3,
	CommunityCardV3,
	ListingCardV3,
	TradeoffCardV3,
} from "./card-types";
import { TRADEOFFS } from "./content";
import { parsePoolResponse } from "./pool-dto";
import { EMPTY_SIGNALS, applySwipe } from "./signals";

const pool = parsePoolResponse(
	JSON.parse(
		readFileSync(join(__dirname, "fixtures/live-pool-2026-11-29.json"), "utf8"),
	),
).pool;
const place = (name: string) =>
	pool.communities.find((c) => c.name === name) as CommunityCardV3;
const cityCard = (slug: string): AreaCardV3 => {
	const unit = pool.geoUnits.find((u) => u.id === `city:${slug}`);
	if (!unit) throw new Error(slug);
	return { kind: "area", id: `area-${unit.id}`, unit };
};
const windward = place("Windward");
const ashley = place("Ashley Crossing"); // Alpharetta too
const likeOf = (c: CommunityCardV3): NamedLike => ({ id: c.id, name: c.name });

describe("becauseLine", () => {
	it("says nothing to a buyer who has liked and answered nothing", () => {
		for (const c of pool.communities) {
			expect(becauseLine(c, EMPTY_SIGNALS, pool, [])).toBeUndefined();
		}
	});

	it("never names the card itself", () => {
		const s = applySwipe(EMPTY_SIGNALS, windward, "right");
		expect(becauseLine(windward, s, pool, [likeOf(windward)])).toBeUndefined();
	});

	it("names a liked neighbourhood on a place in its city", () => {
		const s = applySwipe(EMPTY_SIGNALS, windward, "right");
		expect(becauseLine(ashley, s, pool, [likeOf(windward)])).toBe(
			"Because you liked Windward",
		);
		expect(
			becauseLine(cityCard("alpharetta-ga"), s, pool, [likeOf(windward)]),
		).toBe("Because you liked Windward");
	});

	it("names a liked city on its neighbourhoods", () => {
		const alpharetta = cityCard("alpharetta-ga");
		const s = applySwipe(EMPTY_SIGNALS, alpharetta, "right");
		expect(
			becauseLine(ashley, s, pool, [{ id: alpharetta.id, name: "Alpharetta" }]),
		).toBe("Because you liked Alpharetta");
	});

	it("names a liked place on one like it in another city, and not on one unlike it", () => {
		const s = applySwipe(EMPTY_SIGNALS, windward, "right");
		const likes = [likeOf(windward)];
		// Windermere: Cumming, $810K vs $910K (within 15%), quiet and walkable.
		expect(becauseLine(place("Windermere"), s, pool, likes)).toBe(
			"Because you liked Windward",
		);
		// Cardinal Lake Estates: Duluth, $430K — nothing like it.
		expect(
			becauseLine(place("Cardinal Lake Estates"), s, pool, likes),
		).toBeUndefined();
	});

	it("names the home's own liked neighbourhood first", () => {
		const s = applySwipe(EMPTY_SIGNALS, windward, "right");
		const home: ListingCardV3 = {
			kind: "listing",
			id: "h1",
			slug: "h1",
			address: "1 Test St",
			priceLabel: "$900K",
			bedBathSqft: "4 bd",
			heroUrl: windward.heroUrl,
			communityId: windward.slug,
			communityName: "Windward",
			price: 900_000,
		};
		expect(becauseLine(home, s, pool, [likeOf(windward)])).toBe(
			"Because you liked Windward",
		);
	});

	it("names an answer when no like explains the card", () => {
		const club = TRADEOFFS.find((q) => q.id === "to-club") as TradeoffCardV3;
		const s = applySwipe(EMPTY_SIGNALS, club, "left");
		expect(becauseLine(place("Sugarloaf Country Club"), s, pool, [])).toBe(
			"Because you chose Golf, pool and tennis",
		);
		expect(becauseLine(place("Harvest Park"), s, pool, [])).toBeUndefined();
	});

	it("says a budget plainly", () => {
		const budget = TRADEOFFS.find(
			(q) => q.id === "to-budget",
		) as TradeoffCardV3;
		const dealt = {
			...budget,
			left: {
				...budget.left,
				label: "Around $675K",
				place: { field: "priceNear" as const, value: 675_000 },
			},
		};
		const s = applySwipe(EMPTY_SIGNALS, dealt, "left");
		expect(becauseLine(place("Ward's Crossing"), s, pool, [])).toBe(
			"Around your budget",
		);
	});

	it("reads names from RECENT, hearts only, newest first", () => {
		expect(
			namedLikes([
				{ id: "a", verdict: "right", title: "A" },
				{ id: "b", verdict: "left", title: "B" },
				{ id: "c", verdict: "right", title: "C" },
			]),
		).toEqual([
			{ id: "a", name: "A" },
			{ id: "c", name: "C" },
		]);
	});
});
