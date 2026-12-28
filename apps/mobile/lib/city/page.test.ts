import { describe, expect, it } from "vitest";
import {
	cityTiles,
	costRows,
	crimeFigure,
	crimeLevel,
	driveRows,
	driveTimes,
	everydayRows,
	fullSchoolName,
	glancePart,
	glanceTiles,
	hazardLevel,
	otherRankings,
	percentOf,
	schoolColumns,
	schoolRows,
	schoolsByLevel,
	stopLabel,
} from "./page";

const base = {
	stats: [
		{ label: "Population", value: "20,786", note: "2020 census" },
		{ label: "Homes owner-occupied", value: "59%", note: "the rest rented" },
		{ label: "Parks", value: "12" },
	],
	compare: {
		against: "Georgia",
		rows: [
			{
				label: "Median household income",
				city: { value: 103260, display: "$103,260" },
				state: { value: 77353, display: "$77,353" },
				takeaway: "1.3× the state",
			},
		],
		source: { name: "Census" },
	},
	growth: {
		series: [
			{ label: "1990", value: 2412 },
			{ label: "2020", value: 20786 },
		],
		takeaway: "8.6× since 1990",
		source: { name: "Census" },
	},
	education: { schools: [], measure: "", rows: [], note: "" },
	gettingAround: [
		{
			label: "Downtown Atlanta",
			value: "~40 min",
			minutes: { min: 40, max: 75 },
		},
		{ label: "Airport", value: "45–60 min", minutes: { min: 45, max: 60 } },
		{ label: "Nearest rail", value: "no rail in Suwanee" },
	],
	history: [],
};

describe("glanceTiles", () => {
	it("leads with growth and drops the population tile it already shows", () => {
		const tiles = glanceTiles(base);
		expect(tiles.map((t) => t.kind)).toEqual([
			"growth",
			"compare",
			"share",
			"stat",
		]);
		expect(tiles[0]).toMatchObject({
			value: "20,786",
			takeaway: "8.6× since 1990",
		});
		expect(tiles.some((t) => t.label === "Population")).toBe(false);
	});

	it("keeps the population tile when there is no growth series to show it", () => {
		const tiles = glanceTiles({
			...base,
			growth: { ...base.growth, series: [] },
		});
		expect(tiles[0]?.kind).toBe("compare");
		expect(tiles.some((t) => t.label === "Population")).toBe(true);
	});
});

describe("percentOf", () => {
	it("reads a plain percentage and nothing else", () => {
		expect(percentOf("59%")).toBe(59);
		expect(percentOf("62.5 %")).toBe(62.5);
		expect(percentOf("88–92%")).toBeNull();
		expect(percentOf("$103,260")).toBeNull();
	});
});

describe("schoolColumns", () => {
	const s = (
		level: "elementary" | "middle" | "high" | "college",
		name: string,
		rank?: string,
	) => ({
		level,
		name,
		...(rank ? { rank } : {}),
		detail: "",
		source: { name: "U.S. News" },
	});

	it("puts the best rank first in each level and keeps colleges apart", () => {
		const { columns, colleges } = schoolColumns([
			s("high", "North Gwinnett", "#16"),
			s("elementary", "Level Creek", "#9"),
			s("high", "Lambert", "#9"),
			s("elementary", "Johns Creek", "#5"),
			s("college", "PCOM Georgia"),
		]);
		expect(columns.map((c) => c.level)).toEqual(["elementary", "high"]);
		expect(columns[0]?.schools.map((x) => x.name)).toEqual([
			"Johns Creek",
			"Level Creek",
		]);
		expect(columns[1]?.schools.map((x) => x.name)).toEqual([
			"Lambert",
			"North Gwinnett",
		]);
		expect(colleges.map((x) => x.name)).toEqual(["PCOM Georgia"]);
	});
});

describe("driveTimes", () => {
	it("charts the timed rows on a half-hour axis and keeps the rest as notes", () => {
		const d = driveTimes(base.gettingAround);
		expect(d.bars.map((b) => b.label)).toEqual(["Downtown Atlanta", "Airport"]);
		expect(d.axisMax).toBe(90);
		expect(d.notes).toEqual([
			{ label: "Nearest rail", value: "no rail in Suwanee" },
		]);
	});

	it("never draws an axis shorter than an hour", () => {
		expect(
			driveTimes([{ label: "x", value: "", minutes: { min: 5, max: 12 } }])
				.axisMax,
		).toBe(60);
	});
});

describe("stopLabel", () => {
	it("uses the short label, else the first words of the sentence", () => {
		expect(
			stopLabel({ year: "1871", short: "Railroad depot", text: "x" }),
		).toBe("Railroad depot");
		expect(
			stopLabel({
				year: "1949",
				text: "Incorporated as a city; still farmland.",
			}),
		).toBe("Incorporated as a");
	});
});

describe("the five tiles", () => {
	const src = { name: "U.S. News" };
	const school = (
		level: "elementary" | "middle" | "high" | "college",
		name: string,
		rank?: string,
	) => ({
		level,
		name,
		...(rank ? { rank, scope: "in Georgia" } : {}),
		detail: "",
		source: src,
	});
	const city = {
		...base,
		rankings: [
			{
				rank: "#1",
				scope: "in metro Atlanta",
				title: "Fastest-growing city",
				detail: "",
				source: src,
			},
			{
				rank: "#6",
				scope: "in Georgia",
				title: "Daves Creek Elementary School",
				detail: "",
				source: src,
			},
			{
				rank: "#5",
				scope: "in Georgia",
				title: "Alliance Academy for Innovation",
				detail: "",
				source: src,
			},
		],
		stats: [
			...base.stats,
			{ label: "Median rent", value: "$2,090", note: "a month · county" },
		],
		compare: {
			...base.compare,
			rows: [
				...base.compare.rows,
				{
					label: "Median home value · county",
					city: { value: 550400, display: "$550,400" },
					state: { value: 303300, display: "$303,300" },
					takeaway: "1.8× the state",
				},
			],
		},
		education: {
			schools: [
				school("high", "Forsyth Central High", "#123"),
				school("high", "Alliance Academy for Innovation", "#5"),
				school("elementary", "Daves Creek Elementary", "#6"),
				school("college", "University of North Georgia — Cumming"),
			],
			measure: "",
			rows: [],
			note: "",
		},
		gettingAround: [
			{
				label: "Downtown Atlanta · 39 mi",
				value: "",
				minutes: { min: 52, max: 83 },
			},
			{ label: "Georgia 400", value: "the county's highway" },
			{ label: "City Hall · 1 mi", value: "", minutes: { min: 4, max: 4 } },
		],
		planning: [],
	};

	it("keeps a school's ranking out of the badges — the Schools tile says it", () => {
		expect(otherRankings(city).map((r) => r.title)).toEqual([
			"Fastest-growing city",
		]);
	});

	it("names the best-ranked school at each level, in full", () => {
		expect(schoolRows(city)).toEqual([
			{
				name: "Daves Creek Elementary School",
				level: "Elementary",
				rank: "#6 in Georgia",
				place: "#6",
				scope: "in Georgia",
			},
			{
				name: "Alliance Academy for Innovation",
				level: "High",
				rank: "#5 in Georgia",
				place: "#5",
				scope: "in Georgia",
			},
		]);
		expect(
			schoolsByLevel([
				{ name: "A High", level: "high", share: 4 },
				{ name: "B Elementary", level: "elementary", share: 9, miles: 1.2 },
			]).map((g) => [g.heading, g.schools.map((s) => s.name)]),
		).toEqual([
			["Elementary", ["B Elementary"]],
			["High", ["A High"]],
		]);
		expect(schoolsByLevel(undefined)).toEqual([]);
		expect(fullSchoolName("South Forsyth Middle")).toBe(
			"South Forsyth Middle School",
		);
	});

	it("places a FEMA rating on its five steps, for the sheet's pips", () => {
		expect(hazardLevel("Relatively Low")).toBe(2);
		expect(hazardLevel("Very High")).toBe(5);
		// A rating off FEMA's five steps draws no pips.
		expect(hazardLevel("No Rating")).toBe(0);
	});

	it("says violent crime in words against the state", () => {
		const crime = {
			violent: "Below" as const,
			against: "Georgia",
			year: 2025,
			agency: "Duluth Police Department",
			source: { name: "FBI Crime Data Explorer" },
		};
		expect(crimeFigure({ crime })).toBe("Below Georgia's rate");
		expect(crimeFigure({})).toBeNull();
		expect(crimeLevel({ crime })).toBe(2);
		expect(crimeLevel({})).toBe(0);
	});

	// phase1398, owner 2026-12-28: the figure itself, and no word of ours for it.
	it("says violent crime as its figure beside the state's, where the server sends one", () => {
		const violentCrime = {
			rate: 1041,
			stateRate: 305,
			usRate: 330,
			against: "Georgia",
			year: 2025,
			agency: "Milltown Police Department",
			source: { name: "FBI Crime Data Explorer" },
		};
		const crime = {
			violent: "Well above" as const,
			against: "Georgia",
			year: 2025,
			agency: "Milltown Police Department",
			source: { name: "FBI Crime Data Explorer" },
		};
		const safety = cityTiles({ ...city, crime, violentCrime }).find(
			(t) => t.key === "safety",
		);
		expect(safety).toEqual({
			key: "safety",
			label: "Safety",
			figure: "1,041",
			line: "violent crimes per 100,000 · Georgia 305",
		});
	});

	it("names the closest everyday place of each kind", () => {
		const everyday = [
			{
				kind: "Groceries",
				places: [
					{ name: "Publix", miles: 0.9, site: "https://www.publix.com/" },
					{ name: "Kroger", miles: 1.6 },
				],
			},
			{ kind: "Park", places: [{ name: "Taylor Park", miles: 0.1 }] },
		];
		expect(everydayRows({ everyday })).toEqual([
			{ kind: "Groceries", name: "Publix", miles: 0.9 },
			{ kind: "Park", name: "Taylor Park", miles: 0.1 },
		]);
		expect(everydayRows({})).toEqual([]);
	});

	it("lists the drives that have a time, off-peak to rush", () => {
		expect(driveRows(city)).toEqual([
			{
				place: "Downtown Atlanta",
				miles: "39 mi",
				time: "52–83 min",
				minutes: { min: 52, max: 83 },
			},
			{
				place: "City Hall",
				miles: "1 mi",
				time: "4 min",
				minutes: { min: 4, max: 4 },
			},
		]);
	});

	it("leads Cost with the city's own median price, the card's figure (phase1101)", () => {
		expect(
			costRows({ ...city, price: { mid: 712_000, sales: 2100 } })[0],
		).toEqual({
			label: "Median price",
			value: "$712K",
		});
	});

	it("puts home value, rent and the share owned under Cost, the rest under Potential", () => {
		expect(costRows(city)).toEqual([
			{
				label: "Median home value · county",
				value: "$550,400",
				note: "1.8× the state",
			},
			{ label: "Median rent", value: "$2,090", note: "a month" },
		]);
		const where = glanceTiles(city).map((t) => [t.label, glancePart(t)]);
		// "At a glance" left the page in phase1083: every card is in a sheet.
		expect(where).toEqual([
			["Residents", "potential"],
			["Median household income", "rest"],
			["Median home value · county", "cost"],
			["Homes owner-occupied", "cost"],
			["Parks", "rest"],
			["Median rent", "cost"],
		]);
	});

	// phase1083, owner 2026-12-20 「全部按照推荐的做」 on
	// `/demos/app-subtraction-v1`: a tile is ONE figure and one line.
	it("says each tile as one figure over one line, in the page's order", () => {
		const crime = {
			violent: "Well below" as const,
			against: "Georgia",
			year: 2025,
			agency: "Cumming Police Department",
			source: { name: "FBI Crime Data Explorer" },
		};
		const holding = {
			display: "≈ $740",
			basis:
				"a month to hold the typical Cumming home, before mortgage and HOA",
			rows: [
				{ label: "Property tax", usd: 481 },
				{ label: "Electricity", usd: 159 },
			],
		};
		expect(cityTiles({ ...city, crime, holding })).toEqual([
			{
				key: "safety",
				label: "Safety",
				figure: "Well below",
				line: "Georgia's violent-crime rate",
			},
			{
				key: "schools",
				label: "Schools",
				figure: "#5",
				line: "in Georgia · Alliance Academy for Innovation",
			},
			{
				key: "convenience",
				label: "Convenience",
				figure: "52–83 min",
				line: "to downtown Atlanta",
			},
			{
				key: "potential",
				label: "Potential",
				figure: "20,786",
				line: "residents · 8.6× since 1990",
			},
			{
				key: "cost",
				label: "Cost",
				figure: "≈ $740",
				line: "a month · tax and utilities",
			},
		]);
	});

	it("falls back to what the city does have, and draws no tile for nothing", () => {
		const hazards = {
			overall: "Relatively Low",
			tracts: 14,
			miles: 3,
			version: "December 2025",
			rows: [{ label: "Tornado", rating: "Relatively High" }],
		};
		const everyday = [
			{ kind: "Groceries", places: [{ name: "Publix", miles: 0.9 }] },
			{ kind: "Park", places: [{ name: "Taylor Park", miles: 0.1 }] },
		];
		const tiles = cityTiles({
			...city,
			hazards,
			everyday,
			gettingAround: [{ label: "Georgia 400", value: "the county's highway" }],
			growth: { ...city.growth, series: [] },
		});
		expect(tiles.map((t) => [t.key, t.figure, t.line])).toEqual([
			// No crime figure: FEMA's overall rating, in the tile's short word.
			["safety", "Low", "natural hazards, overall"],
			["schools", "#5", "in Georgia · Alliance Academy for Innovation"],
			// No drive with a time: the nearest everyday place.
			["convenience", "0.1 mi", "Taylor Park"],
			// No month of holding: what a home is worth.
			["cost", "$550,400", "median home value · county"],
		]);
		expect(
			cityTiles({ ...base, rankings: [], planning: [], gettingAround: [] }).map(
				(t) => t.key,
			),
		).toEqual(["potential"]);
	});
});
