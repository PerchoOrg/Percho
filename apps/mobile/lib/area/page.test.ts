import type { AreaDetailDTO, AreaFactGroup } from "@percho/shared/area";
import { describe, expect, it } from "vitest";
import { allFacts, areaTiles, figureSources } from "./page";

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

describe("areaTiles", () => {
	it("draws the six, each a figure and a line", () => {
		expect(
			face({
				figures: FIGURES,
				parts: PARTS,
				facts: [group("schools", 3, 1), group("life", 0, 1)],
			}),
		).toEqual([
			["where", "3 parts", "Northside · Intown"],
			["cost", "$403K", "median price"],
			["commute", "32 min", "avg commute"],
			["weather", "47 days", "at 90°F · 116 wet days a year"],
			["schools", "4 facts", "schools good 0"],
			["life", "1 fact", "life watch 0"],
		]);
	});

	it("says one part as one", () => {
		expect(face({ figures: [], parts: PARTS.slice(0, 1), facts: [] })).toEqual([
			["where", "1 part", "Northside"],
		]);
	});

	it("gives each sheet its parts, its figures and its topics' facts", () => {
		const facts = [
			group("sides"),
			group("homes"),
			group("work"),
			group("getting-about", 0, 1),
			group("costs"),
			group("weather"),
		];
		const sheets = Object.fromEntries(
			areaTiles({ figures: FIGURES, parts: PARTS, facts }).map((t) => [
				t.key,
				t.sheet,
			]),
		);
		expect(sheets.where?.parts).toBe(PARTS);
		expect(sheets.where?.facts.good.map((f) => f.line)).toEqual([
			"sides good 0",
		]);
		expect(sheets.cost?.figures.map((f) => f.label)).toEqual(["median price"]);
		// In the order the groups arrive, not the order the tile names them.
		expect(sheets.cost?.facts.good.map((f) => f.line)).toEqual([
			"homes good 0",
			"costs good 0",
		]);
		expect(sheets.commute?.figures.map((f) => f.source)).toEqual([
			"Census ACS",
		]);
		expect(sheets.commute?.facts).toEqual({
			good: [fact("work good 0")],
			watch: [fact("getting-about watch 0")],
		});
		expect(sheets.weather?.figures.map((f) => f.label)).toEqual([
			"days at 90°F",
			"wet days a year",
		]);
		expect(sheets.weather?.facts.good).toHaveLength(1);
		expect(sheets.schools).toBeUndefined();
	});

	it("drops a tile whose figure is missing and whose topic has no fact", () => {
		expect(
			face({ figures: without("median price"), parts: [], facts: [] }).map(
				(t) => t[0],
			),
		).toEqual(["commute", "weather"]);
		expect(
			face({ figures: without("avg commute"), parts: [], facts: [] }).map(
				(t) => t[0],
			),
		).toEqual(["cost", "weather"]);
	});

	it("counts the topic's facts where the figure is missing", () => {
		expect(
			face({
				figures: without("median price"),
				parts: [],
				facts: [group("costs", 1, 1)],
			})[0],
		).toEqual(["cost", "2 facts", "costs good 0"]);
		expect(
			face({ figures: [], parts: [], facts: [group("sides", 0, 1)] }),
		).toEqual([["where", "1 fact", "sides watch 0"]]);
	});

	it("says the weather with the one figure it has", () => {
		expect(
			face({ figures: without("wet days a year"), parts: [], facts: [] })[2],
		).toEqual(["weather", "47 days", "at 90°F"]);
		const wet = areaTiles({
			figures: without("days at 90°F"),
			parts: [],
			facts: [],
		})[2];
		expect([wet?.figure, wet?.line]).toEqual(["116", "wet days a year"]);
		expect(wet?.sheet.figures).toHaveLength(1);
	});

	it("has no tile for an empty group, and none for an empty area", () => {
		expect(
			face({ figures: [], parts: [], facts: [group("schools", 0, 0)] }),
		).toEqual([]);
		expect(areaTiles({ figures: [], parts: [], facts: [] })).toEqual([]);
	});
});
