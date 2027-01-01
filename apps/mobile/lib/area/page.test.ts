import type { AreaDetailDTO, AreaFactGroup } from "@percho/shared/area";
import { describe, expect, it } from "vitest";
import { allFacts, figureSources } from "./page";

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
