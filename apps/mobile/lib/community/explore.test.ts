import { usdShort } from "@percho/shared/money";
import { topShare } from "@percho/shared/rank-share";
import { describe, expect, it } from "vitest";
import {
	awayDistance,
	holdingLine,
	linkGroups,
	logoFor,
	milesOf,
	schoolName,
	schoolRanks,
} from "./explore";

describe("how far a place is", () => {
	it("reads the miles out of a distance label", () => {
		expect(milesOf("1.4 mi")).toBe(1.4);
		expect(milesOf("0 mi")).toBe(0);
		expect(milesOf("")).toBeNull();
		expect(milesOf(undefined)).toBeNull();
	});

	/** phase1084: a place label says how far only when the place is away. */
	it("gives a place inside the community no distance to show", () => {
		expect(awayDistance("1.4 mi")).toBe("1.4 mi");
		expect(awayDistance("0 mi")).toBeNull();
		expect(awayDistance(undefined)).toBeNull();
		// Not miles (a city's "from downtown"): shown as it is.
		expect(awayDistance("downtown")).toBe("downtown");
	});
});

describe("resources", () => {
	const links = [
		{ group: "Community", label: "Website", url: "https://example.org/" },
		{
			group: "Safety",
			label: "Crime map",
			url: "https://communitycrimemap.com/?address=Cumming%2C%20GA",
		},
		{
			group: "Homes",
			label: "Homes on Zillow",
			url: "https://www.zillow.com/homes/x_rb/",
		},
		{ label: "Rules & dues", url: "https://example.org/rules" },
	];

	it("puts links under their headings in a fixed order", () => {
		expect(
			linkGroups(links).map((g) => [g.group, g.links.map((l) => l.label)]),
		).toEqual([
			["Community", ["Website", "Rules & dues"]],
			["Homes", ["Homes on Zillow"]],
			["Safety", ["Crime map"]],
		]);
		expect(linkGroups(undefined)).toEqual([]);
		// The city page leads with the city's own pages.
		expect(linkGroups(links, ["Safety", "Homes"]).map((g) => g.group)).toEqual([
			"Safety",
			"Homes",
			"Community",
		]);
	});

	it("finds a link's logo by its host, and FEMA's for FEMA's map", () => {
		expect(logoFor("https://www.zillow.com/homes/x_rb/")).toBe(
			"https://www.google.com/s2/favicons?domain=zillow.com&sz=64",
		);
		expect(
			logoFor(
				"https://hazards-fema.maps.arcgis.com/apps/webappviewer/index.html?id=1",
			),
		).toBe("https://www.google.com/s2/favicons?domain=fema.gov&sz=64");
		expect(logoFor("not a url")).toBeNull();
	});
});

describe("schoolName", () => {
	it("puts back the ending the stored row leaves off", () => {
		expect(schoolName({ label: "Elementary", note: "Cumming" })).toBe(
			"Cumming Elementary School",
		);
		expect(schoolName({ label: "High", note: "Forsyth Central" })).toBe(
			"Forsyth Central High School",
		);
	});

	it("leaves a name alone when it already says its kind", () => {
		expect(schoolName({ label: "Elementary", note: "Matt Elementary" })).toBe(
			"Matt Elementary",
		);
		expect(schoolName({ label: "High", note: "Alpharetta HS" })).toBe(
			"Alpharetta HS",
		);
		expect(schoolName({ label: "High", note: "Alliance Academy" })).toBe(
			"Alliance Academy",
		);
		// "High" inside a word is not the level.
		expect(schoolName({ label: "Middle", note: "Highland" })).toBe(
			"Highland Middle School",
		);
	});

	it("does not dress a remark as a name", () => {
		expect(schoolName({ label: "Elementary", note: "two serve it" })).toBe(
			"Elementary · two serve it",
		);
		expect(schoolName({ label: "Middle" })).toBe("Middle");
	});
});

describe("ranks", () => {
	const rows = [
		{ group: "Schools", label: "Elementary", tile: "#3–6" },
		{ group: "Schools", label: "Middle", tile: "#7" },
		{ group: "Homes", label: "Home value", tile: "#7" },
		{ group: "Homes", label: "5-year growth" },
		{ group: "People", label: "Size", tile: "#6" },
		{ group: "People", label: "Extra", tile: "#9" },
	].map((r) => ({ rank: "#1", of: "of 2", percentile: 50, ...r }));

	it("keeps the schools apart from the prices and the rest", () => {
		// Owner 2026-11-22: "school和price分开吧".
		expect(schoolRanks({ rows }).map((r) => r.label)).toEqual([
			"Elementary",
			"Middle",
		]);
		expect(schoolRanks(undefined)).toEqual([]);
	});

	it("says a rank as a share someone can read", () => {
		// Sawnee Village's tile read "#452 / of 1,220 in GA" — owner 2026-11-22:
		// "看了数字跟没看一样".
		const row = (rank: string, of: string, percentile = 50) => ({
			rank,
			of,
			percentile,
		});
		expect(topShare(row("#452", "of 1,220 in GA"))).toBe("Top 38%");
		expect(topShare(row("#11", "of 146 metro cities"))).toBe("Top 8%");
		// Never better than the rank: #3 of 1,220 is 0.25%, not "Top 0%".
		expect(topShare(row("#3", "of 1,220 in GA"))).toBe("Top 1%");
		// Two schools in one row: the worse of the two.
		expect(topShare(row("#3 · #6", "of 1,220 in GA"))).toBe("Top 1%");
		expect(topShare(row("#1,100", "of 1,220 in GA"))).toBe("Top 91%");
		// A rank that is not a number falls back to the share ranked below.
		expect(topShare(row("top tier", "statewide", 93.2))).toBe("Top 7%");
	});
});

describe("holdingLine", () => {
	it("calls a month tax and utilities only when it is nothing else", () => {
		expect(
			holdingLine({ rows: [{ label: "Property tax" }, { label: "Water" }] }),
		).toBe("a month · tax and utilities");
		// Windward's researched month carries its dues; Fripp Island's a fee.
		expect(
			holdingLine({ rows: [{ label: "Property tax" }, { label: "HOA dues" }] }),
		).toBe("a month, before the mortgage");
	});
});

describe("money", () => {
	it("prints money short", () => {
		expect(usdShort(747000)).toBe("$747K");
		expect(usdShort(1200000)).toBe("$1.2M");
	});
});
