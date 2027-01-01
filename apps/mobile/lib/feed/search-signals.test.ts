/**
 * What the Search tab says to the feed (phase786) — against the live pool of
 * 2026-12-07.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { NO_FILTERS } from "@percho/shared/finder";
import type { LiveHome } from "@percho/shared/finder-homes";
import { describe, expect, it } from "vitest";
import type { CommunityCardV3, FeedCardV3 } from "./card-types";
import { TRADEOFFS } from "./content";
import { generateFeed } from "./generate-feed";
import { parsePoolResponse } from "./pool-dto";
import {
	NO_SEARCH,
	type SearchSignals,
	searchMisses,
	searchNarrows,
	searchedLift,
	settledBySearch,
} from "./search-signals";
import { EMPTY_SIGNALS, applyOption } from "./signals";

const pool = parsePoolResponse(
	JSON.parse(
		readFileSync(join(__dirname, "fixtures/live-pool-2026-12-07.json"), "utf8"),
	),
).pool;

const why = TRADEOFFS.find((t) => t.id === "q-why");
if (!why) throw new Error("no q-why");
/** Someone who said they are just exploring: no budget question in the way. */
const exploring = applyOption(EMPTY_SIGNALS, why, "exploring");
/** A renter: asked whether a house or a townhome, and of schools (phase1081). */
const renting = applyOption(EMPTY_SIGNALS, why, "renting");

function deal(search: SearchSignals, count = 30): readonly FeedCardV3[] {
	return generateFeed({
		stage: 4,
		signals: exploring,
		pool,
		seenIds: [],
		count,
		listings: false,
		search,
	}).cards;
}

const places = (cards: readonly FeedCardV3[]) =>
	cards.filter((c): c is CommunityCardV3 => c.kind === "community");

/** The city with the most filmed places, and how many. */
const [city, inCity] = (() => {
	const n = new Map<string, number>();
	for (const c of pool.communities) n.set(c.city, (n.get(c.city) ?? 0) + 1);
	const top = [...n].sort((a, b) => b[1] - a[1])[0];
	if (!top) throw new Error("empty pool");
	return top;
})();

describe("the finder's conditions", () => {
	const where: SearchSignals = {
		...NO_SEARCH,
		filters: { ...NO_FILTERS, where: [city] },
	};

	it("narrow nothing until something is chosen", () => {
		expect(searchNarrows(NO_SEARCH)).toBe(false);
		expect(searchNarrows(undefined)).toBe(false);
		expect(searchNarrows(where)).toBe(true);
		expect(searchNarrows({ ...NO_SEARCH, kind: "golf" })).toBe(true);
	});

	const missesOf = (search: SearchSignals) =>
		searchMisses(pool.communities, search, () => undefined);

	it("count a miss as the Search tab does", () => {
		const there = missesOf(where);
		const anywhere = missesOf(NO_SEARCH);
		for (const c of pool.communities) {
			expect(there(c), c.name).toBe(c.city === city ? 0 : 1);
			expect(anywhere(c)).toBe(0);
		}
	});

	it("are asked of the homes for sale once the phone has them", () => {
		const [fits, dear, none, unknown] = pool.communities;
		if (!fits || !dear || !none || !unknown) throw new Error("short pool");
		const home = (price: number, beds: number): LiveHome => ({
			price,
			beds,
			baths: 3,
			sqft: 2500,
			acres: 0.3,
			built: 2005,
			kind: "house",
			hoa: 0,
			traits: 0,
			pending: false,
			high: null,
		});
		const asked: SearchSignals = {
			...NO_SEARCH,
			filters: {
				...NO_FILTERS,
				budget: { min: null, max: 500_000 },
				bedsMin: 4,
			},
			live: new Map([
				[fits.id, { has: [], homes: [home(499_000, 4)] }],
				// One home is in the price and another has the bedrooms: none is both.
				[dear.id, { has: [], homes: [home(450_000, 3), home(900_000, 5)] }],
				[none.id, { has: [], homes: [] }],
			]),
		};
		const miss = missesOf(asked);
		expect(miss(fits)).toBe(0);
		expect(miss(dear)).toBe(1);
		expect(miss(none)).toBe(2);
		// One the phone holds no homes of is read as before.
		const { live: _, ...sold } = asked;
		expect(miss(unknown)).toBe(missesOf(sold)(unknown));
	});

	it("put the places that meet them first, and take none out", () => {
		const dealt = places(deal(where, 60));
		expect(dealt.slice(0, inCity).every((c) => c.city === city)).toBe(true);
		const all = places(deal(where, 160));
		expect(new Set(all.map((c) => c.id)).size).toBe(pool.communities.length);
	});
});

describe("the searches typed", () => {
	const named = pool.communities.find((c) => c.city !== city);
	if (!named) throw new Error("no second city");

	it("lift a community typed by name the most, and its city with it", () => {
		const lift = searchedLift(pool.communities, [named.name.toUpperCase()]);
		expect(lift(named)).toBe(60);
		const neighbour = pool.communities.find(
			(c) => c.city === named.city && c.id !== named.id,
		);
		if (neighbour) expect(lift(neighbour)).toBe(30);
		const elsewhere = pool.communities.find((c) => c.city !== named.city);
		if (elsewhere) expect(lift(elsewhere)).toBe(0);
		// A letter is not a search.
		expect(searchedLift(pool.communities, ["a"])(named)).toBe(0);
	});

	it("bring a community typed into the first cards", () => {
		const cold = places(deal(NO_SEARCH)).map((c) => c.id);
		const typed = places(deal({ ...NO_SEARCH, queries: [named.name] })).map(
			(c) => c.id,
		);
		const at = typed.indexOf(named.id);
		expect(at).toBeGreaterThan(-1);
		expect(at).toBeLessThan(3);
		const was = cold.indexOf(named.id);
		if (was !== -1) expect(at).toBeLessThanOrEqual(was);
	});
});

describe("the questions Search has answered", () => {
	it("are questions the bank has", () => {
		const all = settledBySearch({
			filters: {
				where: [city],
				price: ["to750"],
				kinds: ["townhome"],
				grade: 1,
				minutes: 10,
				amenities: ["gated", "golf"],
				built: ["new"],
				size: ["mid"],
				dues: ["low"],
				budget: { min: 400_000, max: 800_000 },
				commute: { to: "perimeter", max: 45 },
				bedsMin: 4,
				sqftMin: 3000,
				lotMin: 0.5,
				builtSince: 2010,
				duesMax: 200,
				features: ["basement"],
				newHomes: true,
				districts: ["Forsyth County"],
				bathsMin: 3,
				traits: ["new"],
			},
			kind: "golf",
			queries: [],
		});
		for (const id of all) {
			expect(
				TRADEOFFS.some((t) => t.id === id),
				id,
			).toBe(true);
		}
		expect([...all].sort()).toEqual([
			"q-budget",
			"q-schools",
			"to-club",
			"to-drive",
			"to-gate",
			"to-highway",
			"to-hoa",
			"to-home-kind",
			"to-schools",
			"to-side",
			"to-trees-vs-new-streets",
		]);
		expect(settledBySearch(NO_SEARCH).size).toBe(0);
	});

	it("are not asked", () => {
		const liked = {
			...renting,
			likedCommunityIds: [pool.communities[0]?.id ?? ""],
		};
		const ask = (search: SearchSignals) =>
			generateFeed({
				stage: 4,
				signals: liked,
				pool,
				seenIds: [],
				count: 120,
				listings: false,
				search,
			})
				.cards.filter((c) => c.kind === "tradeoff")
				.map((c) => c.id);
		const asked = ask(NO_SEARCH);
		const kinds: SearchSignals = {
			...NO_SEARCH,
			filters: { ...NO_FILTERS, kinds: ["townhome"], grade: 1 },
		};
		const after = ask(kinds);
		expect(after).not.toContain("to-home-kind");
		expect(after).not.toContain("to-schools");
		// Without the conditions, at least one of them is asked.
		expect(asked.includes("to-home-kind") || asked.includes("to-schools")).toBe(
			true,
		);
	});
});
