/**
 * The opening questions (phase759; reworded phase763; five since phase773)
 * against the live pool
 * of 2026-12-07 — what the answers about the person change in the deck, and
 * what each answer about the place asks of it.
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
import { OPTIONS_MAX, TRADEOFFS } from "./content";
import {
	generateFeed,
	isQuestionPosition,
	recomposeTail,
} from "./generate-feed";
import {
	OPENERS,
	asks,
	conditionsOf,
	newHereOf,
	openingPath,
	standingOf,
	strengthOf,
	whyOf,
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
	/**
	 * Owner, 2026-12-07, after phase759's eight: 「改成3个问题 最重要的就行」, then
	 * 「是否住在亚特兰大、进行到哪一步 这两个也要问 剩下的可以放到tradeoff卡里慢慢问」.
	 */
	it("are five, and which part for someone who lives here; the rest are trade-offs", () => {
		expect(OPENERS.map((q) => [q.id, q.part])).toEqual([
			["q-why", "move"],
			["q-live", "move"],
			["q-near", "move"],
			["q-area", "move"],
			["q-stage", "live"],
			["q-budget", "live"],
		]);
		// The two-figure budget is kept for its answers and never asked.
		expect(question("to-budget").retired).toBe(true);
		// Trade-offs, dealt between films; the side of town names highways.
		for (const id of [
			"q-schools",
			"to-home-kind",
			"to-quiet-vs-walkable",
			"to-trees-vs-new-streets",
			"to-side",
		]) {
			expect(question(id).first, id).toBeUndefined();
			expect(question(id).retired, id).toBeUndefined();
		}
	});

	/** Owner, 2026-12-07: 「不要超过4个」. */
	it("a list question has at most four answers", () => {
		for (const q of TRADEOFFS) {
			expect(q.options?.length ?? 0, q.id).toBeLessThanOrEqual(OPTIONS_MAX);
		}
		expect(question("q-why").options?.map((o) => o.label)).toEqual([
			"Buying a home",
			"Renting",
			"I’m an agent",
			"Just exploring",
		]);
		expect(question("q-budget").options?.map((o) => o.label)).toEqual([
			"Under $500K",
			"$500K – $750K",
			"$750K – $1M",
			"Over $1M",
		]);
	});

	/** Owner, 2026-12-07: 「我们不要assume他们都是买房子的人」. */
	it("asks only a buyer about buying", () => {
		const path = (s: SignalState) => openingPath(s.answers).map((q) => q.id);
		const BUYER = ["q-why", "q-live", "q-near", "q-stage", "q-budget"];
		// Not said yet: asked as a buyer would be.
		expect(path(EMPTY_SIGNALS)).toEqual(BUYER);
		expect(path(said({ "q-why": "buying" }))).toEqual(BUYER);
		// A renter: not how far along or the budget — every price on file is a
		// sale price.
		expect(path(said({ "q-why": "renting" }))).toEqual([
			"q-why",
			"q-live",
			"q-near",
		]);
		// Someone exploring: nothing about a move; trade-offs after a like (`asks`).
		expect(path(said({ "q-why": "exploring" }))).toEqual(["q-why"]);
		expect(path(said({ "q-why": "agent" }))).toEqual(["q-why"]);
		expect(asks(said({ "q-why": "agent" }).answers)).toBe("never");
		expect(asks(said({ "q-why": "exploring" }).answers)).toBe("after-like");
		expect(asks(said({ "q-why": "renting" }).answers)).toBe("always");
	});

	it("asks someone new where they need to be near, and someone who lives here which part", () => {
		const path = (s: SignalState) => openingPath(s.answers).map((q) => q.id);
		expect(path(said({ "q-live": "new" }))).toContain("q-near");
		expect(path(said({ "q-live": "yes" }))).toContain("q-area");
		expect(path(said({ "q-live": "yes" }))).not.toContain("q-near");
	});

	it("reads phase759's answers: looking was exploring, moving and local said where from", () => {
		const was = (option: string) => [
			{ axis: "why", cardId: "q-why", chose: "left" as const, option },
		];
		expect(whyOf(was("looking"))).toBe("exploring");
		expect(whyOf(was("moving"))).toBeUndefined();
		expect(newHereOf(was("moving"))).toBe(true);
		expect(newHereOf(was("local"))).toBe(false);
	});
});

describe("where the deck asks", () => {
	it("the first three cards, then every other to the 13th, then one in four", () => {
		const at = Array.from({ length: 24 }, (_, i) => i).filter(
			isQuestionPosition,
		);
		expect(at).toEqual([0, 1, 2, 4, 6, 8, 10, 12, 14, 18, 22]);
	});

	it("opens on why, where from and near where; how far along and the budget between films; then trade-offs", () => {
		const cards = deal(EMPTY_SIGNALS, 14);
		expect(ids(cards).slice(0, 3)).toEqual(["q-why", "q-live", "q-near"]);
		expect(cards[3]?.kind).toBe("community");
		expect([4, 6].map((i) => cards[i]?.id)).toEqual(["q-stage", "q-budget"]);
		for (const i of [5, 7]) expect(cards[i]?.kind).not.toBe("tradeoff");
		const asked = cards.flatMap((c, i) =>
			i > 6 && c.kind === "tradeoff" ? [i] : [],
		);
		// Three places between two questions once the opening is done.
		for (const i of asked) expect(i % 4, `card ${i}`).toBe(2);
		for (const i of asked) {
			const c = cards[i];
			expect(c?.kind === "tradeoff" && c.first, c?.id).toBeUndefined();
		}
		cards.forEach((c, i) => {
			if (c.kind === "tradeoff") expect(isQuestionPosition(i)).toBe(true);
		});
	});

	it("deals a door question with pictures on both doors, a list question with its rows", () => {
		const cards = deal(EMPTY_SIGNALS, 14);
		for (const c of cards) {
			if (c.kind !== "tradeoff") continue;
			if (c.options !== undefined) {
				expect(c.options.length, c.id).toBeGreaterThanOrEqual(2);
				expect(c.options.length, c.id).toBeLessThanOrEqual(OPTIONS_MAX);
				continue;
			}
			const l = c.left.photos?.length ?? 0;
			expect(l, c.id).toBeGreaterThanOrEqual(2);
			expect(c.right.photos?.length, c.id).toBe(l);
		}
	});

	/** Owner, 2026-12-07: 「哪个城市太具体了。你可以说大的范围 比如north atlanta」. */
	it("asks someone who lives here a part of Atlanta, not a city", () => {
		const area = deal(said({ "q-live": "yes" }), 3).find(
			(c): c is TradeoffCardV3 => c.id === "q-area",
		);
		expect(area?.prompt).toBe("Which part of Atlanta?");
		expect(area?.options?.map((o) => [o.label, o.support])).toEqual([
			["North Atlanta", "Cumming · Alpharetta · Johns Creek"],
			["Northeast Atlanta", "Suwanee · Hoschton · Buford"],
			["Northwest Atlanta", "Canton · Kennesaw"],
		]);
		expect(area?.options?.[0]).toMatchObject({
			id: "north",
			where: { field: "region", value: "north" },
		});
	});

	it("asks someone new the same parts, and intown, which is a reach from Midtown", () => {
		const near = deal(EMPTY_SIGNALS, 3).find(
			(c): c is TradeoffCardV3 => c.id === "q-near",
		);
		expect(near?.prompt).toBe("Where do you need to be near?");
		expect(near?.options?.map((o) => [o.label, o.support])).toEqual([
			["Intown Atlanta", "Downtown · Midtown"],
			["North Atlanta", "Cumming · Alpharetta · Johns Creek"],
			["Northeast Atlanta", "Suwanee · Hoschton · Buford"],
			["Northwest Atlanta", "Canton · Kennesaw"],
		]);
		const fits = (pick: string) => {
			const [c] = conditionsOf(said({ "q-near": pick }).answers);
			return pool.communities.filter(
				(p) => c?.fit(communityFeatures(p)) === true,
			).length;
		};
		expect(fits("intown")).toBe(21);
		expect(fits("north")).toBe(30);
		expect(fits("northwest")).toBe(5);
		// Intown leaves both highways open: the side of town may still be asked.
		const intown = said({ "q-why": "buying", "q-near": "intown" });
		expect(ids(deal(intown, 40))).toContain("to-side");
	});

	it("puts the places of the part chosen first, and its side of town is not asked again", () => {
		const s = said({ "q-why": "buying", "q-near": "northeast" });
		const [region] = conditionsOf(s.answers);
		const cards = deal(s, 40);
		const first = places(cards).slice(0, 8);
		expect(first.every((c) => region?.fit(communityFeatures(c)) === true)).toBe(
			true,
		);
		expect(ids(cards)).not.toContain("to-side");
	});

	it("asks a question once answered no more, and a film takes its place", () => {
		const done = said({
			"q-why": "buying",
			"q-live": "new",
			"q-near": "north",
		});
		const cards = deal(done, 6);
		expect(cards.slice(0, 3).every((c) => c.kind !== "tradeoff")).toBe(true);
		expect(cards[4]?.id).toBe("q-stage");
	});
});

describe("why they are here", () => {
	it("someone exploring is asked nothing more until they like a place, and then not about buying", () => {
		const exploring = said({ "q-why": "exploring" });
		expect(deal(exploring).some((c) => c.kind === "tradeoff")).toBe(false);
		const liked = applySwipe(
			exploring,
			pool.communities[0] as CommunityCardV3,
			"right",
		);
		const asked = ids(deal(liked).filter((c) => c.kind === "tradeoff"));
		expect(asked.length).toBeGreaterThan(0);
		for (const id of asked) {
			expect(question(id).first, id).toBeUndefined();
			expect(question(id).retired, id).toBeUndefined();
		}
	});

	it("an agent is asked nothing more, whatever they like", () => {
		const agent = applySwipe(
			said({ "q-why": "agent" }),
			pool.communities[0] as CommunityCardV3,
			"right",
		);
		expect(deal(agent).some((c) => c.kind === "tradeoff")).toBe(false);
	});

	it("a renter is asked no budget and is never narrowed by a stage", () => {
		const renter = said({ "q-why": "renting", "q-live": "new" });
		const cards = deal(renter);
		expect(cards[0]?.id).toBe("q-near");
		expect(cards[1]?.kind).not.toBe("tradeoff");
		const asked = ids(cards.filter((c) => c.kind === "tradeoff"));
		expect(asked).not.toContain("q-budget");
		expect(asked).not.toContain("q-stage");
		expect(
			strengthOf(said({ "q-why": "renting", "q-stage": "ready" }).answers),
		).toBe("soft");
	});

	it("someone new sees two city films first; someone who lives here is dealt none", () => {
		const fresh = deal(said({ "q-why": "buying", "q-live": "new" }));
		expect([3, 5].map((i) => fresh[i]?.kind)).toEqual(["area", "area"]);
		const local = deal(said({ "q-why": "buying", "q-live": "yes" }));
		expect(local.some((c) => c.kind === "area")).toBe(false);
	});

	it("someone new who needs to be north sees the cities and places there first", () => {
		const s = said({
			"q-why": "buying",
			"q-live": "new",
			"q-near": "north",
			"q-stage": "choosing",
		});
		const cards = deal(s);
		const city = cards.find((c) => c.kind === "area");
		expect(
			city?.kind === "area" &&
				["Alpharetta", "Cumming", "Johns Creek"].includes(city.unit.name),
		).toBe(true);
		const [near] = conditionsOf(s.answers);
		const first = places(cards).slice(0, 5);
		expect(first.every((c) => near?.fit(communityFeatures(c)) === true)).toBe(
			true,
		);
	});
});

describe("how hard the answers act", () => {
	const want = { "q-budget": "to750", "q-near": "north" };

	it("a buyer leads; how far along sets how hard", () => {
		expect(strengthOf(undefined)).toBe("soft");
		expect(strengthOf(said({ "q-why": "buying" }).answers)).toBe("strong");
		expect(strengthOf(said({ "q-why": "renting" }).answers)).toBe("soft");
		expect(strengthOf(said({ "q-stage": "starting" }).answers)).toBe("soft");
		expect(strengthOf(said({ "q-stage": "choosing" }).answers)).toBe("strong");
		expect(strengthOf(said({ "q-stage": "homes" }).answers)).toBe("strict");
		expect(strengthOf(said({ "q-stage": "ready" }).answers)).toBe("strict");
		// Someone exploring is never narrowed.
		expect(
			strengthOf(said({ "q-why": "exploring", "q-stage": "ready" }).answers),
		).toBe("soft");
	});

	/** How many of the places dealt miss nothing the buyer asked. */
	const fits = (s: SignalState, dealt: readonly CommunityCardV3[]) => {
		const conditions = conditionsOf(s.answers);
		return dealt.filter(
			(c) => standingOf(communityFeatures(c), conditions).misses === 0,
		).length;
	};

	it("not said why: the places that fit lead, and others still come", () => {
		const s = said(want);
		const dealt = places(deal(s, 40));
		const n = fits(s, dealt.slice(0, 12));
		expect(n).toBeGreaterThanOrEqual(6);
		expect(n).toBeLessThan(12);
	});

	it("buying: every place that fits comes before any that does not", () => {
		const s = said({ "q-why": "buying", ...want });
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

	it("looking at homes: a place over the budget is not dealt", () => {
		const s = said({ "q-stage": "homes", ...want });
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
		// Every band holds eleven places or more; the two-figure budget, kept
		// from before the bands, can ask for a price no place here has.
		const ready = said({ "q-stage": "ready" });
		const s: SignalState = {
			...ready,
			answers: [
				...(ready.answers ?? []),
				{
					axis: "budget",
					cardId: "to-budget",
					chose: "left",
					value: 6_000_000,
				},
			],
		};
		expect(new Set(ids(places(deal(s, 140)))).size).toBe(
			pool.communities.length,
		);
	});

	it("deals a home from a place still in the deck to a buyer", () => {
		const place = pool.communities.find((c) => c.slug === "hillbrooke");
		if (!place) throw new Error("no Hillbrooke in the fixture");
		const home = {
			kind: "listing",
			id: "home-1",
			communityId: place.slug,
		} as ListingCardV3;
		expect(ids(deal(said({ "q-why": "buying" }), 26, [home]))).toContain(
			"home-1",
		);
		expect(ids(deal(said({ "q-why": "renting" }), 26, [home]))).not.toContain(
			"home-1",
		);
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

	it("the questions about the person, and a door that narrows nothing, state none", () => {
		expect(
			conditionsOf(
				said({
					"q-why": "buying",
					"q-live": "new",
					"q-stage": "choosing",
					"q-schools": "right",
				}).answers,
			),
		).toEqual([]);
	});

	it("a price band and a part of Atlanta are conditions; the price band is strict", () => {
		const c = conditionsOf(
			said({ "q-budget": "to750", "q-near": "north" }).answers,
		);
		expect(c.map((x) => x.strict)).toEqual([true, false]);
		// White Columns: $1.2M, in Milton.
		const wc = of("white-columns");
		expect(c.map((x) => x.fit(wc))).toEqual([false, true]);
		expect(standingOf(wc, c)).toEqual({ misses: 1, out: true });
	});

	it("the kind of home, answered as an opener (phase759–767), is a trade-off now: no condition", () => {
		expect(conditionsOf(said({ "to-home-kind": "right" }).answers)).toEqual([]);
	});

	it("a place with no figure half-misses, and is never taken out for it", () => {
		const bare = { ...of("white-columns"), price: undefined };
		const c = conditionsOf(said({ "q-budget": "to750" }).answers);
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
		const once = applyOption(EMPTY_SIGNALS, q, "buying", 10);
		expect(once.answers).toEqual([
			{
				axis: "why",
				cardId: "q-why",
				chose: "left",
				option: "buying",
				said: "Buying a home",
				at: 10,
			},
		]);
		expect(once.tradeoffCount).toBe(1);
		expect(applyOption(once, q, "renting").answers).toHaveLength(1);
		// Not an option of the card: nothing is recorded.
		expect(applyOption(EMPTY_SIGNALS, q, "nope")).toBe(EMPTY_SIGNALS);
	});

	it("a price band places the price at its middle; the rest say nothing to the score", () => {
		const s = said({
			"q-why": "buying",
			"q-live": "new",
			"q-stage": "choosing",
			"q-near": "north",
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

	it("just exploring, answered on the deck's first card, takes the next two questions away", () => {
		const cold = generateFeed({
			stage: 4,
			signals: EMPTY_SIGNALS,
			pool,
			seenIds: [],
			count: 12,
			listings: false,
		});
		expect(ids(cold.cards).slice(0, 3)).toEqual(["q-why", "q-live", "q-near"]);
		// The feed deals again from the very next card (`OPENING_HOLD`).
		const next = recomposeTail(cold.cards, 1, {
			stage: 4,
			signals: said({ "q-why": "exploring" }),
			pool,
			seenIds: [],
			listings: false,
			rotateEnd: cold.nextRotate,
		});
		expect(next[0]).toBe(cold.cards[0]);
		expect(next).toHaveLength(12);
		expect(next.slice(1).some((c) => c.kind === "tradeoff")).toBe(false);
	});

	it("renting, answered on the deck's first card, takes how far along and the budget away", () => {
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
			signals: said({ "q-why": "renting" }),
			pool,
			seenIds: [],
			listings: false,
			rotateEnd: cold.nextRotate,
		});
		expect(ids(next).slice(0, 3)).toEqual(["q-why", "q-live", "q-near"]);
		expect(ids(next)).not.toContain("q-stage");
		expect(ids(next)).not.toContain("q-budget");
	});

	it("someone who lives here, answered on the second card, is asked which part in place of near where", () => {
		const why = said({ "q-why": "buying" });
		const cold = generateFeed({
			stage: 4,
			signals: why,
			pool,
			seenIds: [],
			count: 12,
			rotate: 1,
			listings: false,
		});
		expect(ids(cold.cards).slice(0, 2)).toEqual(["q-live", "q-near"]);
		const next = recomposeTail(cold.cards, 1, {
			stage: 4,
			signals: said({ "q-why": "buying", "q-live": "yes" }),
			pool,
			seenIds: [],
			listings: false,
			rotateEnd: cold.nextRotate,
		});
		expect(ids(next).slice(0, 2)).toEqual(["q-live", "q-area"]);
	});
});
