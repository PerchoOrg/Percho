/**
 * The place block's model (phase378), as tests.
 *
 * Everything the block decides lives here rather than in the component, which
 * is what makes these assertable: the mobile vitest suite runs no React Native
 * runtime (`vitest.config.ts`), so a rule that lives in JSX can only be
 * checked as source text. The rules worth pinning are all about honesty —
 * which place the line names, that the card's own name is NOT said again, and
 * when an affordance must not appear.
 */
import type { PlaceGlance } from "@percho/shared/glance";
import { describe, expect, it } from "vitest";
import type {
	AreaCardV3,
	CommunityCardV3,
	ListingCardV3,
	TradeoffCardV3,
} from "./card-types";
import type { GeoUnit } from "./geo-unit";
import {
	type PlaceBlockInput,
	blockNamesCard,
	cellAccessibilityLabel,
	deckNamed,
	deckProgress,
	figureSlotAlign,
	figureSlotWidths,
	homeAddressLine,
	homeCells,
	homeSpecCells,
	homeSpecLine,
	mapAccessibilityLabel,
	placeAccessibilityLabel,
	placeBlockModel,
} from "./place-block";

const CANTON: GeoUnit = {
	id: "city:canton-ga",
	level: "city",
	name: "Canton",
	state: "GA",
	centroid: { lat: 34.2, lng: -84.5 },
	communityCount: 188,
	sampleCommunityNames: [],
	stats: {},
};

const RIVER_GREEN: CommunityCardV3 = {
	kind: "community",
	id: "6b1f0c8e-0000-4000-8000-000000000001",
	slug: "river-green",
	name: "River Green",
	city: "Canton",
	state: "GA",
	county: "Cherokee",
	heroUrl: "https://example.test/rg.jpg",
	geoUnitId: CANTON.id,
};

const GLANCE: PlaceGlance = {
	place: { lead: "Canton", rest: "Cherokee County" },
	cells: [
		{ value: "$412K", label: "Canton homes", topic: "potential" },
		{ value: "Top 12–30%", label: "schools nearby", topic: "schools" },
		{ value: "34 mi", label: "north of Atlanta", topic: "convenience" },
	],
};

function listing(over: Partial<ListingCardV3> = {}): ListingCardV3 {
	return {
		kind: "listing",
		id: "listing-1",
		slug: "123-oak",
		address: "123 Oak St",
		priceLabel: "$540,000",
		bedBathSqft: "4 bd · 3 ba",
		heroUrl: "https://example.test/l.jpg",
		...over,
	};
}

function area(over: Partial<GeoUnit> = {}): AreaCardV3 {
	return {
		kind: "area",
		id: `area-${CANTON.id}`,
		unit: { ...CANTON, ...over },
	};
}

function tradeoff(): TradeoffCardV3 {
	return {
		kind: "tradeoff",
		id: "tradeoff-1",
		theme: "layout",
		axis: "size",
		prompt: "More rooms, or more room?",
		left: { label: "More rooms", support: "Four bedrooms" },
		right: { label: "More room", support: "Bigger living space" },
	};
}

function model(over: Partial<PlaceBlockInput> = {}) {
	return placeBlockModel({
		card: undefined,
		geoUnits: [CANTON],
		communities: [RIVER_GREEN],
		...over,
	});
}

describe("community tour", () => {
	it("prints the server's line and figures as sent", () => {
		const m = model({ card: { ...RIVER_GREEN, glance: GLANCE } });
		expect(m.kind).toBe("community-tour");
		expect(m.lead).toBe("Canton");
		expect(m.rest).toBe("Cherokee County");
		expect(m.cells).toEqual(GLANCE.cells);
		expect(m.explore).toEqual({ kind: "community", slug: "river-green" });
	});

	it("opens on the community's name when the server sends its figures for that", () => {
		const named = [
			{ value: "$690K–$1.9M", label: "home prices here" },
			{ value: "A", label: "Alpharetta High" },
		];
		const m = model({
			card: { ...RIVER_GREEN, glance: { ...GLANCE, named } },
		});
		expect(m.named).toEqual({
			name: RIVER_GREEN.name,
			where: "Canton",
			cells: named,
		});
		// The city is still the line's lead: it is what follows the name.
		expect(m.lead).toBe("Canton");
		// An older server: the line and the figures as before.
		expect(
			model({ card: { ...RIVER_GREEN, glance: GLANCE } }).named,
		).toBeNull();
	});

	/**
	 * Until phase795 the block never said the card's name (owner, 2026-11-23: "信息本身也和卡片有
	 * 重合"): the card says its own name, at 27pt, and nothing under it says it
	 * again. Only VoiceOver's Map label names the card.
	 */
	it("never says the card's own name", () => {
		const m = model({ card: { ...RIVER_GREEN, glance: GLANCE } });
		const printed = [
			m.lead,
			m.rest,
			...m.cells.flatMap((c) => [c.value, c.label]),
		];
		expect(printed.join(" ")).not.toContain("River Green");
	});

	/** An older server: the place from the card's own fields, no figures. */
	it("names the place from the card when no glance came", () => {
		const m = model({ card: RIVER_GREEN });
		expect(m.lead).toBe("Canton, GA");
		expect(m.rest).toBe("Cherokee County");
		expect(m.cells).toEqual([]);
	});

	/** Real or absent, never guessed from the city. */
	it("drops the county when the card carries none", () => {
		const { county: _drop, ...noCounty } = RIVER_GREEN;
		expect(model({ card: noCounty }).rest).toBe("");
		expect(model({ card: { ...RIVER_GREEN, county: "" } }).rest).toBe("");
	});

	/** A missing level is suppressed, not printed as an empty segment. */
	it("leads with the county when the card carries no city", () => {
		const m = model({ card: { ...RIVER_GREEN, city: "" } });
		expect(m.lead).toBe("Cherokee County");
		expect(m.rest).toBe("");
	});

	/** The community's own centroid when the card carries one, the city unit
	 * when it does not (owner, 2026-09-14). */
	it("targets the community's centroid when the card has coordinates", () => {
		const m = model({ card: { ...RIVER_GREEN, lat: 34.22, lng: -84.51 } });
		expect(m.mapPoint).toEqual({ lat: 34.22, lng: -84.51, kind: "community" });
		expect(m.mapUnitId).toBe(CANTON.id);
	});

	it("has no point without coordinates, keeping the unit fallback", () => {
		const m = model({ card: RIVER_GREEN });
		expect(m.mapPoint).toBeNull();
		expect(m.mapUnitId).toBe(CANTON.id);
	});
});

describe("city tour", () => {
	/**
	 * `City · County`, the line every card has (phase404.10; owner,
	 * 2026-11-26: 「左上角一会儿是county 一会儿是city很乱」). The line is the
	 * server's; this prints it as sent.
	 */
	it("prints the server's line and figures as sent", () => {
		const m = model({
			card: area({
				citySlug: "canton-ga",
				glance: {
					place: { lead: "Canton", rest: "Cherokee County" },
					cells: [
						{
							value: "~48 min",
							label: "36 mi to downtown",
							topic: "convenience",
						},
					],
				},
			}),
		});
		expect(m.kind).toBe("city-tour");
		expect(m.lead).toBe("Canton");
		expect(m.rest).toBe("Cherokee County");
		expect(m.cells).toHaveLength(1);
		expect(m.explore).toEqual({ kind: "city", slug: "canton-ga" });
		expect(m.mapUnitId).toBe(CANTON.id);
		// The unit IS the subject — no tighter point exists for a city.
		expect(m.mapPoint).toBeNull();
		// Written as a community's card is: the name, then where it is — its
		// county and state, as the city's own page has them.
		expect(m.named).toEqual({
			name: CANTON.name,
			where: `Cherokee County, ${CANTON.state}`,
			cells: m.cells,
		});
	});

	/**
	 * A city can straddle two counties (Atlanta is in Fulton and DeKalb) and
	 * the unit says neither, so without the server's line this is the city
	 * alone — still the line's first half, as on every card.
	 */
	it("falls back to the city alone, and to text for a city with no page", () => {
		const m = model({ card: area() });
		expect(m.lead).toBe("Canton, GA");
		expect(m.rest).toBe("");
		expect(m.cells).toEqual([]);
		expect(m.explore).toBeNull();
	});
});

describe("home tour", () => {
	/**
	 * `City · County`, as on every other card. The community is on the card
	 * (`lib/feed/home-film-card.ts`), not in the line, and the line is not a
	 * link. The county comes off the community: the card's own, without
	 * needing the community in the pool.
	 */
	it("says the home's city and county, like every other card", () => {
		const m = model({
			card: listing({
				geoUnitId: CANTON.id,
				communityId: "river-green",
				communityName: "River Green",
				communityCounty: "Cherokee",
			}),
			communities: [],
		});
		expect(m.kind).toBe("home-tour");
		expect(m.lead).toBe("Canton, GA");
		expect(m.rest).toBe("Cherokee County");
		expect(m.mapUnitId).toBe(CANTON.id);
	});

	/** The wire sends the SLUG; a pool community's `id` is the row's uuid. */
	it("takes the county from the pool's community, by slug OR by row id", () => {
		for (const communityId of [RIVER_GREEN.id, RIVER_GREEN.slug]) {
			const m = model({ card: listing({ geoUnitId: CANTON.id, communityId }) });
			expect(m.rest).toBe("Cherokee County");
		}
	});

	/** No community: no county either — it comes off the community. */
	it("is the city alone when no community resolves", () => {
		const m = model({ card: listing({ geoUnitId: CANTON.id }) });
		expect(m.lead).toBe("Canton, GA");
		expect(m.rest).toBe("");
		expect(m.mapUnitId).toBe(CANTON.id);
	});

	/** No place at all: no text and NO map button — a metadata failure must
	 * not leave the previous card's destination live. */
	it("says nothing with no place, and hides Map", () => {
		const m = model({ card: listing() });
		expect(m.lead).toBe("");
		expect(m.rest).toBe("");
		expect(m.mapUnitId).toBeNull();
	});

	/** An id the pool cannot resolve is no more a map target than no id. */
	it("hides Map when the geo unit is not in the pool", () => {
		expect(
			model({ card: listing({ geoUnitId: "city:gone-ga" }) }).mapUnitId,
		).toBeNull();
	});

	it("targets the home's own point when the card has coordinates", () => {
		const m = model({
			card: listing({ geoUnitId: CANTON.id, lat: 34.21, lng: -84.49 }),
		});
		expect(m.mapPoint).toEqual({ lat: 34.21, lng: -84.49, kind: "home" });
		// The unit stays — it is the fallback, not a competing destination.
		expect(m.mapUnitId).toBe(CANTON.id);
	});
});

describe("general trade-off", () => {
	/** No location, and no decorative replacement for the missing Map button. */
	it("has one line of its own, no figures and no map", () => {
		const m = model({ card: tradeoff() });
		expect(m.kind).toBe("trade-off");
		expect(m.lead).toBe("Trade-off");
		expect(m.cells).toEqual([]);
		expect(m.explore).toBeNull();
		expect(m.mapUnitId).toBeNull();
	});

	/** No bar — the trade-offs have no end to count to — and the way to You. */
	it("says what an answer does and where the answers are", () => {
		const q = model({ card: tradeoff() }).question;
		expect(q?.note).toBe("Places that fit your answers come first.");
		expect(q?.toYou).toBe(true);
	});
});

describe("the owner's question cards (phase979)", () => {
	it("is the card's header and its question, its line break kept", () => {
		const m = model({
			card: {
				...tradeoff(),
				look: "grid",
				title: "What’s your ideal\nSaturday?",
			},
		});
		expect(m.kind).toBe("trade-off");
		expect(m.tune).toEqual({ title: "What’s your ideal\nSaturday?" });
		// No place line, no figures, no line of its own: the header says it.
		expect(m.lead).toBe("");
		expect(m.question).toBeNull();
		expect(m.cells).toEqual([]);
	});

	it("is not drawn over any other card", () => {
		expect(model({ card: tradeoff() }).tune).toBeNull();
	});
});

describe("opening question", () => {
	const opener = (id: string, part: "move" | "live"): TradeoffCardV3 => ({
		...tradeoff(),
		id,
		first: 1,
		part,
	});

	const answer = (cardId: string, option?: string) => ({
		axis: "",
		cardId,
		chose: "left" as const,
		...(option ? { option } : {}),
	});

	/** Owner, 2026-12-08: 「1 of 2 没必要了 换一个title」 (phase788). */
	it("titles the first question as one quick one — no count, no bar", () => {
		const m = model({ card: opener("q-why", "move"), answers: [] });
		expect(m.lead).toBe("One quick question");
		expect(m.lead).not.toMatch(/\d/);
		expect(m.question).toEqual({
			note: "So we show you the right places.",
			toYou: false,
		});
	});

	it("titles a buyer's budget, after it, as the last", () => {
		const m = model({
			card: opener("q-budget", "live"),
			answers: [answer("q-why", "buying")],
		});
		expect(m.lead).toBe("One last question");
		expect(m.question?.note).toBe("Places that fit your answers come first.");
	});

	/** The only question on a path is not "the last" of anything. */
	it("calls a question with none before it a quick one", () => {
		const renter = model({
			card: opener("q-why", "move"),
			answers: [answer("q-why", "renting")],
		});
		expect(renter.lead).toBe("One quick question");
		const priced = model({
			card: opener("q-why", "move"),
			answers: [],
			settled: new Set(["q-budget"]),
		});
		expect(priced.lead).toBe("One quick question");
		// The budget, when why was swiped past.
		expect(model({ card: opener("q-budget", "live"), answers: [] }).lead).toBe(
			"One quick question",
		);
	});

	/** Other cards carry no question row. */
	it("is absent from a place's card", () => {
		expect(model({ card: tradeoff() }).question).not.toBeNull();
		expect(model().question).toBeNull();
	});
});

describe("no card", () => {
	/**
	 * First load and a dry deck. Nothing is claimed until there is a card to
	 * claim it from (owner, 2026-09-09: 「加载出什么就显示什么 不要预测」) —
	 * however much inventory is loaded around it.
	 */
	it("says nothing at all, even with a full pool", () => {
		const empty = model();
		expect(empty.kind).toBe("empty");
		expect(empty.activeCardId).toBeNull();
		expect(empty.lead).toBe("");
		expect(empty.rest).toBe("");
		expect(empty.cells).toEqual([]);
		expect(empty.explore).toBeNull();
		expect(empty.mapUnitId).toBeNull();
	});
});

describe("the swipe contract", () => {
	/**
	 * One coherent read of ONE card id. The screen derives the model from
	 * `deck[activeIndex]`, which only moves on a committed swipe — so this is
	 * the assertion that everything the block shows came from the same card.
	 */
	it("reports the card every field was read from", () => {
		expect(model({ card: listing({ id: "listing-9" }) }).activeCardId).toBe(
			"listing-9",
		);
		expect(model({ card: RIVER_GREEN }).activeCardId).toBe(RIVER_GREEN.id);
		expect(model({ card: area() }).activeCardId).toBe(`area-${CANTON.id}`);
	});
});

describe("accessibility labels", () => {
	it("reads the whole line, and names what the map will show", () => {
		const m = model({ card: { ...RIVER_GREEN, glance: GLANCE } });
		expect(placeAccessibilityLabel(m)).toBe("Canton, Cherokee County");
		// The one place the card's name is needed: the button's own label.
		expect(mapAccessibilityLabel(m)).toBe("Show River Green on the map");
	});

	it("adds no comma of its own when the line has one part", () => {
		expect(placeAccessibilityLabel(model({ card: area() }))).toBe("Canton, GA");
	});

	it("gives each slot the width of what it holds (phase1110)", () => {
		const cell = (value: string, label: string) => ({ value, label });
		const schools = {
			value: "Good",
			label: "schools",
			topic: "schools" as const,
		};
		// A community's four: the schools last, each slot its own width.
		expect(
			figureSlotWidths([
				cell("$623K", "median price"),
				cell("2025", "year built"),
				cell("$135/mo", "HOA fee"),
				schools,
			]),
		).toEqual([78, 57, 75, 81]);
		// The width goes with what a slot holds, not where it stands.
		expect(
			figureSlotWidths([
				cell("$623K", "median price"),
				schools,
				cell("2025", "year built"),
				cell("$135/mo", "HOA fee"),
			]),
		).toEqual([78, 81, 57, 75]);
		// A city's three; a home's three on its film.
		expect(
			figureSlotWidths([
				cell("$435K", "median price"),
				cell("90.5%", "graduate in 4 years"),
				cell("13 min", "drive to the airport"),
			]),
		).toEqual([78, 115, 112]);
		expect(
			figureSlotWidths([
				cell("$1,100,000", "list price"),
				cell("6 · 6", "beds · baths"),
				cell("6,538", "sqft"),
			]),
		).toEqual([98, 75, 61]);
		// A home's four as its photos.
		expect(
			figureSlotWidths([
				cell("4", "beds"),
				cell("3.5", "baths"),
				cell("2,850", "sqft"),
				cell("1999", "built"),
			]),
		).toEqual([31, 35, 50, 45]);
		// One with no year on record keeps its three slots.
		expect(
			figureSlotWidths([
				cell("4", "beds"),
				cell("3", "baths"),
				cell("2,850", "sqft"),
			]),
		).toEqual([31, 35, 50]);
	});

	it("gives two figures, and rows it does not know, slots of one width", () => {
		const cell = (value: string, label: string) => ({ value, label });
		expect(
			figureSlotWidths([
				cell("$620K", "city median price"),
				cell("Top-rated", "schools"),
			]),
		).toBeNull();
		expect(
			figureSlotWidths([
				cell("90.5%", "graduate in 4 years"),
				cell("13 min", "drive to the airport"),
				cell("3 mi", "of beach"),
			]),
		).toBeNull();
		expect(figureSlotWidths([])).toBeNull();
	});

	it("puts the first figure on the left edge, the last on the right", () => {
		expect([0, 1, 2, 3].map((i) => figureSlotAlign(i, 4))).toEqual([
			"start",
			"center",
			"center",
			"end",
		]);
		expect([0, 1].map((i) => figureSlotAlign(i, 2))).toEqual(["start", "end"]);
		expect(figureSlotAlign(0, 1)).toBe("start");
	});

	it("reads a figure with what it is a figure of", () => {
		expect(
			cellAccessibilityLabel({ value: "$412K", label: "Canton homes" }),
		).toBe("$412K, Canton homes");
	});
});

describe("home figures", () => {
	it("prints price, beds · baths and square feet", () => {
		expect(
			homeCells(listing({ bedBathSqft: "4 bd · 3 ba · 2,910 sqft" })),
		).toEqual([
			{ value: "$540,000", label: "list price" },
			{ value: "4 · 3", label: "beds · baths" },
			{ value: "2,910", label: "sqft" },
		]);
		expect(model({ card: listing() }).cells).toHaveLength(2);
	});

	it("gives a photo home beds, baths and square feet, one to a cell", () => {
		expect(
			homeSpecCells(listing({ bedBathSqft: "4 bd · 3.5 ba · 2,910 sqft" })),
		).toEqual([
			{ value: "4", label: "beds" },
			{ value: "3.5", label: "baths" },
			{ value: "2,910", label: "sqft" },
		]);
		expect(homeSpecCells(listing({ bedBathSqft: "3 bd" }))).toEqual([
			{ value: "3", label: "beds" },
		]);
		expect(homeSpecCells(listing({ bedBathSqft: "" }))).toEqual([]);
		expect(
			homeSpecCells(listing({ bedBathSqft: "3 bd", yearBuilt: 1991 })),
		).toEqual([
			{ value: "3", label: "beds" },
			{ value: "1991", label: "built" },
		]);
	});

	it("leaves out what the listing does not have", () => {
		expect(homeCells(listing({ priceLabel: "", bedBathSqft: "3 bd" }))).toEqual(
			[{ value: "3", label: "beds" }],
		);
		expect(homeCells(listing({ bedBathSqft: "" }))).toEqual([
			{ value: "$540,000", label: "list price" },
		]);
	});
});

describe("deckNamed — a card in a place's own deck opens on its own name", () => {
	it("keeps a community's own name block, its city after it", () => {
		const named = [{ value: "$412K", label: "typical home" }];
		const card = { ...RIVER_GREEN, glance: { ...GLANCE, named } };
		expect(deckNamed(card, model({ card }))).toEqual({
			name: "River Green",
			where: "Canton",
			cells: named,
		});
	});

	it("names a community the server sent no own figures for", () => {
		const card = { ...RIVER_GREEN, glance: GLANCE };
		expect(deckNamed(card, model({ card }))).toEqual({
			name: "River Green",
			where: "Canton",
			cells: GLANCE.cells,
		});
	});

	it("names nothing else — a home carries its facts on its card", () => {
		expect(deckNamed(undefined, model())).toBeNull();
		expect(deckNamed(listing(), model({ card: listing() }))).toBeNull();
		expect(deckNamed(tradeoff(), model({ card: tradeoff() }))).toBeNull();
	});
});

describe("a home's own lines on its card", () => {
	it("says its figures in one line, the year last", () => {
		expect(
			homeSpecLine(
				listing({ bedBathSqft: "6 bd · 5 ba · 5,361 sqft", yearBuilt: 1997 }),
			),
		).toBe("6 beds · 5 baths · 5,361 sqft · Built 1997");
		expect(homeSpecLine(listing({ bedBathSqft: "" }))).toBe("");
	});

	it("says its whole address, the ZIP after the state", () => {
		expect(
			homeAddressLine(
				listing({
					address: "4410 Hollow Court",
					locality: "Suwanee, GA",
					zip: "30024",
				}),
			),
		).toBe("4410 Hollow Ct, Suwanee, GA 30024");
		expect(homeAddressLine(listing({ zip: "30024" }))).toBe("123 Oak St");
	});
});

describe("deckProgress (phase834)", () => {
	it("marks the homes passed, this one and the ones ahead", () => {
		expect(deckProgress(3, 5)).toEqual({
			kind: "segments",
			marks: ["seen", "seen", "now", "ahead", "ahead"],
		});
	});

	it("leaves nothing ahead on the last home", () => {
		expect(deckProgress(4, 4)).toEqual({
			kind: "segments",
			marks: ["seen", "seen", "seen", "now"],
		});
	});

	it("draws one bar past thirty homes", () => {
		expect(deckProgress(30, 30).kind).toBe("segments");
		expect(deckProgress(10, 40)).toEqual({ kind: "bar", share: 0.25 });
	});
});

describe("blockNamesCard (phase990)", () => {
	const named = {
		...GLANCE,
		named: GLANCE.cells,
	};

	it("names a community the server sends named figures for", () => {
		expect(blockNamesCard({ ...RIVER_GREEN, glance: named }, false)).toBe(true);
	});

	it("does not name a community without them, except in its deck", () => {
		expect(blockNamesCard(RIVER_GREEN, false)).toBe(false);
		expect(blockNamesCard(RIVER_GREEN, true)).toBe(true);
	});

	it("names a city on the feed but not in a place's deck", () => {
		expect(blockNamesCard(area(), false)).toBe(true);
		expect(blockNamesCard(area(), true)).toBe(false);
	});

	it("never names a home or a question for a film", () => {
		expect(blockNamesCard(listing(), false)).toBe(false);
		expect(blockNamesCard(tradeoff(), false)).toBe(false);
	});
});
