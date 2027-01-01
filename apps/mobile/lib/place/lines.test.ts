import { describe, expect, it } from "vitest";
import {
	cityLines,
	communityLines,
	figuresLine,
	glanceFigures,
	homeLines,
	moneyShort,
	rangeShort,
	tileLines,
} from "./lines";

const NB = " ";
const glance = {
	place: { lead: "Suwanee, GA", rest: "Forsyth County" },
	cells: [
		{ value: "$645K", label: "median asking price", topic: "potential" },
		{ value: "A+", label: "schools", topic: "schools" },
		{ value: "11 min", label: "to GA-400", topic: "convenience" },
	],
} as const;

describe("moneyShort / rangeShort", () => {
	it("prints K under a million and one decimal over", () => {
		expect(moneyShort(535_000)).toBe("$535K");
		expect(moneyShort(2_075_000)).toBe("$2.1M");
		expect(moneyShort(1_000_000)).toBe("$1M");
		expect(moneyShort(999_600)).toBe("$1M");
	});

	it("joins a range with a bare dash, one figure when the ends match", () => {
		expect(rangeShort({ lo: 535_000, hi: 745_500 })).toBe("$535K–$746K");
		expect(rangeShort({ lo: 2_075_000, hi: 3_630_750 })).toBe("$2.1M–$3.6M");
		expect(rangeShort({ lo: 600_000, hi: 600_400 })).toBe("$600K");
	});
});

describe("glanceFigures", () => {
	it("takes the price apart and labels the rest, each kept whole", () => {
		expect(glanceFigures(glance as never)).toEqual({
			price: "$645K",
			figures: [`A+${NB}schools`, `11${NB}min${NB}to${NB}GA-400`],
		});
	});

	it("is empty with no glance", () => {
		expect(glanceFigures(undefined)).toEqual({ figures: [] });
	});
});

describe("communityLines", () => {
	it("prints the range over the card's single price", () => {
		const l = communityLines({
			name: "Aberdeen",
			city: "Suwanee",
			state: "GA",
			priceRange: { lo: 535_000, hi: 745_500 },
			glance: glance as never,
		});
		expect(l.name).toBe("Aberdeen");
		expect(l.where).toBe("Suwanee, GA");
		expect(l.price).toBe("$535K–$746K");
		expect(l.figures).toHaveLength(2);
	});

	it("falls back to the card's price, and to none", () => {
		expect(
			communityLines({ name: "X", city: "Suwanee", glance: glance as never })
				.price,
		).toBe("$645K");
		expect(communityLines({ name: "X", city: "Suwanee", state: "GA" })).toEqual(
			{ name: "X", where: "Suwanee, GA", figures: [] },
		);
	});
});

describe("cityLines", () => {
	it("says the county, worded or bare", () => {
		expect(
			cityLines({ name: "Suwanee", county: "Gwinnett", state: "GA" }).where,
		).toBe("Gwinnett County, GA");
		expect(
			cityLines({ name: "Suwanee", county: "Gwinnett County", state: "GA" })
				.where,
		).toBe("Gwinnett County, GA");
		expect(cityLines({ name: "Suwanee", state: "GA" }).where).toBe(
			"Suwanee, GA",
		);
	});
});

describe("homeLines", () => {
	it("names the home by its address and prints its asking price whole", () => {
		const l = homeLines({
			address: "1234 Oak Ridge Dr",
			city: "Suwanee",
			state: "GA",
			price: 685_000,
			beds: 4,
			baths: 3,
			sqft: 2853,
		});
		expect(l).toEqual({
			name: "1234 Oak Ridge Dr",
			where: "Suwanee, GA",
			price: "$685,000",
			figures: [`4${NB}bd`, `3${NB}ba`, `2,853${NB}sqft`],
		});
		expect(figuresLine(l)).toBe(
			`$685,000 · 4${NB}bd · 3${NB}ba · 2,853${NB}sqft`,
		);
	});
});

describe("tileLines", () => {
	it("keeps a place's price alone, a home's beds and baths with it", () => {
		const c = communityLines({
			name: "Aberdeen",
			city: "Suwanee",
			glance: glance as never,
		});
		expect(tileLines(c, "community")).toEqual({ ...c, figures: [] });
		const h = homeLines({
			address: "a",
			city: "b",
			beds: 4,
			baths: 3,
			sqft: 1,
		});
		expect(tileLines(h, "listing").figures).toHaveLength(2);
	});
});
