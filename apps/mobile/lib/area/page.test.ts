import type { AreaFactGroup } from "@percho/shared/area";
import { describe, expect, it } from "vitest";
import { factGroupTitle, factSections, figureSources } from "./page";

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

describe("figureSources", () => {
	it("names each source once, in the figures' order", () => {
		expect(
			figureSources([
				{ value: "$403K", label: "median price", source: "Zillow" },
				{ value: "32 min", label: "avg commute", source: "Census ACS" },
				{ value: "47", label: "days at 90°F", source: "NOAA" },
				{ value: "116", label: "wet days a year", source: " NOAA " },
				{ value: "1", label: "x", source: "" },
			]),
		).toEqual(["Zillow", "Census ACS", "NOAA"]);
	});
});

describe("factGroupTitle", () => {
	it("is the shared heading, and the topic itself for one not known", () => {
		expect(factGroupTitle("getting-about")).toBe("Getting around");
		expect(factGroupTitle("sides")).toBe("Where to live");
		expect(factGroupTitle("later")).toBe("later");
	});
});

describe("factSections", () => {
	it("puts the sides with the parts and keeps the rest in their order", () => {
		const facts = [group("homes"), group("sides", 0, 2), group("life")];
		const { sides, rest } = factSections(facts, true);
		expect(sides?.topic).toBe("sides");
		expect(rest.map((g) => g.topic)).toEqual(["homes", "life"]);
	});

	it("leaves the sides a group of their own when there are no parts", () => {
		const { sides, rest } = factSections(
			[group("sides"), group("homes")],
			false,
		);
		expect(sides).toBeNull();
		expect(rest.map((g) => g.topic)).toEqual(["sides", "homes"]);
	});

	it("prints no group without a fact", () => {
		expect(factSections([group("work", 0, 0)], true)).toEqual({
			sides: null,
			rest: [],
		});
		expect(factSections([], false)).toEqual({ sides: null, rest: [] });
	});
});
