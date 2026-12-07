/**
 * The opening questions (phase759) against the live pool of 2026-12-07 —
 * what each answer about the move changes in the deck, and what each answer
 * about how to live asks of a place.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type {
	CommunityCardV3,
	FeedCardV3,
	ListingCardV3,
	TradeoffCardV3,
} from "./card-types";
import { TRADEOFFS } from "./content";
import {
	generateFeed,
	isQuestionPosition,
	recomposeTail,
} from "./generate-feed";
import {
	OPENERS,
	conditionsOf,
	openingPath,
	openingProgress,
	standingOf,
	strengthOf,
} from "./opening";
import { communityFeatures, profileOf, tasteOf } from "./place-score";
import { parsePoolResponse } from "./pool-dto";
import {
	EMPTY_SIGNALS,
	type SignalState,
	applyOption,
	applySwipe,
} from "./signals";

const pool = parsePoolResponse(
	JSON.parse(
		readFileSync(join(__dirname, "fixtures/live-pool-2026-12-07.json"), "utf8"),
	),
).pool;

const question = (id: string): TradeoffCardV3 => {
	const q = TRADEOFFS.find((t) => t.id === id);
	if (!q) throw new Error(`no question ${id}`);
	return q;
};

/** Answers given by id: an option's id for a list question, a side for doors. */
function said(picks: Record<string, string>): SignalState {
	let s = EMPTY_SIGNALS;
	for (const [id, pick] of Object.entries(picks)) {
		const q = question(id);
		s =
			pick === "left" || pick === "right"
				? applySwipe(s, q, pick)
				: // "Which area" names its cities when dealt: the option is the unit.
					applyOption(
						s,
						{
							...q,
							options: [...(q.options ?? []), { id: pick, label: pick }],
						},
						pick,
					);
	}
	return s;
}

function deal(
	signals: SignalState,
	count = 26,
	homes?: readonly ListingCardV3[],
): readonly FeedCardV3[] {
	return generateFeed({
		stage: 4,
		signals,
		pool,
		seenIds: [],
		count,
		listings: false,
		...(homes ? { homes } : {}),
	}).cards;
}

const ids = (cards: readonly FeedCardV3[]) => cards.map((c) => c.id);
const places = (cards: readonly FeedCardV3[]) =>
	cards.filter((c): c is CommunityCardV3 => c.kind === "community");

describe("the bank's opening questions", () => {
	it("are eight in two parts, none needing a place name to answer", () => {
		expect(OPENERS.map((q) => [q.id, q.part])).toEqual([
			["q-why", "move"],
			["q-stage", "move"],
			["q-near", "move"],
			["q-area", "move"],
			["q-budget", "live"],
			["to-home-kind", "live"],
			["q-schools", "live"],
			["to-quiet-vs-walkable", "live"],
			["to-trees-vs-new-streets", "live"],
		]);
		// The side of town names highways: a trade-off now.
		expect(question("to-side").first).toBeUndefined();
		// The two-figure budget is kept for its answers and never asked.
		expect(question("to-budget").retired).toBe(true);
	});

	it("asks a newcomer where they need to be near, and a local which city", () => {
		const path = (s: SignalState) => openingPath(s.answers).map((q) => q.id);
		expect(path(EMPTY_SIGNALS)).toHaveLength(8);
		expect(path(EMPTY_SIGNALS)).toContain("q-near");
		expect(path(said({ "q-why": "moving" }))).toContain("q-near");
		expect(path(said({ "q-why": "local" }))).toContain("q-area");
		expect(path(said({ "q-why": "local" }))).not.toContain("q-near");
		// Someone only looking is not asked how far along, or where.
		expect(path(said({ "q-why": "looking" }))).toEqual([
			"q-why",
			"q-budget",
			"to-home-kind",
			"q-schools",
			"to-quiet-vs-walkable",
			"to-trees-vs-new-streets",
		]);
	});

	it("counts a card's place among them by the answers given", () => {
		const s = said({ "q-why": "moving", "q-stage": "choosing" });
		const p = openingProgress("q-near", s.answers);
		expect(p.number).toBe(3);
		expect(p.steps).toHaveLength(8);
		expect(
			p.steps.map((x) => (x.done ? "on" : x.here ? "here" : "off")),
		).toEqual(["on", "on", "here", "off", "off", "off", "off", "off"]);
	});
});

describe("where the deck asks", () => {
	it("the first three cards, then every other to the 13th, then one in four", () => {
		const at = Array.from({ length: 24 }, (_, i) => i).filter(
			isQuestionPosition,
		);
		expect(at).toEqual([0, 1, 2, 4, 6, 8, 10, 12, 14, 18, 22]);
	});

	it("opens on the move, then asks how to live between films", () => {
		const cards = deal(EMPTY_SIGNALS, 14);
		expect(ids(cards).slice(0, 3)).toEqual(["q-why", "q-stage", "q-near"]);
		expect(cards[3]?.kind).toBe("community");
		expect([4, 6, 8, 10, 12].map((i) => cards[i]?.id)).toEqual([
			"q-budget",
			"to-home-kind",
			"q-schools",
			"to-quiet-vs-walkable",
			"to-trees-vs-new-streets",
		]);
		// A film between every two.
		for (const i of [5, 7, 9, 11, 13])
			expect(cards[i]?.kind).not.toBe("tradeoff");
		cards.forEach((c, i) => {
			if (c.kind === "tradeoff") expect(isQuestionPosition(i)).toBe(true);
		});
	});

	it("deals a door question with pictures on both doors, a list question with its rows", () => {
		const cards = deal(EMPTY_SIGNALS, 14);
		for (const c of cards) {
			if (c.kind !== "tradeoff") continue;
			if (c.options !== undefined) {
				expect(c.options.length, c.id).toBeGreaterThanOrEqual(3);
				continue;
			}
			const l = c.left.photos?.length ?? 0;
			expect(l, c.id).toBeGreaterThanOrEqual(2);
			expect(c.right.photos?.length, c.id).toBe(l);
		}
		expect(cards.find((c) => c.id === "q-budget")).toMatchObject({
			options: [
				{ label: "Under $500K" },
				{ label: "$500K – $750K" },
				{ label: "$750K – $1M" },
				{ label: "$1M – $1.5M" },
				{ label: "Over $1.5M" },
			],
		});
	});

	it("names the cities with the most filmed places for a local", () => {
		const area = deal(said({ "q-why": "local" }), 3).find(
			(c): c is TradeoffCardV3 => c.id === "q-area",
		);
		expect(area?.options?.map((o) => o.label)).toEqual([
			"Cumming",
			"Suwanee",
			"Alpharetta",
			"Johns Creek",
			"Canton",
			"Not sure yet",
		]);
		expect(area?.options?.[1]).toMatchObject({
			id: "city:suwanee-ga",
			where: { field: "unit", value: "city:suwanee-ga" },
		});
	});

	it("asks a question once answered no more, and a film takes its place", () => {
		const done = said({
			"q-why": "moving",
			"q-stage": "starting",
			"q-near": "any",
		});
		const cards = deal(done, 6);
		expect(cards.slice(0, 3).every((c) => c.kind !== "tradeoff")).toBe(true);
		expect(cards[4]?.id).toBe("q-budget");
	});
});

describe("why the buyer is here", () => {
	it("someone only looking is asked nothing more until they like a place", () => {
		const looking = said({ "q-why": "looking" });
		expect(deal(looking).some((c) => c.kind === "tradeoff")).toBe(false);
		const liked = applySwipe(
			looking,
			pool.communities[0] as CommunityCardV3,
			"right",
		);
		expect(deal(liked).find((c) => c.kind === "tradeoff")?.id).toBe("q-budget");
	});

	it("a newcomer's first two films are cities; a local is dealt none", () => {
		const moving = deal(said({ "q-why": "moving", "q-stage": "starting" }));
		expect([3, 5].map((i) => moving[i]?.kind)).toEqual(["area", "area"]);
		const local = deal(said({ "q-why": "local", "q-stage": "starting" }));
		expect(local.some((c) => c.kind === "area")).toBe(false);
	});

	it("a newcomer near Alpharetta sees the cities and places near it first", () => {
		const s = said({
			"q-why": "moving",
			"q-stage": "choosing",
			"q-near": "alpharetta",
		});
		const cards = deal(s);
		expect(cards.find((c) => c.kind === "area")).toMatchObject({
			unit: { name: "Alpharetta" },
		});
		const [near] = conditionsOf(s.answers);
		const first = places(cards).slice(0, 5);
		expect(first.every((c) => near?.fit(communityFeatures(c)) === true)).toBe(
			true,
		);
	});
});

describe("how far along the buyer is", () => {
	const want = { "q-budget": "to750", "to-home-kind": "left" };

	it("sets how hard an answer acts", () => {
		expect(strengthOf(undefined)).toBe("soft");
		expect(strengthOf(said({ "q-stage": "starting" }).answers)).toBe("soft");
		expect(strengthOf(said({ "q-stage": "choosing" }).answers)).toBe("strong");
		expect(strengthOf(said({ "q-stage": "homes" }).answers)).toBe("strict");
		expect(strengthOf(said({ "q-stage": "ready" }).answers)).toBe("strict");
		// Someone only looking is never narrowed.
		expect(
			strengthOf(said({ "q-why": "looking", "q-stage": "ready" }).answers),
		).toBe("soft");
	});

	/** How many of the places dealt miss nothing the buyer asked. */
	const fits = (s: SignalState, dealt: readonly CommunityCardV3[]) => {
		const conditions = conditionsOf(s.answers);
		return dealt.filter(
			(c) => standingOf(communityFeatures(c), conditions).misses === 0,
		).length;
	};

	it("just starting: the places that fit lead, and others still come", () => {
		const s = said({ "q-why": "local", "q-stage": "starting", ...want });
		const dealt = places(deal(s, 40));
		const n = fits(s, dealt.slice(0, 12));
		expect(n).toBeGreaterThanOrEqual(6);
		expect(n).toBeLessThan(12);
	});

	it("choosing an area: every place that fits comes before any that does not", () => {
		const s = said({ "q-why": "local", "q-stage": "choosing", ...want });
		const conditions = conditionsOf(s.answers);
		const all = pool.communities.filter(
			(c) => standingOf(communityFeatures(c), conditions).misses === 0,
		).length;
		const dealt = places(deal(s, 60));
		expect(fits(s, dealt.slice(0, all))).toBe(all);
		// Nothing is taken out.
		expect(new Set(ids(places(deal(s, 140)))).size).toBe(
			pool.communities.length,
		);
	});

	it("looking at homes: a place over the budget, or of the wrong kind, is not dealt", () => {
		const s = said({ "q-why": "local", "q-stage": "homes", ...want });
		const conditions = conditionsOf(s.answers);
		const dealt = places(deal(s, 140));
		expect(dealt.length).toBeGreaterThan(0);
		for (const c of dealt) {
			expect(standingOf(communityFeatures(c), conditions).out, c.name).toBe(
				false,
			);
		}
		expect(new Set(ids(dealt)).size).toBeLessThan(pool.communities.length);
	});

	it("keeps the whole catalogue when the conditions would leave a handful", () => {
		// Over $1.5M and a townhome: no such place here.
		const s = said({
			"q-stage": "ready",
			"q-budget": "over1500",
			"to-home-kind": "right",
		});
		expect(new Set(ids(places(deal(s, 140)))).size).toBe(
			pool.communities.length,
		);
	});

	it("deals a home from a place still in the deck to a buyer looking at homes", () => {
		const place = pool.communities.find((c) => c.slug === "hillbrooke");
		if (!place) throw new Error("no Hillbrooke in the fixture");
		const home = {
			kind: "listing",
			id: "home-1",
			communityId: place.slug,
		} as ListingCardV3;
		const looking = deal(said({ "q-stage": "homes" }), 26, [home]);
		expect(looking.findIndex((c) => c.id === "home-1")).toBeGreaterThan(-1);
		looking.forEach((c, i) => {
			if (c.kind === "listing") expect(isQuestionPosition(i)).toBe(false);
		});
		// Not to one who is choosing an area, and not from a place thumbed down.
		expect(
			ids(deal(said({ "q-stage": "choosing" }), 26, [home])),
		).not.toContain("home-1");
		const down = applySwipe(said({ "q-stage": "homes" }), place, "left");
		expect(ids(deal(down, 26, [home]))).not.toContain("home-1");
	});
});

describe("what an answer asks of a place", () => {
	const of = (slug: string) => {
		const c = pool.communities.find((x) => x.slug === slug);
		if (!c) throw new Error(`no ${slug}`);
		return communityFeatures(c);
	};

	it("the questions about the move, and a door that narrows nothing, state none", () => {
		expect(
			conditionsOf(
				said({
					"q-why": "moving",
					"q-stage": "choosing",
					"q-near": "any",
					"q-schools": "right",
				}).answers,
			),
		).toEqual([]);
	});

	it("a price band, the kind of home and top schools are conditions; the first two are strict", () => {
		const c = conditionsOf(
			said({ "q-budget": "to750", "to-home-kind": "left", "q-schools": "left" })
				.answers,
		);
		expect(c.map((x) => x.strict)).toEqual([true, true, false]);
		// White Columns: $1.2M, houses, A+.
		const wc = of("white-columns");
		expect(c.map((x) => x.fit(wc))).toEqual([false, true, true]);
		expect(standingOf(wc, c)).toEqual({ misses: 1, out: true });
	});

	it("a place with no figure half-misses, and is never taken out for it", () => {
		const bare = { ...of("white-columns"), homeKinds: undefined };
		const c = conditionsOf(said({ "to-home-kind": "right" }).answers);
		expect(standingOf(bare, c)).toEqual({ misses: 0.5, out: false });
	});

	it("an answer to the two-figure budget still counts, around its figure", () => {
		const c = conditionsOf([
			{ axis: "budget", cardId: "to-budget", chose: "left", value: 1_200_000 },
		]);
		expect(c).toHaveLength(1);
		expect(c[0]?.fit(of("white-columns"))).toBe(true);
	});
});

describe("an answer, as it is kept and read", () => {
	it("a row tapped is kept by its id and its words, and replaces an earlier one", () => {
		const q = question("q-why");
		const once = applyOption(EMPTY_SIGNALS, q, "moving", 10);
		expect(once.answers).toEqual([
			{
				axis: "why",
				cardId: "q-why",
				chose: "left",
				option: "moving",
				said: "I’m moving to Atlanta",
				at: 10,
			},
		]);
		expect(once.tradeoffCount).toBe(1);
		expect(applyOption(once, q, "local").answers).toHaveLength(1);
		// Not an option of the card: nothing is recorded.
		expect(applyOption(EMPTY_SIGNALS, q, "nope")).toBe(EMPTY_SIGNALS);
	});

	it("a price band places the price at its middle; the rest say nothing to the score", () => {
		const s = said({
			"q-why": "moving",
			"q-stage": "choosing",
			"q-near": "alpharetta",
			"q-budget": "to750",
			"q-schools": "right",
		});
		expect(profileOf(s).answers).toEqual([
			{
				chosen: { place: { field: "priceNear", value: 612_372 } },
				value: 612_372,
			},
		]);
		expect(
			Math.exp(tasteOf(s, pool.communities).price?.centre ?? 0),
		).toBeCloseTo(612_372, -1);
	});

	it("just looking, answered on the deck's first card, takes the next two questions away", () => {
		const cold = generateFeed({
			stage: 4,
			signals: EMPTY_SIGNALS,
			pool,
			seenIds: [],
			count: 12,
			listings: false,
		});
		expect(ids(cold.cards).slice(0, 3)).toEqual(["q-why", "q-stage", "q-near"]);
		// The feed deals again from the very next card (`OPENING_HOLD`).
		const next = recomposeTail(cold.cards, 1, {
			stage: 4,
			signals: said({ "q-why": "looking" }),
			pool,
			seenIds: [],
			listings: false,
			rotateEnd: cold.nextRotate,
		});
		expect(next[0]).toBe(cold.cards[0]);
		expect(next).toHaveLength(12);
		expect(next.slice(1).some((c) => c.kind === "tradeoff")).toBe(false);
	});

	it("a local, answered there, is asked the city in place of near where", () => {
		const cold = generateFeed({
			stage: 4,
			signals: EMPTY_SIGNALS,
			pool,
			seenIds: [],
			count: 12,
			listings: false,
		});
		const next = recomposeTail(cold.cards, 1, {
			stage: 4,
			signals: said({ "q-why": "local" }),
			pool,
			seenIds: [],
			listings: false,
			rotateEnd: cold.nextRotate,
		});
		expect(ids(next).slice(0, 3)).toEqual(["q-why", "q-stage", "q-area"]);
	});
});
