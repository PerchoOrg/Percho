/**
 * The place score and the order a deck reads it in (phase425). The fixtures
 * are the figures real cards print, so a rule that reads a card wrongly fails
 * here rather than on a phone.
 */
import { defaultWeights } from "@percho/shared/priorities";
import {
	EMPTY_PROFILE,
	type ItemFeatures,
	type Profile,
	type Ranked,
	SCORE_WEIGHTS,
	explainScore,
	filmTags,
	interleave,
	placeMatches,
	scoreItem,
	scoreContext as sharedScoreContext,
	spread,
} from "@percho/shared/recommend";
import { describe, expect, it } from "vitest";
import type { CommunityCardV3 } from "./card-types";
import { TRADEOFFS } from "./content";
import {
	generateFeed,
	isQuestionPosition,
	recomposeTail,
} from "./generate-feed";
import type { GeoUnit } from "./geo-unit";
import { OPENERS } from "./opening";
import {
	areaFeatures,
	communityFeatures,
	hasStatedForFeed,
	profileOf,
	scoreContext,
	scorePlace,
	tasteOf,
} from "./place-score";
import {
	EMPTY_SIGNALS,
	INTEREST_WEIGHTS,
	type SignalState,
	applyInterest,
	applyLike,
	applyOption,
	applyQuestionSkip,
	applySkip,
	applySwipe,
} from "./signals";

function city(
	slug: string,
	lat: number,
	lng: number,
	median: string,
	grade: string,
	downtown: number,
): GeoUnit {
	return {
		id: `city:${slug}`,
		level: "city",
		name: slug,
		state: "GA",
		centroid: { lat, lng },
		videoUrl: `https://films/${slug}.m3u8`,
		citySlug: slug,
		communityCount: 10,
		sampleCommunityNames: [],
		stats: {},
		glance: {
			place: { lead: slug },
			cells: [
				{ value: median, label: "median home value", topic: "cost" },
				{ value: grade, label: "school grade", topic: "schools" },
				{
					value: `${downtown} min`,
					label: "drive to downtown",
					topic: "convenience",
				},
			],
		},
	};
}

const ALPHARETTA = city("alpharetta", 34.085, -84.269, "$649K", "A+", 55);
const JOHNS_CREEK = city("johns-creek", 34.039, -84.196, "$629K", "A+", 62);
const CUMMING = city("cumming", 34.212, -84.148, "$550K", "A", 68);
const BUFORD = city("buford", 34.098, -83.969, "$369K", "A−", 69);
const UNITS = [ALPHARETTA, JOHNS_CREEK, CUMMING, BUFORD];

function place(
	id: string,
	unit: GeoUnit,
	price: string,
	grade: string,
	highway: number,
	dims: readonly string[] = [],
	priceLabel = "est. home value",
): CommunityCardV3 {
	return {
		kind: "community",
		id,
		slug: id,
		name: id,
		city: unit.name,
		state: "GA",
		heroUrl: `hero-${id}`,
		videoUrl: `https://films/${id}.m3u8`,
		geoUnitId: unit.id,
		lat: unit.centroid.lat,
		lng: unit.centroid.lng,
		dims: dims as CommunityCardV3["dims"] & readonly string[],
		glance: {
			place: { lead: unit.name },
			cells: [
				{ value: price, label: priceLabel, topic: "cost" },
				{ value: grade, label: "school grade", topic: "schools" },
				{ value: `${highway} min`, label: "to GA-400", topic: "convenience" },
			],
		},
	} as CommunityCardV3;
}

const windward = place("windward", ALPHARETTA, "$910K", "A+", 3, [
	"family",
	"quiet",
	"walkable",
]);
const whiteColumns = place("white-columns", ALPHARETTA, "$1.4M", "A+", 20, [
	"family",
	"quiet",
	"outdoors",
]);
const ashley = place("ashley-crossing", ALPHARETTA, "$620K", "B+", 9, [
	"hip",
	"outdoors",
	"walkable",
]);
const medlock = place("medlock-bridge", JOHNS_CREEK, "$890K", "A+", 15, [
	"family",
	"schools",
	"move_in",
]);
const wards = place(
	"wards-crossing",
	JOHNS_CREEK,
	"$675K",
	"A+",
	11,
	[],
	"new homes from",
);
const windermere = place("windermere", CUMMING, "$810K", "A+", 13, [
	"family",
	"quiet",
	"walkable",
]);
const sawnee = place("sawnee-village", CUMMING, "$670K", "B+", 4);
const hedgerows = place("hedgerows", BUFORD, "$800K", "A", 6, [
	"family",
	"quiet",
	"move_in",
]);
const arbors = place("arbors", BUFORD, "$525K", "A−", 12, [], "new homes from");
const PLACES = [
	windward,
	whiteColumns,
	ashley,
	medlock,
	wards,
	windermere,
	sawnee,
	hedgerows,
	arbors,
];
const POOL = { communities: PLACES, geoUnits: UNITS, listings: [] };

const like = (s: SignalState, card: CommunityCardV3) => applyLike(s, card);
const total = (
	card: CommunityCardV3,
	signals: SignalState,
	priorities = defaultWeights(),
) =>
	scorePlace(communityFeatures(card), scoreContext(signals, POOL, priorities));

/**
 * A buyer past the opening questions (phase759) — each swiped past twice, so
 * none is asked — for the tests of the deck's films and of the trade-offs.
 * The opening itself is `opening.test.ts`.
 */
const pastOpening = (s: SignalState): SignalState => ({
	...s,
	questionSkips: {
		...Object.fromEntries(OPENERS.map((q) => [q.id, 2])),
		...(s.questionSkips ?? {}),
	},
});

/**
 * A buyer who swiped past every question twice: no position asks, and the
 * deck is its films.
 */
const pastQuestions = (s: SignalState): SignalState => ({
	...s,
	questionSkips: {
		...Object.fromEntries(
			TRADEOFFS.filter((q) => q.places).map((q) => [q.id, 2]),
		),
		...(s.questionSkips ?? {}),
	},
});

/** The place questions, marked seen, for tests of the deck's order. */
const NO_QUESTIONS = TRADEOFFS.filter((q) => q.places).map((q) => q.id);

describe("communityFeatures — a card's figures, as numbers", () => {
	it("reads the price, the grade and the minutes the card prints", () => {
		expect(communityFeatures(windward)).toMatchObject({
			price: 910_000,
			grade: 0,
			minutes: 3,
			unitId: "city:alpharetta",
		});
		expect(communityFeatures(whiteColumns).price).toBe(1_400_000);
	});

	it("leaves out the dims that describe people or a school", () => {
		expect(communityFeatures(windward).tags).toEqual(["quiet", "walkable"]);
		expect(communityFeatures(medlock).tags).toEqual(["move_in"]);
	});

	it("knows a new-build community by its price line", () => {
		expect(communityFeatures(wards).tags).toEqual(["new_build"]);
	});

	it("reads a city film's own figures", () => {
		expect(areaFeatures(ALPHARETTA)).toMatchObject({
			id: "area-city:alpharetta",
			price: 649_000,
			minutes: 55,
			tags: [],
		});
	});
});

describe("tasteOf — what the liked places have in common", () => {
	it("is empty for a buyer who has done nothing", () => {
		const t = tasteOf(EMPTY_SIGNALS, PLACES);
		expect(t.price).toBeUndefined();
		expect(t.tags).toEqual({});
	});

	it("puts the price between the places liked", () => {
		const t = tasteOf(like(like(EMPTY_SIGNALS, windward), windermere), PLACES);
		expect(Math.exp(t.price?.centre ?? 0)).toBeGreaterThan(810_000);
		expect(Math.exp(t.price?.centre ?? 0)).toBeLessThan(910_000);
		expect(t.price?.weight).toBe(2);
		expect(t.tags).toEqual({ quiet: 2, walkable: 2 });
	});

	it("counts a place looked into for what the look was worth", () => {
		const t = tasteOf(
			applyInterest(EMPTY_SIGNALS, windward, INTEREST_WEIGHTS.explore),
			PLACES,
		);
		expect(t.price?.weight).toBe(0.5);
		expect(t.tags.quiet).toBe(0.5);
	});
});

describe("scorePlace", () => {
	it("says nothing about anything for a buyer who has done nothing", () => {
		for (const card of PLACES) expect(total(card, EMPTY_SIGNALS).total).toBe(0);
	});

	it("lifts the liked city, the liked price and the liked character", () => {
		const s = like(like(EMPTY_SIGNALS, windward), windermere);
		// Same city as a like, far in price.
		const far = total(whiteColumns, s);
		expect(far.parts.place).toBeGreaterThan(0);
		expect(far.parts.price).toBeLessThan(far.parts.place);
		// Another city, the liked price, the liked character.
		const twin = total(hedgerows, s);
		// Inside the near band: within a tenth of the whole part.
		expect(twin.parts.price).toBeGreaterThan(SCORE_WEIGHTS.price * 0.9);
		expect(twin.parts.tags).toBeGreaterThan(0);
		// Neither.
		expect(total(arbors, s).total).toBeLessThan(twin.total);
	});

	it("gives a city next to a liked one some of its lift, and a far one none", () => {
		const s = like(EMPTY_SIGNALS, windward);
		const near = total(medlock, s).parts.place;
		expect(near).toBeGreaterThan(0);
		expect(near).toBeLessThan(total(whiteColumns, s).parts.place);
		expect(total(hedgerows, s).parts.place).toBe(0);
	});

	it("does not sink a city for one quick skip", () => {
		const s = applySkip(like(EMPTY_SIGNALS, windward), whiteColumns);
		expect(total(ashley, s).parts.place).toBeGreaterThan(0);
	});

	it("reads school grade from the likes, and more when Schools is raised", () => {
		// Nothing liked, nothing said: grade does not move the order.
		expect(total(sawnee, EMPTY_SIGNALS).parts.schools).toBe(0);
		// Two A+ places liked (owner, 2026-11-30, "B"): an A+ place is a full
		// match, a B+ one counts against.
		const s = like(like(EMPTY_SIGNALS, windward), medlock);
		expect(hasStatedForFeed(scoreContext(s, POOL, defaultWeights()))).toBe(
			false,
		);
		expect(total(windermere, s).parts.schools).toBeCloseTo(
			SCORE_WEIGHTS.schools,
		);
		expect(total(sawnee, s).parts.schools).toBeLessThan(0);
		// Schools raised, with nothing liked: the better grade the higher.
		const schools = { ...defaultWeights(), schools: 3 };
		expect(total(windermere, EMPTY_SIGNALS, schools).parts.schools).toBeCloseTo(
			SCORE_WEIGHTS.schools,
		);
		expect(total(sawnee, EMPTY_SIGNALS, schools).parts.schools).toBeLessThan(
			total(arbors, EMPTY_SIGNALS, schools).parts.schools,
		);
		expect(total(sawnee, EMPTY_SIGNALS, schools).parts.stated).toBe(0);
	});

	it("weighs price, place and schools above a place's character, and above every answer together", () => {
		const { price, place, schools, tags, answers } = SCORE_WEIGHTS;
		expect(price + place + schools).toBeGreaterThanOrEqual(65);
		expect(tags).toBeLessThan(schools);
		expect(answers).toBeLessThan(Math.min(price, place));
	});

	it("puts the cheapest first for Cost and the closest first for Convenience", () => {
		const cost = { ...defaultWeights(), cost: 3 };
		expect(total(arbors, EMPTY_SIGNALS, cost).parts.stated).toBeCloseTo(
			SCORE_WEIGHTS.stated,
		);
		expect(total(whiteColumns, EMPTY_SIGNALS, cost).parts.stated).toBeCloseTo(
			-SCORE_WEIGHTS.stated,
		);
		const near = { ...defaultWeights(), commute: 2 };
		expect(total(windward, EMPTY_SIGNALS, near).parts.stated).toBeGreaterThan(
			total(whiteColumns, EMPTY_SIGNALS, near).parts.stated,
		);
	});

	it("lifts the neighbourhoods of a city hearted on its own card", () => {
		const s = applyLike(EMPTY_SIGNALS, {
			kind: "area",
			id: "area-city:cumming",
			geoUnitId: CUMMING.id,
			level: CUMMING.level,
		});
		expect(total(sawnee, s).parts.level).toBe(SCORE_WEIGHTS.level);
		expect(total(windward, s).parts.level).toBe(0);
		// A liked neighbourhood alone is not a liked city.
		expect(total(sawnee, like(EMPTY_SIGNALS, windermere)).parts.level).toBe(0);
	});

	it("does not price a city film against a neighbourhood", () => {
		const s = like(EMPTY_SIGNALS, windward);
		const ctx = scoreContext(s, POOL, defaultWeights());
		expect(scorePlace(areaFeatures(ALPHARETTA), ctx).parts.price).toBe(0);
		expect(
			scorePlace(areaFeatures(ALPHARETTA), ctx).parts.place,
		).toBeGreaterThan(0);
	});

	it("can be read back as a line", () => {
		const s = like(EMPTY_SIGNALS, windward);
		expect(explainScore("White Columns", total(whiteColumns, s))).toMatch(
			/White Columns {2}\(.*place \+\d+/,
		);
	});
});

function ranked(signals: SignalState): Ranked<CommunityCardV3>[] {
	const ctx = scoreContext(signals, POOL, defaultWeights());
	return PLACES.map((item) => {
		const features = communityFeatures(item);
		return {
			item,
			features,
			total: scorePlace(features, ctx).total,
		};
	}).sort((a, b) => b.total - a.total);
}

describe("interleave — fit, near and explore", () => {
	const s = like(like(EMPTY_SIGNALS, windward), whiteColumns);
	const ctx = scoreContext(s, POOL, defaultWeights());
	const order = interleave(
		ranked(s),
		ctx,
		new Set([windward.id, whiteColumns.id]),
	);

	it("deals every place once, the ones already seen last", () => {
		expect(new Set(order.map((c) => c.id)).size).toBe(PLACES.length);
		expect(order.slice(-2).map((c) => c.id)).toEqual([
			"windward",
			"white-columns",
		]);
	});

	it("carries the pattern on from what has been dealt", () => {
		// Two places dealt, so the next slot is the pattern's third — "near": a
		// city the buyer has not reacted to. Then the best fit of what is left.
		expect(order[0]?.geoUnitId).not.toBe("city:alpharetta");
		const best = ranked(s).filter(
			(r) =>
				r.item.id !== order[0]?.id &&
				r.item.id !== windward.id &&
				r.item.id !== whiteColumns.id,
		)[0];
		expect(order[1]?.id).toBe(best?.item.id);
	});

	it("reaches a city the score has nothing to say for within a hand", () => {
		const firstEight = order.slice(0, 8).map((c) => c.geoUnitId);
		expect(firstEight).toContain("city:buford");
	});

	it("never deals three in a row from one city while another is left", () => {
		const cities = order.slice(0, 7).map((c) => c.geoUnitId);
		for (let i = 2; i < cities.length; i++) {
			expect(cities[i] === cities[i - 1] && cities[i] === cities[i - 2]).toBe(
				false,
			);
		}
	});
});

describe("spread — the opening hand", () => {
	it("starts where the pool starts and then goes furthest away", () => {
		const order = spread(ranked(EMPTY_SIGNALS));
		expect(order.length).toBe(PLACES.length);
		const first = order.slice(0, 4).map((c) => c.geoUnitId);
		expect(new Set(first).size).toBe(4);
	});
});

describe("the deck follows a like (generateFeed, recomposeTail)", () => {
	const deal = (signals: SignalState, seenIds: readonly string[] = []) =>
		generateFeed({
			stage: 4,
			signals,
			pool: POOL,
			seenIds,
			count: 6,
			listings: false,
		});

	it("deals a cold buyer one place per city before a second from any", () => {
		const places = generateFeed({
			stage: 4,
			signals: EMPTY_SIGNALS,
			pool: POOL,
			seenIds: [],
			count: 10,
			listings: false,
		}).cards.filter((c) => c.kind === "community") as CommunityCardV3[];
		expect(new Set(places.slice(0, 4).map((c) => c.geoUnitId)).size).toBe(4);
	});

	it("reads the city films from the top of the ranking once there is one", () => {
		const s = pastQuestions(like(EMPTY_SIGNALS, windermere));
		const { cards } = deal(s, [windermere.id]);
		expect(cards.find((c) => c.kind === "area")?.id).toBe("area-city:cumming");
	});

	it("re-deals the tail from the whole pool, and leaves the head as it was", () => {
		const cold = generateFeed({
			stage: 4,
			signals: pastOpening(EMPTY_SIGNALS),
			pool: POOL,
			seenIds: [],
			count: 8,
			listings: false,
		});
		const deck = cold.cards;
		const liked = pastOpening(like(EMPTY_SIGNALS, hedgerows));
		const next = recomposeTail(deck, 4, {
			stage: 4,
			signals: liked,
			pool: POOL,
			seenIds: [hedgerows.id],
			listings: false,
			rotateEnd: cold.nextRotate,
		});
		for (let i = 0; i < 4; i++) expect(next[i]).toBe(deck[i]);
		expect(next.length).toBe(deck.length);
		expect(next.map((c) => c.kind)).toEqual(deck.map((c) => c.kind));
		expect(new Set(next.map((c) => c.id)).size).toBe(next.length);
		// Buford's film comes to the front of the tail. (Its other neighbourhood
		// was named here too until phase741, when the deck's second card became
		// a question and the head stopped holding it: at $525K against a like at
		// $800K it is not among the tail's two places, and never was.)
		const tail = next.slice(4).map((c) => c.id);
		const head = deck.slice(0, 4).map((c) => c.id);
		if (!head.includes("area-city:buford")) {
			expect(tail.slice(0, 3)).toContain("area-city:buford");
		}
	});

	it("hands the deck back untouched when nothing would move", () => {
		const liked = like(EMPTY_SIGNALS, hedgerows);
		const input = {
			stage: 4 as const,
			signals: liked,
			pool: POOL,
			seenIds: [hedgerows.id],
			listings: false,
			rotateEnd: 8,
		};
		const cold = generateFeed({ ...input, signals: EMPTY_SIGNALS, count: 8 });
		const once = recomposeTail(cold.cards, 4, input);
		expect(recomposeTail(once, 4, input)).toBe(once);
	});

	it("falls back to a reorder when the pool cannot fill the tail afresh", () => {
		const all = generateFeed({
			stage: 4,
			signals: EMPTY_SIGNALS,
			pool: POOL,
			seenIds: NO_QUESTIONS,
			// Every place in the pool, once — the questions cleared.
			count: 13,
			listings: false,
		});
		expect(all.exhausted).toBe(false);
		const liked = like(EMPTY_SIGNALS, hedgerows);
		// Every card is in the deck and one of them is the like: the tail cannot
		// be dealt again without repeating a card.
		const next = recomposeTail(all.cards, 3, {
			stage: 4,
			signals: liked,
			pool: POOL,
			seenIds: [...NO_QUESTIONS, hedgerows.id],
			listings: false,
			rotateEnd: all.nextRotate,
		});
		expect(next.length).toBe(all.cards.length);
		expect([...next].map((c) => c.id).sort()).toEqual(
			all.cards.map((c) => c.id).sort(),
		);
	});
});

describe("place questions (phase427)", () => {
	const question = (id: string) => {
		const q = TRADEOFFS.find((t) => t.id === id);
		if (!q) throw new Error(id);
		return q;
	};
	const answer = (
		s: SignalState,
		id: string,
		side: "left" | "right",
		at?: number,
	) => applySwipe(s, question(id), side, at);
	const ctx = (s: SignalState) => scoreContext(s, POOL, defaultWeights());

	it("still deals the side not chosen within a hand", () => {
		// Owner, 2026-11-30: 「如果用户选择了brand new street 我们还推其他类型的吗？
		// 我觉得应该还是要推的」. Thirty new-build places score above the one
		// street of mature trees; the "other" slot still deals it in the hand.
		const items: ItemFeatures[] = Array.from({ length: 30 }, (_, i) => ({
			id: `new-${i}`,
			kind: "community" as const,
			unitId: "city:one",
			tags: ["new_build"],
		}));
		const trees: ItemFeatures = {
			id: "trees",
			kind: "community",
			unitId: "city:one",
			tags: [],
		};
		const profile: Profile = {
			...EMPTY_PROFILE,
			answers: [
				{
					chosen: { place: { field: "tag", tag: "new_build" } },
					other: { place: { field: "notTag", tag: "new_build" } },
				},
			],
		};
		const all = [...items, trees];
		const c = sharedScoreContext(profile, all, []);
		const rankedAll = all
			.map((f) => ({ item: f, features: f, total: scoreItem(f, c).total }))
			.sort((a, b) => b.total - a.total);
		expect(rankedAll.at(-1)?.item.id).toBe("trees");
		const order = interleave(rankedAll, c, new Set()).map((f) => f.id);
		expect(order.indexOf("trees")).toBeLessThan(12);
	});

	it("are the seven the owner was shown, the three of phase741, the opening's seven and phase968's three", () => {
		expect(
			TRADEOFFS.filter((t) => t.places)
				.map((t) => t.id)
				.sort(),
		).toEqual([
			"q-agent-area",
			"q-area",
			"q-budget",
			"q-live",
			"q-near",
			"q-schools",
			"q-stage",
			"q-why",
			"to-budget",
			"to-closer-vs-more",
			"to-club",
			"to-drive",
			"to-gate",
			"to-highway",
			"to-home-kind",
			"to-outside-the-gate",
			"to-quiet-vs-walkable",
			"to-saturday",
			"to-schools",
			"to-side",
			"to-trees-vs-new-streets",
		]);
	});

	it("tags a place by what its card and its film show", () => {
		const club = {
			...windermere,
			tourSegments: [
				{ name: "windermere Golf Course", endFraction: 0.3 },
				{ name: "Lake Lanier", endFraction: 0.6 },
			],
		};
		expect(communityFeatures(club).tags).toContain("club");
		// A lake the film only drives to is not the neighbourhood's own.
		expect(communityFeatures(club).tags).not.toContain("trails");
		expect(communityFeatures(ashley).tags).toEqual(
			expect.arrayContaining(["trails", "dining"]),
		);
		expect(
			communityFeatures({
				...sawnee,
				signals: [{ label: "39 restaurants nearby" }],
			}).tags,
		).toContain("dining");
	});

	it("reads the same off what the server says its film shows (phase1593)", () => {
		const golf = { ...windermere, filmTags: ["club"] };
		expect(communityFeatures(golf).tags).toContain("club");
		expect(communityFeatures(golf).tags).not.toContain("trails");
		expect(
			filmTags("Windermere", ["Windermere Golf Course", "Lake Lanier"]),
		).toEqual(["club"]);
		expect(filmTags("Windermere", ["Windermere Lake Trail"])).toEqual([
			"trails",
		]);
	});

	it("matches each kind of side against a place's own figures", () => {
		const c = ctx(EMPTY_SIGNALS);
		expect(
			placeMatches(
				communityFeatures(windward),
				{ field: "minutes", op: "lte", value: 8 },
				c,
			),
		).toBe(true);
		expect(
			placeMatches(
				areaFeatures(ALPHARETTA),
				{ field: "minutes", op: "lte", value: 80 },
				c,
			),
		).toBe(false);
		expect(
			placeMatches(
				communityFeatures(windward),
				{ field: "cityDrive", op: "lte", value: 55 },
				c,
			),
		).toBe(true);
		expect(
			placeMatches(
				communityFeatures(hedgerows),
				{ field: "cityDrive", op: "gte", value: 65 },
				c,
			),
		).toBe(true);
		expect(
			placeMatches(
				communityFeatures(windermere),
				{ field: "priceNear", value: 800_000 },
				c,
			),
		).toBe(true);
		expect(
			placeMatches(
				communityFeatures(whiteColumns),
				{ field: "priceNear", value: 800_000 },
				c,
			),
		).toBe(false);
		expect(
			placeMatches(areaFeatures(CUMMING), { field: "notTag", tag: "club" }, c),
		).toBe(false);
	});

	it("reads a place by its highway and by the homes sold there", () => {
		const c = ctx(EMPTY_SIGNALS);
		const gated = communityFeatures({
			...windward,
			homeFacts: {
				sales: 40,
				since: "2024-12",
				kinds: ["house"],
				built: { lo: 2019, mid: 2021, hi: 2024 },
				sqft: { lo: 2100, mid: 2600, hi: 3300 },
				lotAcres: { lo: 0.08, mid: 0.12, hi: 0.2 },
				duesMonthly: 240,
				amenities: ["pool", "gated"],
			},
		});
		// The spur's road is its trunk's side of town.
		const buford = communityFeatures({
			...hedgerows,
			glance: {
				place: { lead: "Buford" },
				cells: [{ value: "6 min", label: "to I-985", topic: "convenience" }],
			},
		});
		expect(gated.corridor).toBe("GA-400");
		expect(buford.corridor).toBe("I-85");
		// A city's "to downtown" is not a highway.
		expect(areaFeatures(CUMMING).corridor).toBeUndefined();
		const is = (f: typeof gated, m: Parameters<typeof placeMatches>[1]) =>
			placeMatches(f, m, c);
		expect(is(gated, { field: "corridor", value: "GA-400" })).toBe(true);
		expect(is(gated, { field: "corridor" })).toBe(false);
		expect(is(gated, { field: "built", op: "gte", value: 2018 })).toBe(true);
		expect(is(gated, { field: "dues", op: "lte", value: 100 })).toBe(false);
		expect(is(gated, { field: "amenity", amenity: "gated" })).toBe(true);
		expect(is(gated, { field: "amenity", amenity: "golf" })).toBe(false);
		expect(is(gated, { field: "homeKind", kind: "house", only: true })).toBe(
			true,
		);
		expect(is(gated, { field: "homeKind", kind: "townhome" })).toBe(false);
		// A place whose sales were not counted is on neither side of them.
		const bare = communityFeatures(windward);
		expect(is(bare, { field: "built", op: "lte", value: 2007 })).toBe(false);
		expect(is(bare, { field: "homeKind", kind: "house" })).toBe(false);
	});

	it("counts the side of town in the place part, not among the answers", () => {
		const said: SignalState = {
			...EMPTY_SIGNALS,
			answers: [
				{
					axis: "side-of-town",
					cardId: "to-side",
					chose: "left",
					pick: "GA-400",
					pass: "I-85",
				},
			],
		};
		const onI85 = {
			...hedgerows,
			glance: {
				place: { lead: "Buford" },
				cells: [{ value: "6 min", label: "to I-85", topic: "convenience" }],
			},
		} as CommunityCardV3;
		// Half the place part for the side chosen, a quarter against the other.
		expect(total(windward, said).parts.place).toBeCloseTo(13);
		expect(total(onI85, said).parts.place).toBeCloseTo(-6.5);
		expect(total(windward, said).parts.answers).toBe(0);
		// And it is said to the server as its two highways.
		expect(profileOf(said).answers).toEqual([
			{
				chosen: { place: { field: "corridor", value: "GA-400" } },
				other: { place: { field: "corridor", value: "I-85" } },
			},
		]);
	});

	it("counts an answer of a list or picture card as a door, an open one not at all (phase979)", () => {
		const said = (id: string, option: string) =>
			profileOf(applyOption(EMPTY_SIGNALS, question(id), option)).answers;
		// For the places it asks for, half against what it turned from.
		expect(said("to-drive", "highway")).toEqual([
			{
				chosen: { place: { field: "minutes", op: "lte", value: 8 } },
				other: { place: { field: "minutes", op: "gte", value: 13 } },
			},
		]);
		// A bigger home is by the homes sold there, not by the drive (phase1635).
		expect(said("to-drive", "space")).toEqual([
			{
				chosen: { place: { field: "homeSqft", op: "gte", value: 3000 } },
				other: { place: { field: "minutes", op: "lte", value: 8 } },
			},
		]);
		// A picture answer asks for its places and turns from none.
		expect(said("to-saturday", "trails")).toEqual([
			{ chosen: { place: { field: "tag", tag: "trails" } } },
		]);
		// Schools in three steps: the middle one a lift, never a push down.
		expect(said("to-schools", "some")).toEqual([
			{ chosen: { place: { field: "grade", op: "lte", value: 2 } } },
		]);
		// "I work from home" and "Not a factor" narrow nothing.
		expect(said("to-drive", "remote")).toEqual([]);
		expect(said("to-schools", "none")).toEqual([]);
	});

	it("lifts the side chosen and lowers the other by half", () => {
		const s = answer(EMPTY_SIGNALS, "to-highway", "right");
		// One of six answers.
		const one = SCORE_WEIGHTS.answers / 6;
		expect(total(whiteColumns, s).parts.answers).toBeCloseTo(one);
		expect(total(windward, s).parts.answers).toBeCloseTo(-one / 2);
		expect(total(wards, s).parts.answers).toBe(0);
	});

	/** Owner, 2026-12-31: 「你喜欢的东西越多，那当然这个可以累加了」 (phase1635). */
	it("adds the answers up: a place that meets two stands over one that meets one", () => {
		const near = { ...whiteColumns, id: "near", dims: [] } as CommunityCardV3;
		const both = { ...near, id: "both", dims: ["quiet"] } as CommunityCardV3;
		const first = answer(EMPTY_SIGNALS, "to-highway", "right");
		const s = applyOption(first, question("to-saturday"), "yard");
		const part = (c: CommunityCardV3) => total(c, s).parts.answers;
		expect(part(near)).toBeGreaterThan(0);
		expect(part(both)).toBeCloseTo(2 * part(near));
	});

	it("keeps the budget chosen, and counts it in the liked price", () => {
		const dealt = {
			...question("to-budget"),
			left: {
				...question("to-budget").left,
				place: { field: "priceNear" as const, value: 675_000 },
			},
		};
		const s = applySwipe(EMPTY_SIGNALS, dealt, "left", 1000);
		expect(s.answers?.[0]).toMatchObject({ value: 675_000, at: 1000 });
		expect(Math.exp(tasteOf(s, PLACES).price?.centre ?? 0)).toBeCloseTo(
			675_000,
		);
		// Through the price part only, once.
		expect(total(sawnee, s).parts.price).toBeGreaterThan(0);
		expect(total(whiteColumns, s).parts.price).toBeLessThan(0);
		expect(total(sawnee, s).parts.answers).toBe(0);
	});
});

describe("asking a place question (generateFeed)", () => {
	const deal = (signals: SignalState, count = 6) =>
		generateFeed({
			stage: 4,
			signals,
			pool: POOL,
			seenIds: [],
			count,
			listings: false,
		}).cards;

	it("asks the trade-offs between the films: the 11th card, then every 4th (phase1514)", () => {
		expect(
			[0, 1, 2, 3, 5, 6, 7, 8, 10, 14, 16, 18].map(isQuestionPosition),
		).toEqual([
			false,
			false,
			false,
			true,
			true,
			false,
			false,
			false,
			true,
			true,
			false,
			true,
		]);
		const cards = deal(pastOpening(EMPTY_SIGNALS), 13);
		expect(cards[0]?.kind).not.toBe("tradeoff");
		expect(cards[10]?.kind).toBe("tradeoff");
		cards.forEach((c, i) => {
			if (c.kind === "tradeoff") expect(isQuestionPosition(i)).toBe(true);
		});
	});

	it("keeps asking after every place has been seen", () => {
		const all = [
			...POOL.communities.map((c) => c.id),
			...POOL.geoUnits.map((u) => `area-${u.id}`),
		];
		const cards = generateFeed({
			stage: 4,
			signals: EMPTY_SIGNALS,
			pool: POOL,
			seenIds: all,
			count: 6,
			listings: false,
		}).cards;
		expect(cards.some((c) => c.kind === "tradeoff")).toBe(true);
	});

	it("deals a trade-off pictured — both doors, or every answer of a picture card", () => {
		const q = deal(pastOpening(EMPTY_SIGNALS), 11)[10];
		expect(q?.kind).toBe("tradeoff");
		if (q?.kind !== "tradeoff") return;
		if (q.options !== undefined) {
			// phase968: four pictures, or a list under its own picture.
			if (q.look === "grid") {
				for (const o of q.options) expect(o.frame, o.id).toBeDefined();
			} else {
				expect(q.scene, q.id).toBeDefined();
			}
			return;
		}
		const l = q.left.photos?.length ?? 0;
		expect(l).toBeGreaterThanOrEqual(2);
		expect(q.right.photos?.length).toBe(l);
	});

	it("never asks one answered, or one swiped past twice", () => {
		const base = pastOpening(EMPTY_SIGNALS);
		const at = (s: SignalState) => deal(s, 11)[10];
		const first = at(base);
		if (first?.kind !== "tradeoff") throw new Error("no question");
		const answered = applySwipe(base, first, "left");
		expect(at(answered)?.id).not.toBe(first.id);
		const skipped = applyQuestionSkip(
			applyQuestionSkip(base, first.id),
			first.id,
		);
		expect(at(skipped)?.id).not.toBe(first.id);
		// Once is not enough to drop it.
		expect(at(applyQuestionSkip(base, first.id))?.id).toBe(first.id);
	});

	it("asks again straight after an answer while a question is open — no clock", () => {
		let s = EMPTY_SIGNALS;
		const asked = new Set<string>();
		const next = (signals: SignalState) =>
			deal(signals).find((c) => c.kind === "tradeoff");
		// The opening's two (phase786): the second comes the moment the
		// first is answered, and neither twice.
		for (let i = 0; i < 2; i++) {
			const q = next(s);
			if (q?.kind !== "tradeoff" || q.options === undefined)
				throw new Error(`no question (${[...asked]})`);
			expect(asked.has(q.id)).toBe(false);
			asked.add(q.id);
			s = applyOption(s, q, q.options[0]?.id ?? "", i * 60_000);
		}
		expect([...asked]).toEqual(["q-why", "q-budget"]);
	});
});
