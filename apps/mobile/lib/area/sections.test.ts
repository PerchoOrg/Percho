import type { AreaDetailDTO } from "@percho/shared/area";
import { describe, expect, it } from "vitest";
import {
	areaCommute,
	areaCrime,
	areaPrice,
	areaWeather,
	areaWhere,
	areaWork,
	dollars,
	jobsShort,
	markStarts,
	weatherChart,
} from "./sections";

const counties = (n: number) =>
	Array.from({ length: n }, (_, i) => ({
		name: `County ${i + 1}`,
		value: 200000 + i * 50000,
	}));

const ALPHARETTA = {
	slug: "alpharetta-ga",
	name: "Alpharetta",
	photo: "a.jpg",
	price: "$725K",
};
const SUWANEE = { slug: "suwanee-ga", name: "Suwanee", photo: "s.jpg" };

const area: AreaDetailDTO = {
	slug: "greater-atlanta-ga",
	name: "Greater Atlanta",
	state: "GA",
	geoUnitId: "area:greater-atlanta-ga",
	tourSegments: [],
	figures: [
		{
			value: "$403K",
			label: "median price",
			source: "Realtor.com, November 2026",
		},
		{ value: "32 min", label: "avg commute", source: "Census ACS" },
		{ value: "47", label: "days at 90°F", source: "NOAA" },
		{ value: "116", label: "wet days a year", source: "NOAA" },
	],
	facts: [],
	parts: [
		{
			name: "Northside",
			knownFor: "Schools and new homes.",
			cities: [
				{ name: "Alpharetta", slug: "alpharetta-ga", mid: 725000 },
				{ name: "Milton" },
				{ name: "Birmingham" },
			],
			cards: [ALPHARETTA, SUWANEE],
		},
		{
			name: "Intown",
			knownFor: "Old streets.",
			cities: [{ name: "Decatur" }],
			cards: [],
		},
	],
	citySlugs: ["alpharetta-ga", "suwanee-ga"],
	detail: {
		priceByCounty: { rows: counties(7), source: "Realtor.com, November 2026" },
		commuteByCounty: {
			rows: [
				{ name: "Fulton", minutes: 28.4 },
				{ name: "Paulding", minutes: 38.6 },
			],
			source: "U.S. Census Bureau",
		},
		months: {
			rows: Array.from({ length: 12 }, (_, i) => ({
				month: 12 - i,
				high: 50 + (11 - i) * 2,
				low: 30 + (11 - i) * 2,
				wetDays: 12 - i,
			})),
			source: "NOAA, 1991–2020 climate normals",
		},
	},
	work: {
		jobs: 3137600,
		change: 0.2,
		unemployment: 3.6,
		month: "November 2026",
		fields: [
			{ name: "Trade, transport & utilities", jobs: 640000 },
			{ name: "Professional & business", jobs: 560000 },
		],
		centres: ["Cumberland", "Perimeter Center"],
		source: "U.S. Bureau of Labor Statistics",
	},
};

describe("a metro area's sections", () => {
	it("Where to live: a part's cities with a card in a row, the names of the others under it", () => {
		expect(areaWhere(area)).toEqual({
			corner: "2 cities with a video tour",
			parts: [
				{
					name: "Northside",
					knownFor: "Schools and new homes.",
					cards: [ALPHARETTA, SUWANEE],
					rest: "Also here: Milton, Birmingham",
				},
				{
					name: "Intown",
					knownFor: "Old streets.",
					cards: [],
					rest: "Decatur",
				},
			],
		});
		expect(areaWhere({ ...area, citySlugs: ["a", "b", "c"] })?.corner).toBe(
			"3 cities with a video tour",
		);
		expect(areaWhere({ ...area, parts: [] })).toBeNull();
	});

	it("Price: the card's figure and who says it, its line, a payment at the area's own tax", () => {
		const line = { name: "Greater Atlanta", from: "2026-10", k: [390, 391] };
		const trend = { area: line, base: { ...line, name: "U.S." } };
		expect(
			areaPrice({
				...area,
				priceTrend: trend,
				costs: { propertyTax: { rate: 0.75, source: "Census" } },
			}),
		).toEqual({
			amount: "$403K",
			line: "median price · Realtor.com, November 2026",
			trend,
			calc: { priceUsd: 403000, taxRate: 0.0075, hoaMonthlyUsd: 0 },
		});
		expect(areaPrice(area)?.calc?.taxRate).toBe(0.0085);
		// No figure on its card: the newest of its line, and nothing without one.
		expect(
			areaPrice({ ...area, figures: [], priceTrend: trend }),
		).toMatchObject({
			amount: "$391K",
			line: "typical home value",
		});
		expect(areaPrice({ ...area, figures: [] })).toBeNull();
	});

	it("Work: jobs, their year, who is out of work, the fields as a pie of all the jobs", () => {
		expect(areaWork(area)).toMatchObject({
			corner: "November 2026",
			figures: [
				{ figure: "3.14M", label: "payroll jobs" },
				{ figure: "+0.2%", label: "in a year" },
				{ figure: "3.6%", label: "unemployment" },
			],
			fields: [
				{ who: "Trade, transport & utilities", percent: "20%", jobs: "640K" },
				{ who: "Professional & business", percent: "18%", jobs: "560K" },
				{ who: "Everything else", percent: "62%", jobs: "1.94M" },
			],
			centres: ["Cumberland", "Perimeter Center"],
			source: "U.S. Bureau of Labor Statistics",
		});
		expect(areaWork({ ...area, work: undefined })).toBeNull();
	});

	it("Work: the pie starts at twelve o'clock and each slice begins where the last one ended", () => {
		const work = {
			jobs: 4000,
			month: "November 2026",
			fields: [
				{ name: "Government", jobs: 2000 },
				{ name: "Finance", jobs: 1000 },
			],
			source: "",
		};
		const [half, quarter, rest] = areaWork({ ...area, work })?.fields ?? [];
		expect(half?.d).toMatch(/^M56,0A56,56 0 0 1 56,112L/);
		expect(quarter?.d).toMatch(/^M56,112A56,56 0 0 1 0,56L/);
		expect(rest?.d).toMatch(/^M0,56A56,56 0 0 1 56,0L/);
		expect([half?.x, half?.y]).toEqual([96, 56]);
		// Fields that hold every job leave nothing over.
		const full = { ...work, jobs: 3000 };
		expect(areaWork({ ...area, work: full })?.fields).toHaveLength(2);
	});

	it("says a count of jobs short, and reads a short price back", () => {
		expect(jobsShort(2144200)).toBe("2.14M");
		expect(jobsShort(3100000)).toBe("3.1M");
		expect(jobsShort(412300)).toBe("412K");
		expect(dollars("$403K")).toBe(403000);
		expect(dollars("$1.2M")).toBe(1200000);
		expect(dollars("n/a")).toBeNull();
	});

	it("Getting around: the average trip, and the counties as bars", () => {
		const commute = areaCommute(area);
		expect(commute?.amount).toBe("32 min");
		expect(commute?.line).toBe("average trip to work, one way");
		expect(commute?.bars?.map((b) => [b.who, b.display])).toEqual([
			["Paulding", "39 min"],
			["Fulton", "28 min"],
		]);
		expect(commute?.note).toBe("U.S. Census Bureau");
	});

	it("Crime: a dot a city, stacked where two would meet, and no city's name", () => {
		const crime = {
			year: 2025,
			rates: [34, 40, 111, 167, 219, 732],
			cities: 9,
			against: "Georgia",
			stateRate: 297,
			usRate: 328,
		};
		const view = areaCrime({ ...area, crime });
		expect(view?.dots.map((d) => d.up)).toEqual([0, 10, 0, 0, 0, 0]);
		expect(view?.height).toBe(20);
		// Chicagoland has 144 cities, most of them low: smaller dots, not a tower.
		const many = Array.from({ length: 144 }, (_, i) => 20 + i / 2);
		const tall = areaCrime({ ...area, crime: { ...crime, rates: many } });
		expect(tall?.dot).toBeLessThan(view?.dot ?? 0);
		expect(tall?.height).toBeLessThanOrEqual(135);
		expect(view?.dots[5]?.x).toBeCloseTo(0.915);
		expect(view?.ticks.map((t) => t.say)).toEqual([
			"0",
			"200",
			"400",
			"600",
			"800",
		]);
		expect(view?.marks.map((m) => m.who)).toEqual(["Georgia", "U.S."]);
		expect(view?.line).toBe("Each dot is a city. Half are at 111 or lower.");
		expect(view?.note).toBe("6 of 9 cities have figures · source: FBI");
		expect(areaCrime(area)).toBeNull();
	});

	it("keeps the two rates' words on the card and apart", () => {
		// At their lines where there is room.
		expect(markStarts([0.5, 0.55], [60, 120], 320)).toEqual([100, 176]);
		// Hartford: the state's name is longer than what lies left of its line.
		expect(markStarts([0.18, 0.55], [105, 60], 320)).toEqual([0, 176]);
		// Pittsburgh: and the country's line is under it.
		expect(markStarts([0.15, 0.22], [111, 60], 320)).toEqual([0, 111]);
		// Fayetteville: the state's is the higher, near the right end.
		expect(markStarts([0.55, 0.89], [60, 85], 320)).toEqual([116, 235]);
		// Both near the right end: the lower gives way too.
		expect(markStarts([0.9, 0.95], [60, 85], 320)).toEqual([175, 235]);
	});

	it("Weather: the card's two figures, and the year January first", () => {
		const weather = areaWeather(area);
		expect(weather?.figures).toEqual([
			{ figure: "47", label: "days at 90°F" },
			{ figure: "116", label: "wet days a year" },
		]);
		expect(weather?.months?.[0]).toEqual({ high: 50, low: 30, wetDays: 1 });
		expect(weather?.months).toHaveLength(12);
		expect(weather?.source).toBe("NOAA, 1991–2020 climate normals");
		expect(areaWeather({ ...area, figures: [], detail: undefined })).toBeNull();
	});

	it("draws the year inside its box, the hottest and the coldest month named", () => {
		const months = areaWeather(area)?.months ?? [];
		const chart = weatherChart(months, 300);
		expect(chart.high).toHaveLength(12);
		expect(chart.high[0]?.[0]).toBe(14);
		expect(chart.high[11]?.[0]).toBe(286);
		expect(chart.hottest).toMatchObject({ i: 11, say: "72°" });
		expect(chart.coldest).toMatchObject({ i: 0, say: "30°" });
		for (const [, y] of [...chart.high, ...chart.low]) {
			expect(y).toBeGreaterThanOrEqual(16);
			expect(y).toBeLessThanOrEqual(92);
		}
		expect(Math.max(...chart.wet.map((w) => w.tall))).toBe(22);
	});
});
