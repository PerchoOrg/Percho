/**
 * The opening questions (phase759; reworded phase763; two since phase786)
 * against the live pool
 * of 2026-12-07 — what the answers about the person change in the deck, and
 * what each answer about the place asks of it.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { NO_FILTERS } from "@percho/shared/finder";
import { describe, expect, it } from "vitest";
import type {
	CommunityCardV3,
	FeedCardV3,
	ListingCardV3,
	TradeoffCardV3,
} from "./card-types";
import { OPTIONS_MAX, TRADEOFFS } from "./content";
import {
	OPENING_AT,
	generateFeed,
	isQuestionPosition,
	recomposeTail,
} from "./generate-feed";
import {
	OPENERS,
	asks,
	asksTradeoff,
	conditionsOf,
	isAskedOf,
	openingPath,
	standingOf,
	strengthOf,
	whyOf,
	withoutBuyerQuestions,
} from "./opening";
import { communityFeatures, profileOf, tasteOf } from "./place-score";
import { parsePoolResponse } from "./pool-dto";
import { NO_SEARCH } from "./search-signals";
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
	 * Owner, 2026-12-07: 「你住在亚特兰大吗 想住在哪一带附近 这些没必要 …」, and
	 * 「可以」 to how far along with them (phase786). phase773 had five.
	 */
	it("are three — why, a buyer's budget, an agent's market; the rest are trade-offs or retired", () => {
		expect(OPENERS.map((q) => [q.id, q.part])).toEqual([
			["q-why", "move"],
			["q-budget", "live"],
			["q-agent-area", "live"],
		]);
		// Kept for the answers they have and never asked.
		for (const id of ["to-budget", "q-live", "q-near", "q-area", "q-stage"]) {
			expect(question(id).retired, id).toBe(true);
			expect(question(id).first, id).toBeUndefined();
		}
		// Trade-offs, dealt between films (phase968's six).
		for (const id of [
			"to-saturday",
			"to-drive",
			"to-schools",
			"to-home-kind",
			"to-trees-vs-new-streets",
			"to-gate",
		]) {
			expect(question(id).first, id).toBeUndefined();
			expect(question(id).retired, id).toBeUndefined();
		}
		// Folded into those, and kept for the answers they have (phase968).
		for (const id of [
			"q-schools",
			"to-quiet-vs-walkable",
			"to-side",
			"to-club",
			"to-outside-the-gate",
			"to-highway",
			"to-closer-vs-more",
		]) {
			expect(question(id).retired, id).toBe(true);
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
	it("asks only a buyer about the budget", () => {
		const path = (s: SignalState) => openingPath(s.answers).map((q) => q.id);
		// Not said yet: why, and nothing after it until they say (phase1514) —
		// a question card passed by is not followed by another.
		expect(path(EMPTY_SIGNALS)).toEqual(["q-why"]);
		expect(path(said({ "q-why": "buying" }))).toEqual(["q-why", "q-budget"]);
		// A renter: not the budget — every price on file is a sale price.
		expect(path(said({ "q-why": "renting" }))).toEqual(["q-why"]);
		// Someone exploring: trade-offs after a like (`asks`).
		expect(path(said({ "q-why": "exploring" }))).toEqual(["q-why"]);
		// An agent: their market, not why (phase1081).
		expect(path(said({ "q-why": "agent" }))).toEqual(["q-agent-area"]);
		expect(
			openingPath(EMPTY_SIGNALS.answers, undefined, true).map((q) => q.id),
		).toEqual(["q-agent-area"]);
		expect(asks(said({ "q-why": "agent" }).answers)).toBe("never");
		expect(asks(said({ "q-why": "exploring" }).answers)).toBe("after-like");
		expect(asks(said({ "q-why": "renting" }).answers)).toBe("always");
	});

	/** A Price chosen in Search is the budget said (`settledBySearch`). */
	it("leaves out the budget that Search already has", () => {
		expect(
			openingPath(
				said({ "q-why": "buying" }).answers,
				new Set(["q-budget"]),
			).map((q) => q.id),
		).toEqual(["q-why"]);
	});

	it("reads phase759's answers: looking was exploring; moving and local said nothing of buying", () => {
		const was = (option: string) => [
			{ axis: "why", cardId: "q-why", chose: "left" as const, option },
		];
		expect(whyOf(was("looking"))).toBe("exploring");
		expect(whyOf(was("moving"))).toBeUndefined();
		expect(whyOf(was("local"))).toBeUndefined();
	});
});

describe("where the deck asks", () => {
	/**
	 * Owner, 2026-12-29 (phase1514, `/demos/content-first-v1`): a visit opens
	 * on a film; why comes after the third, a buyer's budget one film later.
	 * From phase1083 (2026-12-20) the first two cards asked, and until then
	 * (phase989, 「全部」) the first eight.
	 */
	it("the fourth and sixth cards, then one in four from the eleventh", () => {
		const at = Array.from({ length: 24 }, (_, i) => i).filter(
			isQuestionPosition,
		);
		expect(OPENING_AT).toEqual([3, 5]);
		expect(at).toEqual([3, 5, 10, 14, 18, 22]);
	});

	it("opens on three films, then why, then films with a trade-off every fourth card", () => {
		const cards = deal(EMPTY_SIGNALS, 26);
		expect(cards.slice(0, 3).some((c) => c.kind === "tradeoff")).toBe(false);
		expect(cards[3]?.id).toBe("q-why");
		// Not said: no budget, and a film in its place.
		expect(ids(cards)).not.toContain("q-budget");
		const asked = cards.flatMap((c, i) =>
			i > 3 && c.kind === "tradeoff" ? [i] : [],
		);
		expect(asked.slice(0, 3)).toEqual([10, 14, 18]);
		for (const i of asked) {
			const c = cards[i];
			expect(c?.kind === "tradeoff" && c.first, c?.id).toBeUndefined();
		}
	});

	it("asks a buyer who has not said their budget in the opening's first place", () => {
		// A later visit; one film after why on the visit that answers it
		// ("buying, answered on its card", below).
		const cards = deal(said({ "q-why": "buying" }), 12);
		expect(cards.slice(0, 3).some((c) => c.kind === "tradeoff")).toBe(false);
		expect(cards[3]?.id).toBe("q-budget");
		expect(cards[5]?.kind).not.toBe("tradeoff");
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

	/** Owner: 「你住在亚特兰大吗 想住在哪一带附近 这些没必要」. */
	it("never asks whether they live here, near where, which part or how far along", () => {
		for (const s of [
			EMPTY_SIGNALS,
			said({ "q-why": "buying" }),
			said({ "q-why": "renting" }),
		]) {
			const asked = ids(deal(s, 40));
			for (const id of ["q-live", "q-near", "q-area", "q-stage"]) {
				expect(asked, id).not.toContain(id);
			}
		}
	});

	it("asks a question once answered no more, and a film takes its place", () => {
		const done = said({ "q-why": "buying", "q-budget": "to750" });
		const cards = deal(done, 12);
		expect(ids(cards)).not.toContain("q-why");
		expect(ids(cards)).not.toContain("q-budget");
		// A film first; the trade-offs still open wait for their place.
		expect(cards[0]?.kind).not.toBe("tradeoff");
		expect(cards.findIndex((c) => c.kind === "tradeoff")).toBe(10);
	});

	it("does not ask the budget of someone who chose a Price in Search", () => {
		const cards = generateFeed({
			stage: 4,
			signals: said({ "q-why": "buying" }),
			pool,
			seenIds: [],
			count: 14,
			listings: false,
			search: { ...NO_SEARCH, filters: { ...NO_FILTERS, price: ["to750"] } },
		}).cards;
		expect(ids(cards)).not.toContain("q-budget");
		// Films where the opening would ask.
		for (const at of OPENING_AT) {
			expect(cards[at]?.kind).not.toBe("tradeoff");
		}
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

	it("an agent is asked where their clients buy, and nothing more, whatever they like", () => {
		const agent = applySwipe(
			said({ "q-why": "agent" }),
			pool.communities[0] as CommunityCardV3,
			"right",
		);
		expect(ids(deal(agent).filter((c) => c.kind === "tradeoff"))).toEqual([
			"q-agent-area",
		]);
	});

	/**
	 * Owner, 2026-12-08: 「第一个问题也问这个 重复了」 — sign-in asked already;
	 * 2026-12-20: their market instead (「经纪人不问价位」, phase1081).
	 */
	it("an agent's account is asked only where their clients buy, first", () => {
		expect(deal(EMPTY_SIGNALS)[3]?.id).toBe("q-why");
		const deck = (signals: SignalState) =>
			generateFeed({
				stage: 4,
				signals,
				pool,
				seenIds: [],
				count: 26,
				listings: false,
				agent: true,
			}).cards;
		const cards = deck(EMPTY_SIGNALS);
		expect(cards.length).toBe(26);
		expect(cards[3]?.id).toBe("q-agent-area");
		expect(ids(cards.filter((c) => c.kind === "tradeoff"))).toEqual([
			"q-agent-area",
		]);
		// Answered: asked nothing more, and their part of the metro comes first.
		const north = deck(said({ "q-agent-area": "north" }));
		expect(north.some((c) => c.kind === "tradeoff")).toBe(false);
		expect(
			conditionsOf(said({ "q-agent-area": "north" }).answers),
		).toHaveLength(1);
	});

	/** Owner, 2026-12-20: 「租房也问新旧」「经纪人不问价位」. */
	it("asks each kind of person their own trade-offs", () => {
		const SIX = [
			"to-trees-vs-new-streets",
			"to-home-kind",
			"to-gate",
			"to-saturday",
			"to-drive",
			"to-schools",
		];
		const of = (s: SignalState, agent = false) =>
			SIX.filter((id) => asksTradeoff(s.answers, agent, id));
		expect(of(EMPTY_SIGNALS)).toEqual(SIX);
		expect(of(said({ "q-why": "buying" }))).toEqual(SIX);
		expect(of(said({ "q-why": "renting" }))).toEqual(
			SIX.filter((id) => id !== "to-gate"),
		);
		expect(of(said({ "q-why": "exploring" }))).toEqual([
			"to-trees-vs-new-streets",
			"to-saturday",
		]);
		expect(of(said({ "q-why": "agent" }))).toEqual([]);
		expect(of(EMPTY_SIGNALS, true)).toEqual([]);
		// What a renter is dealt: never gated-or-fees.
		expect(ids(deal(said({ "q-why": "renting" })))).not.toContain("to-gate");
		// My picks: each person's own.
		const picks = (s: SignalState, agent = false) =>
			TRADEOFFS.filter(
				(q) =>
					q.look !== undefined && !q.retired && isAskedOf(q, s.answers, agent),
			).map((q) => q.id);
		expect(picks(EMPTY_SIGNALS, true)).toEqual(["q-agent-area"]);
		expect(picks(said({ "q-why": "exploring" })).sort()).toEqual([
			"q-why",
			"to-saturday",
			"to-trees-vs-new-streets",
		]);
	});

	it("a renter is asked no budget: films, and the trade-offs between them", () => {
		const cards = deal(said({ "q-why": "renting" }));
		// why is said: the deck opens on a film.
		expect(cards[0]?.kind).not.toBe("tradeoff");
		const first = cards.find((c) => c.kind === "tradeoff");
		expect(first?.kind === "tradeoff" && first.first).toBeUndefined();
		expect(ids(cards)).not.toContain("q-budget");
		expect(strengthOf(said({ "q-why": "renting" }).answers)).toBe("soft");
	});

	/** No longer by whether they live here (phase786): every deck has them. */
	it("deals the city films to everyone, whatever an old answer said", () => {
		for (const s of [
			said({ "q-why": "buying" }),
			said({ "q-why": "buying", "q-live": "yes" }),
		]) {
			expect(deal(s).some((c) => c.kind === "area")).toBe(true);
		}
	});
});

describe("how hard the answers act", () => {
	const want = { "q-budget": "to750" };

	it("a buyer leads; nothing else narrows", () => {
		expect(strengthOf(undefined)).toBe("soft");
		expect(strengthOf(said({ "q-why": "buying" }).answers)).toBe("strong");
		expect(strengthOf(said({ "q-why": "renting" }).answers)).toBe("soft");
		expect(strengthOf(said({ "q-why": "exploring" }).answers)).toBe("soft");
		// How far along, answered before phase786, sets nothing now.
		expect(strengthOf(said({ "q-stage": "ready" }).answers)).toBe("soft");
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
		expect(fits(s, dealt.slice(0, 12))).toBeGreaterThanOrEqual(6);
		// Soft: a place over the budget is not held back to the end.
		expect(fits(s, dealt)).toBeLessThan(dealt.length);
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

	it("takes no place out, whatever was said before phase786", () => {
		const ready = said({ "q-why": "buying", "q-stage": "ready", ...want });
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
		const buying = deal(said({ "q-why": "buying" }), 26, [home]);
		expect(ids(buying)).toContain("home-1");
		buying.forEach((c, i) => {
			if (c.kind === "listing") expect(isQuestionPosition(i)).toBe(false);
		});
		// The first film is a place, not a home.
		expect(buying[1]?.kind).not.toBe("listing");
		expect(ids(deal(said({ "q-why": "renting" }), 26, [home]))).not.toContain(
			"home-1",
		);
		// Not from a place thumbed down.
		const down = applySwipe(said({ "q-why": "buying" }), place, "left");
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

	it("a price band is a condition; a part of Atlanta, retired, no longer is", () => {
		const c = conditionsOf(
			said({ "q-budget": "to750", "q-near": "north" }).answers,
		);
		expect(c).toHaveLength(1);
		// White Columns: $1.2M, in Milton.
		const wc = of("white-columns");
		expect(c[0]?.fit(wc)).toBe(false);
		expect(standingOf(wc, c)).toEqual({ misses: 1 });
	});

	it("the kind of home, answered as an opener (phase759–767), is a trade-off now: no condition", () => {
		expect(conditionsOf(said({ "to-home-kind": "right" }).answers)).toEqual([]);
	});

	it("a place with no figure half-misses", () => {
		const bare = { ...of("white-columns"), price: undefined };
		const c = conditionsOf(said({ "q-budget": "to750" }).answers);
		expect(standingOf(bare, c)).toEqual({ misses: 0.5 });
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

	const cold = () =>
		generateFeed({
			stage: 4,
			signals: EMPTY_SIGNALS,
			pool,
			seenIds: [],
			count: 12,
			listings: false,
		});

	/** The feed deals again from the very next card (`QUESTION_HOLD`). */
	const afterWhy = (why: string) => {
		const first = cold();
		expect(first.cards[3]?.id).toBe("q-why");
		const next = recomposeTail(first.cards, 4, {
			stage: 4,
			signals: said({ "q-why": why }),
			pool,
			seenIds: [],
			listings: false,
			rotateEnd: first.nextRotate,
		});
		expect(next.slice(0, 4)).toEqual(first.cards.slice(0, 4));
		expect(next).toHaveLength(12);
		return next;
	};

	it("just exploring, answered on its card, is asked nothing after it", () => {
		expect(
			afterWhy("exploring")
				.slice(4)
				.some((c) => c.kind === "tradeoff"),
		).toBe(false);
	});

	it("renting, answered on its card, is not asked the budget", () => {
		expect(ids(afterWhy("renting"))).not.toContain("q-budget");
	});

	it("buying, answered on its card, is asked the budget one film later", () => {
		const next = afterWhy("buying");
		expect(next[4]?.kind).not.toBe("tradeoff");
		expect(next[5]?.id).toBe("q-budget");
		expect(next[6]?.kind).not.toBe("tradeoff");
	});
});

describe("an agent found with a deck already dealt (phase1513)", () => {
	const deck = [
		{ id: "a", kind: "community" },
		{ id: "q-why", kind: "tradeoff" },
		{ id: "q-agent-area", kind: "tradeoff" },
		{ id: "to-gate", kind: "tradeoff" },
		{ id: "b", kind: "city" },
	];

	it("loses a buyer's questions and keeps the agent's own", () => {
		expect(withoutBuyerQuestions(deck, 0).map((c) => c.id)).toEqual([
			"a",
			"q-agent-area",
			"b",
		]);
	});

	it("leaves what was already gone past", () => {
		expect(withoutBuyerQuestions(deck, 2).map((c) => c.id)).toEqual([
			"a",
			"q-why",
			"q-agent-area",
			"b",
		]);
	});

	it("keeps the agent's question where the deck asks it, after the third film", () => {
		const { cards } = generateFeed({
			stage: 4,
			signals: EMPTY_SIGNALS,
			pool,
			seenIds: [],
			count: 26,
			listings: false,
			agent: true,
		});
		expect(withoutBuyerQuestions(cards, 0)[3]?.id).toBe("q-agent-area");
	});
});
