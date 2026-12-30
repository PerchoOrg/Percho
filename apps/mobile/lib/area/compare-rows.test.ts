import type { AreaDetailDTO } from "@percho/shared/area";
import { describe, expect, it } from "vitest";
import {
	areaFactsOf,
	areaNumberSections,
	areaTopicFacts,
	areaTopics,
	countiesView,
	monthsView,
} from "./compare-rows";

const fact = (line: string) => ({ line, why: "", source: "https://x.gov" });
const year = (low: number, high: number, wet: (m: number) => number) => ({
	rows: Array.from({ length: 12 }, (_, i) => ({
		month: i + 1,
		low: low + i,
		high: high + i,
		wetDays: wet(i + 1),
	})),
	source: "NOAA, 1991–2020 climate normals",
});

const atlanta = {
	slug: "greater-atlanta-ga",
	name: "Greater Atlanta",
	state: "GA",
	geoUnitId: "area:greater-atlanta-ga",
	tourSegments: [],
	figures: [
		{ value: "$403K", label: "median price", source: "Realtor.com" },
		{ value: "32 min", label: "avg commute", source: "Census" },
		{ value: "47", label: "days at 90°F", source: "NOAA" },
		{ value: "116", label: "wet days a year", source: "NOAA" },
	],
	facts: [
		{
			topic: "costs",
			good: [],
			watch: [
				fact("Georgia home insurance averaged $2,869"),
				fact("State income tax is $499 per $10,000"),
			],
		},
		{ topic: "homes", good: [fact("New homes near jobs")], watch: [] },
	],
	parts: [],
	detail: {
		priceByCounty: {
			rows: [
				{ name: "Forsyth County", value: 649000 },
				{ name: "Clayton County", value: 250000 },
			],
			source: "Realtor.com, November 2026",
		},
		months: year(36, 54, (m) => m),
	},
	work: {
		jobs: 3137600,
		change: 0.2,
		unemployment: 3.6,
		month: "November 2026",
		fields: [],
		source: "BLS",
	},
	costs: {
		incomeTax: { rate: 4.99, source: "Georgia Department of Revenue" },
		propertyTax: { rate: 0.81, source: "Census" },
		insurance: { usd: 2961, source: "Consumer Federation of America" },
	},
} as unknown as AreaDetailDTO;
const seattle = {
	...atlanta,
	slug: "greater-seattle-wa",
	name: "Greater Seattle",
	state: "WA",
	figures: [
		{ value: "$725K", label: "median price", source: "Realtor.com" },
		{ value: "30 min", label: "avg commute", source: "Census" },
	],
	facts: [
		{
			topic: "costs",
			good: [fact("Home insurance averaged $1,516 a year")],
			watch: [],
		},
	],
	detail: {
		priceByCounty: {
			rows: [
				{ name: "King County", value: 802000 },
				{ name: "Pierce County", value: 600000 },
			],
			source: "Realtor.com, November 2026",
		},
		months: year(38, 48, () => 10),
	},
	costs: {
		incomeTax: { rate: 0, source: "Washington Department of Revenue" },
		propertyTax: { rate: 0.85, source: "Census" },
		insurance: { usd: 1516, source: "Consumer Federation of America" },
	},
} as unknown as AreaDetailDTO;
const both = [atlanta, seattle];

const cells = (title: string, label: string) => {
	const r = areaNumberSections(both)
		.find((s) => s.title === title)
		?.rows.find((x) => x.label === label);
	return r?.kind === "bars" ? r.cells.map((c) => [c?.value, c?.best]) : null;
};

describe("the Facts, a topic at a time", () => {
	it("puts homes before costs, and names only topics with a fact", () => {
		expect(areaTopics(both).map((t) => t.key)).toEqual(["homes", "costs"]);
	});

	it("leaves another year's average premium to the sheet", () => {
		expect(areaTopicFacts(atlanta, "costs").watch.map((f) => f.line)).toEqual([
			"State income tax is $499 per $10,000",
		]);
		expect(areaFactsOf(atlanta).watch).toHaveLength(2);
		// The same figure as Numbers' is no second figure.
		expect(areaTopicFacts(seattle, "costs").good).toHaveLength(1);
	});
});

describe("areaNumberSections", () => {
	it("says a state with no income tax has none, and marks it", () => {
		expect(cells("Taxes and insurance", "Income tax")).toEqual([
			["4.99%", false],
			["None", true],
		]);
	});

	it("marks no better end where the two are about the same", () => {
		expect(cells("Taxes and insurance", "Property tax")).toEqual([
			["0.81%", false],
			["0.85%", false],
		]);
		expect(cells("Work", "Trip to work")).toEqual([
			["32", false],
			["30", false],
		]);
	});

	it("leaves out a row only one area has", () => {
		expect(cells("Weather", "Days at 90°F")).toBeNull();
	});

	it("drops the taxes where no area has them on file", () => {
		const { costs: _a, ...a } = atlanta;
		const { costs: _b, ...b } = seattle;
		expect(areaNumberSections([a, b]).map((s) => s.title)).not.toContain(
			"Taxes and insurance",
		);
	});
});

describe("countiesView", () => {
	it("puts every county on one scale, the ends named", () => {
		const view = countiesView(both);
		expect(view?.commute).toBeNull();
		expect(view?.price?.lanes[0]?.low).toEqual({
			at: 0,
			say: "$250K",
			name: "Clayton",
		});
		expect(view?.price?.lanes[1]?.high).toEqual({
			at: 1,
			say: "$802K",
			name: "King",
		});
		expect(view?.price?.lines.map((l) => l.say)).toEqual([
			"$300K",
			"$400K",
			"$500K",
			"$600K",
			"$700K",
			"$800K",
		]);
		expect(view?.source).toBe("Realtor.com, November 2026");
	});

	it("is nothing with one area's counties", () => {
		const { detail: _d, ...bare } = seattle;
		expect(countiesView([atlanta, bare])).toBeNull();
	});
});

describe("monthsView", () => {
	it("names each area's wettest and driest month", () => {
		const view = monthsView(both);
		expect(view?.months).toHaveLength(12);
		expect(view?.months[0]?.lanes[0]).toMatchObject({ low: "36", high: "54" });
		const said = view?.wet[0]?.flatMap((d, i) => (d.say ? [[i, d.say]] : []));
		expect(said).toEqual([
			[0, "1"],
			[11, "12"],
		]);
	});

	it("is nothing with one area's months", () => {
		const { detail: _d, ...bare } = seattle;
		expect(monthsView([atlanta, bare])).toBeNull();
	});
});
