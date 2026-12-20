import { describe, expect, it } from "vitest";
import {
	builtLine,
	homeFactRows,
	homeKindsLine,
	homesFinding,
	sizeLine,
} from "./home-facts";

/** Windward, as counted on 2026-12-07. */
const WINDWARD = {
	sales: 129,
	since: "2024-12",
	kinds: ["house" as const],
	built: { lo: 1986, mid: 1996, hi: 2000 },
	sqft: { lo: 2524, mid: 3896, hi: 7346 },
	lotAcres: { lo: 0.2, mid: 0.41, hi: 0.78 },
	duesMonthly: 81,
	amenities: [
		"pool" as const,
		"tennis" as const,
		"playground" as const,
		"lake" as const,
	],
};

describe("homeFactRows", () => {
	it("prints what most homes here are, as ranges", () => {
		expect(homeFactRows(WINDWARD)).toEqual([
			{ label: "Homes", value: "Houses" },
			{ label: "Built", value: "1986 – 2000" },
			{ label: "Size", value: "2,500 – 7,300 sq ft" },
			{ label: "Lot", value: "0.2 – 0.8 acre" },
			{ label: "HOA dues", value: "about $80 a month" },
			{ label: "Shared", value: "Pool, tennis, playground, lake" },
		]);
	});

	it("leaves out what the sales do not say", () => {
		expect(
			homeFactRows({ sales: 6, since: "2024-12", kinds: [], amenities: [] }),
		).toEqual([]);
	});

	it("says one figure when both ends are the same, and keeps a small lot's decimals", () => {
		const fresh = {
			...WINDWARD,
			kinds: ["townhome" as const, "house" as const, "condo" as const],
			built: { lo: 2024, mid: 2024, hi: 2024 },
			lotAcres: { lo: 0.03, mid: 0.04, hi: 0.12 },
		};
		expect(builtLine(fresh)).toBe("2024");
		expect(homeKindsLine(fresh)).toBe("Townhomes, houses and condos");
		expect(homeFactRows(fresh).find((r) => r.label === "Lot")?.value).toBe(
			"0.03 – 0.1 acre",
		);
		expect(sizeLine(fresh)).toBe("2,500 – 7,300 sq ft");
	});
});

describe("homesFinding", () => {
	// phase1083: the page's tile is one figure over one line.
	it("says when the homes were built, over which kinds they are", () => {
		expect(homesFinding(WINDWARD)).toEqual({
			figure: "1986 – 2000",
			line: "built · houses",
		});
	});

	it("falls back to the kinds over their size, then to the size alone", () => {
		const { built: _built, ...undated } = WINDWARD;
		expect(homesFinding(undated)).toEqual({
			figure: "Houses",
			line: "2,500 – 7,300 sq ft",
		});
		expect(homesFinding({ ...undated, kinds: [] })).toEqual({
			figure: "2,500 – 7,300 sq ft",
		});
		expect(
			homesFinding({ sales: 6, since: "2024-12", kinds: [], amenities: [] }),
		).toBeNull();
	});
});
