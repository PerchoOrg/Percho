import { describe, expect, it } from "vitest";
import type { ListingDetailDTO } from "./detail-dto";
import {
	areaLine,
	bathsLabel,
	costNotes,
	formatDay,
	historyRows,
	insideRows,
	layoutRows,
	outsideRows,
	priceCut,
	schoolRows,
} from "./home";

const base: ListingDetailDTO = {
	id: "1",
	slug: "s",
	address: "1234 Sample Ln",
	city: "Suwanee",
	state: "GA",
	price: 735000,
	baths: 4,
	photos: [],
	comps: { cohortLabel: "Suwanee", pricesUsd: [] },
};

const home = {
	listedOn: "2026-11-20",
	originalPrice: 749000,
	previousPrice: 749000,
	priceChangedOn: "2026-11-28",
	bathsFull: 3,
	bathsHalf: 1,
	levels: {
		upper: { beds: 3, fullBaths: 2, halfBaths: 0 },
		main: { beds: 1, fullBaths: 1, halfBaths: 1 },
	},
	aboveGradeSqft: 2910,
	taxAnnualUsd: 7848,
	taxYear: 2026,
	hoa: {
		annualUsd: 2200,
		includes: ["Swim", "Tennis"],
		initiationFeeUsd: 1500,
	},
	garageSpaces: 3,
	fireplaces: 2,
	features: {
		kitchen: ["Kitchen Island", "Stone Counters", "Pantry", "Breakfast Bar"],
		basement: ["Finished", "Daylight", "Bath"],
		fireplace: ["Family Room"],
		parking: ["Garage Door Opener"],
	},
	schools: { elementary: "Sample", high: "Other High" },
};

describe("formatDay", () => {
	it("prints the day as written", () => {
		expect(formatDay("2026-11-28")).toBe("Nov 28, 2026");
		expect(formatDay("2026-01-01")).toBe("Jan 1, 2026");
		expect(formatDay("soon")).toBeUndefined();
		expect(formatDay(undefined)).toBeUndefined();
	});
});

describe("the head", () => {
	it("counts a half bath as half", () => {
		expect(bathsLabel({ ...base, home })).toBe("3.5 ba");
		expect(bathsLabel(base)).toBe("4 ba");
	});

	it("names a cut only when the price came down", () => {
		expect(priceCut({ ...base, home })).toEqual({
			amountUsd: 14000,
			on: "Nov 28, 2026",
		});
		expect(priceCut({ ...base, price: 749000, home })).toBeUndefined();
		expect(priceCut(base)).toBeUndefined();
	});
});

describe("layoutRows", () => {
	it("lists the floors from the top, the lower one with its finish", () => {
		expect(layoutRows(home)).toEqual([
			{ level: "upper", label: "Upper", value: "3 bd · 2 ba" },
			{ level: "main", label: "Main", value: "1 bd · 1.5 ba" },
			{ level: "lower", label: "Lower", value: "Finished, Daylight" },
		]);
		expect(layoutRows(undefined)).toEqual([]);
		expect(layoutRows({})).toEqual([]);
	});

	it("gives the areas it has", () => {
		expect(areaLine(home)).toBe("2,910 sqft above ground");
		expect(areaLine({})).toBeUndefined();
	});
});

describe("feature rows", () => {
	it("shows three of a list and counts the rest", () => {
		expect(insideRows(home)).toEqual([
			{ label: "Kitchen", value: "Kitchen Island, Stone Counters, Pantry, +1" },
			{ label: "Fireplaces", value: "2 · Family Room" },
		]);
	});

	it("puts the garage with the parking", () => {
		expect(outsideRows(home)).toEqual([
			{ label: "Parking", value: "3 garage spaces · Garage Door Opener" },
		]);
		expect(outsideRows({})).toEqual([]);
	});
});

describe("costNotes", () => {
	it("says where the tax and the HOA figures come from", () => {
		expect(costNotes(home)).toEqual([
			"Property tax: $7,848 in 2026, from the listing.",
			"HOA: $2,200 a year · covers Swim, Tennis · $1,500 one-time initiation fee.",
		]);
		expect(costNotes({})).toEqual([]);
	});
});

describe("schoolRows", () => {
	it("adds our figure only to a school that is plainly the same one", () => {
		const rows = schoolRows({
			...base,
			home,
			schools: [
				{
					level: "elementary",
					name: "Sample Elementary School",
					distanceKm: 1,
					assigned: false,
					proficiencyPct: 61.6,
				},
				{
					level: "high",
					name: "Nearest High School",
					distanceKm: 3,
					assigned: false,
					proficiencyPct: 70,
				},
			],
		});
		expect(rows).toEqual([
			{ level: "Elementary", name: "Sample", note: "62% proficient" },
			{ level: "High", name: "Other High" },
		]);
	});
});

describe("historyRows", () => {
	it("runs newest first", () => {
		expect(historyRows({ ...base, home })).toEqual([
			{ priceUsd: 735000, what: "price lowered", on: "Nov 28, 2026" },
			{ priceUsd: 749000, what: "listed", on: "Nov 20, 2026" },
		]);
	});

	it("is one row for a home whose price has not moved", () => {
		expect(historyRows({ ...base, price: 749000, home })).toEqual([
			{ priceUsd: 749000, what: "listed", on: "Nov 20, 2026" },
		]);
		expect(historyRows(base)).toEqual([]);
	});
});
