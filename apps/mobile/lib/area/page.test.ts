import type { AreaDetailDTO, AreaFactGroup } from "@percho/shared/area";
import { describe, expect, it } from "vitest";
import { allFacts, areaCitySlugs, areaTiles, figureSources } from "./page";

const fact = (line: string) => ({ line, why: "why", source: "https://x.org" });
const group = (
	topic: AreaFactGroup["topic"],
	good = 1,
	watch = 0,
): AreaFactGroup => ({
	topic,
	good: Array.from({ length: good }, (_, i) => fact(`${topic} good ${i}`)),
	watch: Array.from({ length: watch }, (_, i) => fact(`${topic} watch ${i}`)),
});

const FIGURES: AreaDetailDTO["figures"] = [
	{ value: "$403K", label: "median price", source: "Zillow" },
	{ value: "32 min", label: "avg commute", source: "Census ACS" },
	{ value: "47", label: "days at 90°F", source: "NOAA" },
	{ value: "116", label: "wet days a year", source: "NOAA" },
];
const PARTS: AreaDetailDTO["parts"] = [
	{
		name: "Northside",
		knownFor: "Schools and new homes.",
		cities: [{ name: "Alpharetta", slug: "alpharetta-ga" }, { name: "Milton" }],
	},
	{ name: "Intown", knownFor: "Old streets.", cities: [] },
	{ name: "Southside", knownFor: "The airport.", cities: [] },
];
const without = (label: string) => FIGURES.filter((f) => f.label !== label);
const face = (d: Parameters<typeof areaTiles>[0]) =>
	areaTiles(d).map((t) => [t.key, t.figure, t.line]);

describe("figureSources", () => {
	it("names each source once, in the figures' order", () => {
		expect(
			figureSources([
				...FIGURES.slice(0, 3),
				{ value: "116", label: "wet days a year", source: " NOAA " },
				{ value: "1", label: "x", source: "" },
			]),
		).toEqual(["Zillow", "Census ACS", "NOAA"]);
	});
});

describe("allFacts", () => {
	it("is every group's facts as one, in the groups' order", () => {
		const all = allFacts([group("homes", 1, 1), group("life", 2, 1)]);
		expect(all.good.map((f) => f.line)).toEqual([
			"homes good 0",
			"life good 0",
			"life good 1",
		]);
		expect(all.watch.map((f) => f.line)).toEqual([
			"homes watch 0",
			"life watch 0",
		]);
		expect(allFacts([])).toEqual({ good: [], watch: [] });
	});
});

const DETAIL: NonNullable<AreaDetailDTO["detail"]> = {
	priceByCounty: {
		rows: [
			{ name: "Forsyth County", value: 649000 },
			{ name: "Fulton County", value: 1_250_000 },
		],
		source: "Realtor.com, November 2026",
	},
	commuteByCounty: {
		rows: [
			{ name: "Paulding County", minutes: 40.6 },
			{ name: "Fulton County", minutes: 28.4 },
		],
		source: "Census ACS 2024",
	},
	months: {
		rows: Array.from({ length: 12 }, (_, i) => ({
			month: i + 1,
			high: 52.3 + i,
			low: 33.6 + i,
			wetDays: 10.4,
		})),
		source: "NOAA normals 1991–2020",
	},
};

describe("areaTiles", () => {
	it("draws the four, each a figure and a line, and none for Schools or Life", () => {
		expect(face({ figures: FIGURES, parts: PARTS, detail: DETAIL })).toEqual([
			["where", "3 parts", "Northside · Intown"],
			["cost", "$403K", "median price"],
			["commute", "32 min", "avg commute"],
			["weather", "47 days", "at 90°F · 116 wet days a year"],
		]);
	});

	it("says one part as one", () => {
		expect(face({ figures: [], parts: PARTS.slice(0, 1) })).toEqual([
			["where", "1 part", "Northside"],
		]);
	});

	it("gives each sheet its parts, its figures and the detail behind them", () => {
		const sheets = Object.fromEntries(
			areaTiles({ figures: FIGURES, parts: PARTS, detail: DETAIL }).map((t) => [
				t.key,
				t.sheet,
			]),
		);
		expect(sheets.where).toEqual({ parts: PARTS, figures: [] });
		expect(sheets.cost?.figures.map((f) => f.label)).toEqual(["median price"]);
		expect(sheets.cost?.rows).toEqual({
			caption: "By county",
			rows: [
				{ name: "Forsyth County", value: "$649K" },
				{ name: "Fulton County", value: "$1.3M" },
			],
			source: "Realtor.com, November 2026",
		});
		expect(sheets.commute?.figures.map((f) => f.source)).toEqual([
			"Census ACS",
		]);
		expect(sheets.commute?.rows?.rows).toEqual([
			{ name: "Paulding County", value: "41 min" },
			{ name: "Fulton County", value: "28 min" },
		]);
		expect(sheets.weather?.figures.map((f) => f.label)).toEqual([
			"days at 90°F",
			"wet days a year",
		]);
		expect(sheets.weather?.months?.rows).toHaveLength(12);
		expect(sheets.weather?.months?.rows[0]).toEqual({
			month: "Jan",
			high: "52°",
			low: "34°",
			wetDays: "10",
		});
		expect(sheets.weather?.months?.rows[11]?.month).toBe("Dec");
		expect(sheets.weather?.months?.source).toBe("NOAA normals 1991–2020");
	});

	it("opens the figure and its source alone where the detail did not come", () => {
		const tiles = areaTiles({ figures: FIGURES, parts: [] });
		expect(tiles.map((t) => t.key)).toEqual(["cost", "commute", "weather"]);
		for (const t of tiles) {
			expect(t.sheet.figures.length).toBeGreaterThan(0);
			expect(t.sheet.rows).toBeUndefined();
			expect(t.sheet.months).toBeUndefined();
		}
		// A detail with no row is no detail.
		const empty = areaTiles({
			figures: FIGURES,
			parts: [],
			detail: { priceByCounty: { rows: [], source: "x" } },
		});
		expect(empty[0]?.sheet.rows).toBeUndefined();
	});

	it("drops a tile with neither figure nor detail", () => {
		expect(
			face({ figures: without("median price"), parts: [] }).map((t) => t[0]),
		).toEqual(["commute", "weather"]);
		expect(
			face({ figures: without("avg commute"), parts: [] }).map((t) => t[0]),
		).toEqual(["cost", "weather"]);
		expect(areaTiles({ figures: [], parts: [] })).toEqual([]);
	});

	it("keeps a tile whose detail came without its figure, and says how much there is", () => {
		expect(face({ figures: [], parts: [], detail: DETAIL })).toEqual([
			["cost", "2 counties", "median price"],
			["commute", "2 counties", "avg commute"],
			["weather", "12 months", "By month"],
		]);
	});

	it("has no face that counts facts, and no fact in any sheet", () => {
		for (const t of areaTiles({
			figures: FIGURES,
			parts: PARTS,
			detail: DETAIL,
		})) {
			expect(t.figure).not.toMatch(/facts?$/);
			expect(Object.keys(t.sheet)).not.toContain("facts");
		}
	});

	it("says the weather with the one figure it has", () => {
		expect(face({ figures: without("wet days a year"), parts: [] })[2]).toEqual(
			["weather", "47 days", "at 90°F"],
		);
		const wet = areaTiles({ figures: without("days at 90°F"), parts: [] })[2];
		expect([wet?.figure, wet?.line]).toEqual(["116", "wet days a year"]);
		expect(wet?.sheet.figures).toHaveLength(1);
	});
});

describe("areaCitySlugs", () => {
	it("is the cities with a page, in the parts' order, each once", () => {
		expect(
			areaCitySlugs([
				...PARTS,
				{
					name: "East",
					knownFor: "",
					cities: [
						{ name: "Decatur", slug: "decatur-ga" },
						{ name: "Alpharetta", slug: "alpharetta-ga" },
					],
				},
			]),
		).toEqual(["alpharetta-ga", "decatur-ga"]);
		expect(areaCitySlugs([])).toEqual([]);
	});
});
