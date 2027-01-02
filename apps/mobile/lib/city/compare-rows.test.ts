import type { CityDetailDTO } from "@percho/shared/city";
import { describe, expect, it } from "vitest";
import type { CompareSection } from "../compare/rows";
import {
	cityLifeSection,
	cityNumberSections,
	cityPayPlaces,
	drivesOf,
	priceBasis,
} from "./compare-rows";

/** A city with only what the rows read; figures shaped like the live API's. */
function city(over: Partial<CityDetailDTO> & { name: string }): CityDetailDTO {
	return {
		id: over.name,
		slug: over.name.toLowerCase(),
		state: "GA",
		tagline: "",
		summary: "",
		locationNote: "",
		history: [],
		sources: [],
		tourSegments: [],
		credits: { photos: [] } as unknown as CityDetailDTO["credits"],
		stats: [],
		compare: { against: "Georgia", rows: [], source: { name: "ACS" } },
		growth: { series: [], takeaway: "", source: { name: "Census" } },
		education: { schools: [], measure: "", rows: [], note: "" },
		gettingAround: [],
		rankings: [],
		planning: [],
		...over,
	};
}

const drive = (label: string, min: number, max: number) => ({
	label,
	value: "",
	minutes: { min, max },
});
const census = (value: number): CityDetailDTO["compare"] => ({
	against: "Georgia",
	rows: [
		{
			label: "Median home value",
			city: { value, display: "" },
			state: { value: 300000, display: "" },
			takeaway: "",
		},
	],
	source: { name: "ACS" },
});

const alpharetta = city({
	name: "Alpharetta",
	price: { mid: 725000, sales: 900 },
	compare: census(649000),
	stats: [
		{ label: "Median rent", value: "$1,948 · 2024" },
		{ label: "People in its ZIP codes", value: "146,000" },
		{ label: "Population", value: "65,818" },
	],
	growth: {
		series: [
			{ label: "2010", value: 57551 },
			{ label: "2020", value: 65818 },
		],
		takeaway: "",
		source: { name: "Census" },
	},
	gettingAround: [
		drive("Downtown Atlanta · 25 mi", 36, 58),
		drive("Hartsfield-Jackson · 36 mi", 50, 70),
		drive("Perimeter Center · 13 mi", 18, 30),
		drive("MARTA North Springs · 11 mi", 16, 24),
	],
	allSchools: [
		{ name: "A", level: "elementary", share: 3 },
		{ name: "B", level: "elementary", share: 40 },
		{ name: "C", level: "high", share: 9 },
	],
	work: {
		employers: { rows: [{ name: "Morgan Stanley", people: 2500 }] },
	} as CityDetailDTO["work"],
});
const suwanee = city({
	name: "Suwanee",
	price: { mid: 619500, sales: 500 },
	compare: census(480600),
	stats: [
		{ label: "Median rent", value: "$1,885 · 2024" },
		{ label: "People in its ZIP codes", value: "86,000" },
		{ label: "Population", value: "20,786" },
	],
	gettingAround: [
		drive("Downtown Atlanta · 33 mi", 49, 74),
		drive("Hartsfield-Jackson · 42 mi", 53, 78),
		drive("Perimeter Center · 22 mi", 30, 52),
	],
	allSchools: [
		{ name: "D", level: "elementary", share: 5 },
		{ name: "E", level: "elementary", share: 8 },
		{ name: "F", level: "high", share: 60 },
	],
	work: {
		employers: { rows: [{ name: "Southeastern Freight Lines", people: 500 }] },
	} as CityDetailDTO["work"],
});
const bothell = city({
	name: "Bothell",
	state: "WA",
	compare: census(925100),
	stats: [{ label: "Population", value: "48,161" }],
	gettingAround: [
		drive("Downtown Seattle · 19 mi", 26, 48),
		drive("Sea-Tac Airport · 30 mi", 35, 60),
		drive("Downtown Bellevue · 12 mi", 15, 32),
	],
});

const section = (list: CompareSection<string>[], title: string) =>
	list.find((s) => s.title === title);
const row = (list: CompareSection<string>[], title: string, label: string) =>
	section(list, title)?.rows.find((r) => r.label === label);
const values = (r: ReturnType<typeof row>) =>
	r?.kind === "bars" ? r.cells.map((c) => c?.value ?? null) : undefined;
const unit = (r: ReturnType<typeof row>) =>
	r?.kind === "bars" ? r.unit : undefined;

describe("one basis for every lane", () => {
	it("is what homes sold for where every city has sales on file", () => {
		expect(priceBasis([alpharetta, suwanee])).toEqual({
			basis: "sold",
			prices: [725000, 619500],
		});
	});

	it("is the Census value for all of them where one has none", () => {
		expect(priceBasis([alpharetta, bothell])).toEqual({
			basis: "census",
			prices: [649000, 925100],
		});
		const price = row(
			cityNumberSections([alpharetta, bothell]),
			"Homes",
			"Price",
		);
		expect(unit(price)).toBe("median value, Census");
	});

	it("is each city's own, marked as such, where neither covers them all", () => {
		// No film: its sales are on file and its Census figures are not.
		const peachtreeCity = city({
			name: "Peachtree City",
			price: { mid: 553000, sales: 400 },
		});
		const cities = [bothell, alpharetta, peachtreeCity];
		expect(priceBasis(cities)).toEqual({
			basis: "each",
			prices: [925100, 725000, 553000],
		});
		const price = row(cityNumberSections(cities), "Homes", "Price");
		expect(values(price)).toEqual(["$925K", "$725K", "$553K"]);
		expect(unit(price)).toBe("median sold, or Census value");
		if (price?.kind !== "bars") throw new Error("no price row");
		expect(price.cells.map((c) => c?.notes)).toEqual([
			["Census value"],
			["sold"],
			["sold"],
		]);
		// A sale and a value are not one measure: the cheapest is not marked.
		expect(price.cells.some((c) => c?.best)).toBe(false);
	});

	it("leaves a city with no price at all out of the choice", () => {
		const unpriced = city({ name: "Unpriced" });
		expect(priceBasis([alpharetta, suwanee, unpriced])).toEqual({
			basis: "sold",
			prices: [725000, 619500, undefined],
		});
	});

	it("counts the people in ZIP codes, or inside the limits for all", () => {
		const home = row(
			cityNumberSections([alpharetta, suwanee]),
			"People",
			"People",
		);
		expect(values(home)).toEqual(["146K", "86K"]);
		const away = row(
			cityNumberSections([alpharetta, bothell]),
			"People",
			"People",
		);
		expect(unit(away)).toBe("in the city limits");
		expect(values(away)).toEqual(["66K", "48K"]);
	});
});

describe("drivesOf", () => {
	it("keeps the places two cities are driven to, and no station", () => {
		expect(drivesOf([alpharetta, suwanee]).map((d) => d.label)).toEqual([
			"Downtown Atlanta",
			"Airport",
			"Perimeter",
		]);
	});

	it("stands two areas' downtowns and airports beside each other", () => {
		const drives = drivesOf([alpharetta, bothell]);
		expect(drives.map((d) => [d.label, d.unit])).toEqual([
			["Downtown", "min to its downtown"],
			["Airport", "min to the airport"],
		]);
		// Bellevue is another downtown, not Bothell's area's.
		expect(drives[0]?.minutes[1]).toEqual({ min: 26, max: 48 });
	});
});

describe("cityNumberSections", () => {
	it("says the share of a level's schools in the state's top tenth", () => {
		const list = cityNumberSections([alpharetta, suwanee]);
		const r = row(list, "Schools", "Elementary");
		expect(values(r)).toEqual(["50%", "100%"]);
		expect(r?.kind === "bars" && r.cells.map((c) => c?.notes)).toEqual([
			["1 of 2"],
			["2 of 2"],
		]);
		// No middle schools on file for either.
		expect(row(list, "Schools", "Middle")).toBeUndefined();
	});

	it("drives to the place tapped, then to the buyer's work", () => {
		const cities = [alpharetta, suwanee];
		expect(
			unit(
				row(
					cityNumberSections(cities, { work: "perimeter" }),
					"Getting around",
					"Drive",
				),
			),
		).toBe("min to Perimeter");
		const tapped = cityNumberSections(cities, {
			to: "airport",
			work: "perimeter",
		});
		expect(section(tapped, "Getting around")?.drive?.to).toBe("airport");
	});

	it("leaves out what only one city has", () => {
		const list = cityNumberSections([alpharetta, bothell]);
		expect(section(list, "Schools")).toBeUndefined();
		expect(section(list, "Work")).toBeUndefined();
		expect(row(list, "People", "Growth")).toBeUndefined();
	});

	it("says no crime where one city's is all there is", () => {
		const crime = (
			rate: number,
		): NonNullable<CityDetailDTO["violentCrime"]> => ({
			rate,
			stateRate: 305,
			usRate: 330,
			against: "Georgia",
			year: 2025,
			agency: "Police",
			source: { name: "FBI" },
		});
		const a = { ...alpharetta, violentCrime: crime(220) };
		const s = { ...suwanee, violentCrime: crime(131) };
		expect(section(cityNumberSections([a, bothell]), "Crime")).toBeUndefined();
		const both = section(cityNumberSections([a, s]), "Crime");
		expect(both?.aside).toBe("Georgia 305 · U.S. 330");
		expect(values(both?.rows[0])).toEqual(["220", "131"]);
	});

	it("names each city's largest employer", () => {
		const r = row(
			cityNumberSections([alpharetta, suwanee]),
			"Work",
			"Largest employer",
		);
		expect(r?.kind === "words" && r.cells).toEqual([
			{ name: "Morgan Stanley", sub: "2,500 jobs" },
			{ name: "Southeastern Freight Lines", sub: "500 jobs" },
		]);
	});
});

describe("cityPayPlaces", () => {
	it("works on the lane's own price, to the thousand, with no HOA", () => {
		const pay = (cities: CityDetailDTO[]) =>
			cityPayPlaces(cities).map((p) => [p?.priceUsd, p?.hoaMonthlyUsd]);
		expect(pay([alpharetta, suwanee])).toEqual([
			[725000, 0],
			[620000, 0],
		]);
		expect(pay([alpharetta, bothell])).toEqual([
			[649000, 0],
			[925000, 0],
		]);
	});

	it("is nothing for a city with no price", () => {
		expect(cityPayPlaces([alpharetta, city({ name: "X" })])[1]).toBeUndefined();
	});
});

describe("cityLifeSection", () => {
	const photo = (name: string, shows: string[], credit?: string) => ({
		id: name,
		url: `${name}.jpg`,
		thumbUrl: `${name}-t.jpg`,
		name,
		shows,
		...(credit ? { credit } : {}),
	});
	const a = city({
		name: "A",
		tourSegments: [{ name: "A High", endFraction: 1, bucket: "schools" }],
		photos: [
			photo("A Greenway", ["trail"], "Jo"),
			photo("A Park", ["park"], "Jo"),
			photo("A High", ["park"]),
		],
	});
	const b = city({
		name: "B",
		photos: [photo("B Greenway", ["trail"], "Sam")],
	});

	it("draws the kinds two cities have, and names who took them", () => {
		expect(cityLifeSection([a, b])).toEqual({
			rows: [
				{
					kind: "photos",
					label: "Trail",
					cells: [
						{ url: "A Greenway-t.jpg", name: "A Greenway" },
						{ url: "B Greenway-t.jpg", name: "B Greenway" },
					],
				},
			],
			credits: ["Jo", "Sam"],
		});
	});

	it("is nothing where no kind is shared", () => {
		expect(cityLifeSection([a, city({ name: "C" })])).toBeNull();
	});
});
