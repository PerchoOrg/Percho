/**
 * The pure reducers: a like, a question answered, a look inside a card, a card
 * left at once. Every weighting rule is asserted here.
 */
import { describe, expect, it } from "vitest";
import type {
	AreaCardV3,
	CommunityCardV3,
	ListingCardV3,
	TradeoffCardV3,
} from "./card-types";
import {
	DWELL_SATURATION_MS,
	EMPTY_SIGNALS,
	INTEREST_WEIGHT,
	INTEREST_WEIGHTS,
	SKIP_WEIGHT,
	applyDimRemoval,
	applyInterest,
	applyLike,
	applyScope,
	applySkip,
	applySwipe,
	geoSignalFor,
	revertLike,
	swipeWeight,
} from "./signals";

const city: AreaCardV3 = {
	kind: "area",
	id: "area-decatur",
	unit: {
		id: "city:decatur-ga",
		level: "city",
		name: "Decatur",
		state: "GA",
		centroid: { lat: 33.77, lng: -84.29 },
		communityCount: 12,
		sampleCommunityNames: ["Oakhurst"],
		stats: {},
	},
};

const listing: ListingCardV3 = {
	kind: "listing",
	id: "l-1",
	slug: "l-1",
	address: "1 Main St",
	priceLabel: "$520K",
	bedBathSqft: "3 bd · 2 ba",
	heroUrl: "hero",
	geoUnitId: "city:decatur-ga",
};

const community: CommunityCardV3 = {
	kind: "community",
	id: "c-oakhurst",
	slug: "oakhurst",
	name: "Oakhurst",
	city: "Decatur",
	state: "GA",
	heroUrl: "hero",
	geoUnitId: "city:decatur-ga",
};

const tradeoff: TradeoffCardV3 = {
	kind: "tradeoff",
	theme: "layout",
	axis: "test",
	prompt: "Which one?",
	id: "to-yard-vs-commute",
	left: { label: "Bigger yard", support: "Bigger yard", dim: "outdoors" },
	right: {
		label: "Shorter commute",
		support: "Shorter commute",
		dim: "walkable",
	},
};

/** The city, as its card's heart hands it over. */
const cityPlace = {
	id: city.id,
	kind: "area" as const,
	geoUnitId: city.unit.id,
	level: city.unit.level,
};

describe("applyLike", () => {
	it("a home is among the liked, and its city is credited", () => {
		const s = applyLike(EMPTY_SIGNALS, listing);
		expect(s.likedListingIds).toEqual(["l-1"]);
		expect(geoSignalFor(s, "city:decatur-ga")?.right).toBe(1);
	});

	it("so is a community", () => {
		const s = applyLike(EMPTY_SIGNALS, community);
		expect(s.likedCommunityIds).toEqual(["c-oakhurst"]);
		expect(geoSignalFor(s, "city:decatur-ga")?.right).toBe(1);
	});

	it("credits the attention it carried, and is not a swipe", () => {
		const s = applyLike(EMPTY_SIGNALS, { ...listing, weight: 2 });
		expect(geoSignalFor(s, "city:decatur-ga")?.right).toBe(2);
		expect(s.swipesInStage).toBe(0);
	});

	it("keeps a city hearted on its own card apart from its tally", () => {
		const s = applyLike(EMPTY_SIGNALS, cityPlace);
		expect(s.likedAreaIds).toEqual(["city:decatur-ga"]);
		expect(geoSignalFor(s, "city:decatur-ga")?.right).toBe(1);
		// A liked community raises the same tally and is not a liked city.
		expect(applyLike(EMPTY_SIGNALS, community).likedAreaIds ?? []).toEqual([]);
	});

	it("lists a place once however often it is given", () => {
		const s = applyLike(applyLike(EMPTY_SIGNALS, community), community);
		expect(s.likedCommunityIds).toEqual(["c-oakhurst"]);
	});
});

describe("revertLike", () => {
	it("undoes a like exactly, whatever it weighed", () => {
		for (const place of [listing, community, cityPlace]) {
			const like = { ...place, weight: 1.5 };
			const back = revertLike(applyLike(EMPTY_SIGNALS, like), like);
			expect(back.likedListingIds).toEqual([]);
			expect(back.likedCommunityIds).toEqual([]);
			expect(back.likedAreaIds ?? []).toEqual([]);
			// The emptied unit leaves no entry to rank on.
			expect(back.geo).toEqual([]);
		}
	});

	it("leaves another unit's tally, and the cards left at once, alone", () => {
		let s = applyLike(EMPTY_SIGNALS, { ...listing, geoUnitId: "city:x" });
		s = applySkip(applyLike(s, cityPlace), city);
		s = revertLike(s, { ...listing, geoUnitId: "city:x" });
		expect(s.geo).toEqual([
			{
				unitId: "city:decatur-ga",
				level: "city",
				right: 1,
				left: SKIP_WEIGHT,
			},
		]);
	});

	it("never drives a tally negative when taken back twice", () => {
		const once = revertLike(applyLike(EMPTY_SIGNALS, listing), listing);
		expect(revertLike(once, listing).geo).toEqual([]);
	});
});

describe("applySwipe — tradeoff records preference dims (§1.6)", () => {
	it("boosts the chosen dim and softly downweights the discarded one", () => {
		const s = applySwipe(EMPTY_SIGNALS, tradeoff, "right");
		expect(s.dims.walkable).toBe(1);
		expect(s.dims.outdoors).toBe(-0.5);
	});

	it("does not touch geo or community lists", () => {
		const s = applySwipe(EMPTY_SIGNALS, tradeoff, "left");
		expect(s.likedListingIds).toEqual([]);
		expect(s.likedCommunityIds).toEqual([]);
		expect(s.geo).toEqual([]);
	});
});

describe("purity", () => {
	it("never mutates the input state", () => {
		const before = structuredClone(EMPTY_SIGNALS);
		applyLike(EMPTY_SIGNALS, community);
		applySwipe(EMPTY_SIGNALS, tradeoff, "left");
		expect(EMPTY_SIGNALS).toEqual(before);
	});

	it("counts the answers in the session", () => {
		const s = applySwipe(EMPTY_SIGNALS, tradeoff, "left");
		expect(s.swipesInStage).toBe(1);
	});
});

describe("tradeoffCount", () => {
	it("counts answered trade-offs regardless of direction", () => {
		let s = applySwipe(EMPTY_SIGNALS, tradeoff, "right");
		s = applySwipe(s, tradeoff, "left");
		expect(s.tradeoffCount).toBe(2);
	});

	it("survives state persisted before the field existed", () => {
		const legacy = { ...EMPTY_SIGNALS };
		// biome-ignore lint/performance/noDelete: simulating a rehydrated pre-field snapshot is the test
		delete (legacy as Record<string, unknown>).tradeoffCount;
		expect(applySwipe(legacy, tradeoff, "right").tradeoffCount).toBe(1);
	});

	it("does not move on a like", () => {
		expect(applyLike(EMPTY_SIGNALS, listing).tradeoffCount ?? 0).toBe(0);
	});
});

describe("applyDimRemoval — the You tab's 'No, remove'", () => {
	it("drops the dim outright", () => {
		const s = applySwipe(EMPTY_SIGNALS, tradeoff, "right");
		expect(s.dims.walkable).toBe(1);
		const corrected = applyDimRemoval(s, "walkable");
		expect("walkable" in corrected.dims).toBe(false);
		// The discarded side's downweight is untouched — it is separate evidence.
		expect(corrected.dims.outdoors).toBe(-0.5);
	});

	it("is a no-op for a dim with no evidence", () => {
		expect(applyDimRemoval(EMPTY_SIGNALS, "quiet")).toBe(EMPTY_SIGNALS);
	});
});

/**
 * phase140 — the explicit scope pick and its inverse, plus "Bring back".
 */
describe("applyScope", () => {
	it("records the pick without touching swipe-derived geo", () => {
		const swiped = applyLike(EMPTY_SIGNALS, cityPlace);
		const next = applyScope(swiped, {
			unitId: "city:duluth-ga",
			name: "Duluth",
		});
		expect(next.scope).toEqual({ unitId: "city:duluth-ga", name: "Duluth" });
		// The observation and the statement are separate facts.
		expect(next.geo).toEqual(swiped.geo);
	});

	it("clears the pick on null, leaving no empty scope object behind", () => {
		const picked = applyScope(EMPTY_SIGNALS, {
			unitId: "city:duluth-ga",
			name: "Duluth",
		});
		const cleared = applyScope(picked, null);
		expect(cleared.scope).toBeUndefined();
		expect("scope" in cleared).toBe(false);
	});
});

describe("swipeWeight — attention scales the tally (§1.7)", () => {
	it("no dwell means weight 1 — every legacy call keeps its meaning", () => {
		expect(swipeWeight(undefined)).toBe(1);
		expect(swipeWeight(-50)).toBe(1);
	});

	it("runs linearly from 0.5 (flick) to 2 (saturated)", () => {
		expect(swipeWeight(0)).toBe(0.5);
		expect(swipeWeight(DWELL_SATURATION_MS / 2)).toBe(1.25);
		expect(swipeWeight(DWELL_SATURATION_MS)).toBe(2);
		// Past saturation adds nothing — the buyer went to make coffee.
		expect(swipeWeight(DWELL_SATURATION_MS * 100)).toBe(2);
	});
});

describe("applyInterest — a look inside a card, short of a like (phase414)", () => {
	it("credits a city's own unit with half a like", () => {
		const s = applyInterest(EMPTY_SIGNALS, city);
		expect(geoSignalFor(s, "city:decatur-ga")).toMatchObject({
			right: INTEREST_WEIGHT,
			left: 0,
		});
	});

	it("credits the city a community sits in, and likes nothing", () => {
		const s = applyInterest(EMPTY_SIGNALS, community);
		expect(geoSignalFor(s, "city:decatur-ga")?.right).toBe(INTEREST_WEIGHT);
		expect(s.likedCommunityIds).toEqual([]);
	});

	it("is not a swipe", () => {
		const s = applyInterest(EMPTY_SIGNALS, community);
		expect(s.swipesInStage).toBe(0);
	});

	it("adds to what a like already said", () => {
		const liked = applyLike(EMPTY_SIGNALS, community);
		const s = applyInterest(liked, community);
		expect(geoSignalFor(s, "city:decatur-ga")?.right).toBe(1 + INTEREST_WEIGHT);
	});

	it("credits no tally for a card with no place, and leaves a trade-off alone", () => {
		const { geoUnitId: _none, ...nowhere } = community;
		expect(applyInterest(EMPTY_SIGNALS, nowhere).geo).toEqual([]);
		expect(applyInterest(EMPTY_SIGNALS, tradeoff)).toBe(EMPTY_SIGNALS);
	});
});

describe("interest by card, the quick skip and liked cities (phase425)", () => {
	it("remembers which card was looked into, and how much", () => {
		const s = applyInterest(EMPTY_SIGNALS, community, INTEREST_WEIGHTS.share);
		expect(s.interest).toEqual({ [community.id]: INTEREST_WEIGHTS.share });
		expect(geoSignalFor(s, "city:decatur-ga")?.right).toBe(
			INTEREST_WEIGHTS.share,
		);
	});

	it("never lets looking be worth more than a like", () => {
		let s = EMPTY_SIGNALS;
		for (const kind of ["share", "explore", "figure", "deck"] as const) {
			s = applyInterest(s, community, INTEREST_WEIGHTS[kind]);
		}
		expect(s.interest?.[community.id]).toBe(1);
	});

	it("counts a quick skip a sixth of a like against the card and its city", () => {
		const s = applySkip(EMPTY_SIGNALS, community);
		expect(s.interest?.[community.id]).toBe(-SKIP_WEIGHT);
		expect(geoSignalFor(s, "city:decatur-ga")).toMatchObject({
			right: 0,
			left: SKIP_WEIGHT,
		});
		expect(s.swipesInStage).toBe(0);
		expect(applySkip(EMPTY_SIGNALS, tradeoff)).toBe(EMPTY_SIGNALS);
	});
});
