import { describe, expect, it } from "vitest";
import {
	crimeFigure,
	driveRows,
	fullSchoolName,
	hazardLevel,
	otherRankings,
	schoolColumns,
	schoolRows,
	schoolsByLevel,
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

describe("what is read of a city", () => {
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

	it("keeps a school's ranking out of the rankings: Schools says it", () => {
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
});
