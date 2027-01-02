import type { CityDetailDTO } from "@percho/shared/city";
import { describe, expect, it } from "vitest";
import {
	cityCommunities,
	cityConvenience,
	cityCrime,
	cityHazards,
	cityLife,
	cityPeople,
	cityPrice,
	cityRoute,
	citySchools,
	cityWork,
	ruler,
} from "./sections";

const src = { name: "U.S. Census Bureau, ACS 2020–2024" };
const city: CityDetailDTO = {
	id: "c1",
	slug: "alpharetta-ga",
	name: "Alpharetta",
	state: "GA",
	tagline: "",
	summary: "",
	locationNote: "",
	rankings: [
		{
			rank: "#6",
			scope: "in Georgia",
			title: "Lake Windward Elementary School",
			detail: "",
			source: { name: "U.S. News" },
		},
		{
			rank: "#2",
			scope: "in Georgia",
			title: "Best Places to Live",
			detail: "",
			source: { name: "U.S. News & World Report", year: "2026–27" },
		},
	],
	stats: [
		{ label: "People in its ZIP codes", value: "146,100", note: "ACS" },
		{ label: "Population", value: "65,818", note: "2020 census" },
		{ label: "People here by day", value: "122,000" },
		{ label: "Median rent", value: "$1,948", note: "a month" },
		{ label: "Average trip to work", value: "27 min · one way" },
	],
	compare: {
		against: "Georgia",
		rows: [
			{
				label: "Median household income",
				city: { value: 147612, display: "$147,612" },
				state: { value: 77353, display: "$77,353" },
				takeaway: "1.9× the state",
			},
			{
				label: "Median home value (Census)",
				city: { value: 649000, display: "$649,000" },
				state: { value: 303300, display: "$303,300" },
				takeaway: "2.1× the state",
			},
		],
		source: src,
	},
	history: [],
	growth: {
		series: [
			{ label: "1980", value: 3128 },
			{ label: "2000", value: 34854 },
			{ label: "2020", value: 65818 },
		],
		takeaway: "21× since 1980",
		source: src,
	},
	education: {
		schools: [
			{
				level: "elementary",
				name: "Lake Windward Elementary",
				rank: "#6",
				scope: "in Georgia",
				detail: "",
				source: { name: "U.S. News" },
			},
		],
		measure: "Graduate in 4 years · class of 2025",
		rows: [
			{ label: "Alpharetta HS", pct: 98.4, display: "98.4%" },
			{ label: "Fulton district", pct: 91.9, display: "91.9%", baseline: true },
		],
		note: "",
	},
	gettingAround: [
		{
			label: "Hartsfield-Jackson · 34 mi",
			value: "50–70 min",
			minutes: { min: 50, max: 70 },
		},
		{
			label: "Downtown Atlanta · 26 mi",
			value: "~45 min",
			minutes: { min: 45, max: 65 },
		},
		{
			label: "MARTA North Springs · 13 mi",
			value: "",
			minutes: { min: 24, max: 24 },
		},
		{ label: "Georgia 400", value: "the city's highway" },
	],
	planning: [],
	sources: [],
	tourSegments: [
		{ name: "Avalon", endFraction: 0.2, bucket: "life" },
		{ name: "City Hall", endFraction: 0.4, bucket: "about" },
		{ name: "Alpharetta High", endFraction: 0.6, bucket: "schools" },
	],
	photos: [
		{ id: "1", url: "u1", thumbUrl: "t1", name: "Avalon" },
		{ id: "2", url: "u2", thumbUrl: "t2", name: "Avalon" },
		{ id: "3", url: "u3", thumbUrl: "t3", name: "City Hall" },
		{ id: "4", url: "u4", thumbUrl: "t4", name: "Alpharetta High" },
	],
	credits: { google: [], commons: [] },
	price: { mid: 725000, sales: 900 },
	propertyTaxPct: 1.02,
	priceTrend: {
		area: { name: "Alpharetta", from: "2026-10", k: [728, 731] },
		base: { name: "Greater Atlanta", from: "2026-10", k: [390, 391] },
	},
	peers: {
		area: "Greater Atlanta",
		cities: [
			{ name: "Forest Park", mid: 225000 },
			{ name: "Marietta", mid: 450000 },
			{ name: "Alpharetta", mid: 725000 },
			{ name: "Roswell", mid: 640000 },
			{ name: "Milton", mid: 1225000 },
		],
	},
	communities: {
		count: 38,
		rows: [
			{ slug: "windward", name: "Windward", photo: "w.jpg", mid: 890000 },
			{ slug: "avalon", name: "Avalon", photo: "a.jpg" },
		],
	},
	allSchools: [
		{ name: "Lake Windward Elementary", level: "elementary", share: 1 },
		{ name: "Creek View Elementary", level: "elementary", share: 12 },
		{ name: "Alpharetta High", level: "high", share: 4 },
	],
	everyday: [
		{
			kind: "Groceries",
			places: [
				{ name: "Publix", miles: 0.4 },
				{ name: "Publix", miles: 0.9 },
				{ name: "Kroger", miles: 1 },
				{ name: "Sprouts Farmers Market", miles: 1.2 },
				{ name: "Whole Foods", miles: 2 },
			],
		},
		{
			kind: "Library",
			places: [
				{ name: "Library 4", miles: 1 },
				{
					name: "Fulton County Library System Alpharetta Branch Annex",
					miles: 1,
				},
			],
		},
	],
	work: {
		residents: {
			home: 31.24,
			stateHome: 15.9,
			against: "Georgia",
			fields: [
				{ name: "Professional & business", pct: 27.6 },
				{ name: "Education & health care", pct: 17.2 },
				{ name: "Finance & real estate", pct: 12.4 },
			],
			source: "U.S. Census Bureau, ACS 2020–2024",
		},
		employers: {
			rows: [
				{ name: "Morgan Stanley", people: 2500 },
				{ name: "Equifax", people: 2000 },
			],
			year: 2025,
		},
	},
	violentCrime: {
		rate: 60,
		stateRate: 305,
		usRate: 330,
		against: "Georgia",
		year: 2025,
		agency: "Alpharetta Police Department",
		source: { name: "FBI Crime Data Explorer" },
	},
	hazards: {
		overall: "Relatively Low",
		tracts: 30,
		miles: 5,
		version: "December 2025",
		rows: [
			{ label: "Tornado", rating: "Relatively Moderate" },
			{ label: "Flood", rating: "Relatively Low" },
		],
	},
};

describe("ruler", () => {
	it("places each on a line from the lowest to the highest", () => {
		const line = ruler(
			[
				{ name: "a", value: 100 },
				{ name: "b", value: 300 },
				{ name: "c", value: 200 },
			],
			{ name: "c", value: 200 },
			String,
		);
		expect(line).toEqual({
			dots: [0, 1],
			own: { at: 0.5, figure: "200", name: "c" },
			low: { figure: "100", name: "a" },
			high: { figure: "300", name: "b" },
		});
	});

	it("is not drawn where all stand at one figure, or there are none", () => {
		expect(ruler([], { name: "x", value: 1 }, String)).toBeNull();
		expect(
			ruler([{ name: "a", value: 5 }], { name: "a", value: 5 }, String),
		).toBeNull();
	});
});

describe("a city's sections", () => {
	it("Price: the card's figure, its line, and a payment without dues", () => {
		const price = cityPrice(city);
		expect(price?.amount).toBe("$725K");
		expect(price?.line).toBe("median sale price · median rent $1,948 a month");
		expect(price?.trend).toEqual(city.priceTrend);
		expect(price?.calc).toEqual({
			priceUsd: 725000,
			taxRate: 0.0102,
			hoaMonthlyUsd: 0,
		});
	});

	it("Price: the Census's value for a city with no sales of its own, and says so", () => {
		const { price, peers, propertyTaxPct, ...rest } = city;
		const view = cityPrice(rest);
		expect(view?.amount).toBe("$649K");
		expect(view?.line).toBe(
			"median home value, Census · median rent $1,948 a month",
		);
		expect(view?.calc?.taxRate).toBe(0.0085);
		// Neither: the newest month of its line, and nothing without one.
		const bare = { ...rest, compare: { ...city.compare, rows: [] } };
		expect(cityPrice(bare)).toMatchObject({
			amount: "$731K",
			line: "typical home value · median rent $1,948 a month",
			calc: { priceUsd: 731000 },
		});
		expect(cityPrice({ ...bare, priceTrend: undefined })).toBeNull();
	});

	it("Communities: how many have a film, and the ones shown", () => {
		expect(cityCommunities(city)).toEqual({
			corner: "38 with a video tour",
			basic: false,
			rows: [
				{ slug: "windward", name: "Windward", photo: "w.jpg", price: "$890K" },
				{ slug: "avalon", name: "Avalon", photo: "a.jpg" },
			],
		});
		expect(cityCommunities({ ...city, communities: undefined })).toBeNull();
	});

	it("Communities: those with no film follow, and a city of none has the row too", () => {
		const moreCommunities = [
			{ slug: "kedron", name: "Kedron Hills", photo: "k.jpg", mid: 512000 },
		];
		const both = cityCommunities({ ...city, moreCommunities });
		expect(both?.corner).toBe("38 with a video tour");
		expect(both?.basic).toBe(true);
		expect(both?.rows.map((r) => r.slug)).toEqual([
			"windward",
			"avalon",
			"kedron",
		]);
		const none = cityCommunities({
			...city,
			communities: undefined,
			moreCommunities,
		});
		expect(none).toEqual({
			basic: true,
			rows: [
				{
					slug: "kedron",
					name: "Kedron Hills",
					photo: "k.jpg",
					price: "$512K",
				},
			],
		});
	});

	it("Life: the film's own places, each once, and one ranking that is not a school's", () => {
		expect(cityLife(city)).toEqual({
			photos: [
				{ url: "t1", label: "Avalon" },
				{ url: "t3", label: "City Hall" },
			],
			line: "#2 in Georgia · Best Places to Live · U.S. News & World Report, 2026–27",
		});
		expect(cityLife({ ...city, photos: city.photos?.slice(0, 2) })).toBeNull();
	});

	it("Schools: a level a row from the full list, the best named from the same list", () => {
		const schools = citySchools(city);
		expect(schools?.link).toBe("All 3 schools");
		expect(schools?.levels).toEqual([
			{
				level: "Elementary",
				count: "2 schools · 1 in the top 10%",
				shares: [1, 12],
				best: { name: "Lake Windward Elementary", share: "Top 1%" },
			},
			{
				level: "High",
				count: "1 school · 1 in the top 10%",
				shares: [4],
				best: { name: "Alpharetta High", share: "Top 4%" },
			},
		]);
		expect(schools?.ranked).toEqual([]);
		expect(
			schools?.graduation?.rows.map((r) => [r.who, r.display, r.own]),
		).toEqual([
			["Alpharetta HS", "98.4%", true],
			["Fulton district", "91.9%", false],
		]);
	});

	it("Schools: the published ranks where no list of schools came", () => {
		const schools = citySchools({ ...city, allSchools: [] });
		expect(schools?.link).toBe("State ranks");
		expect(schools?.levels).toEqual([]);
		expect(schools?.ranked).toEqual([
			{
				rank: "#6",
				name: "Lake Windward Elementary",
				note: "Elementary · in Georgia",
			},
		]);
	});

	it("Convenience: three names a kind, each once, none a map's label or a sentence", () => {
		expect(cityConvenience(city)).toEqual({
			rows: [
				{
					kind: "Groceries",
					icon: "shop",
					names: "Publix · Kroger · Sprouts Farmers Market",
				},
			],
		});
		expect(cityConvenience({ ...city, everyday: [] })).toBeNull();
	});

	it("Work: three figures, the employers on one scale, the fields and the rest", () => {
		const work = cityWork(city);
		expect(work?.figures).toEqual([
			{ figure: "122,000", label: "people here by day" },
			{ figure: "31.2%", label: "work from home", note: "Georgia 15.9%" },
			{ figure: "27", unit: "min", label: "average trip to work" },
		]);
		expect(work?.employers).toEqual({
			caption: "Largest employers · 2025",
			rows: [
				{ name: "Morgan Stanley", people: "2,500", share: 1 },
				{ name: "Equifax", people: "2,000", share: 0.8 },
			],
		});
		expect(work?.fields).toEqual({
			rows: [
				{ name: "Professional & business", pct: 28 },
				{ name: "Education & health care", pct: 17 },
				{ name: "Finance & real estate", pct: 12 },
			],
			rest: 43,
		});
		expect(work?.source).toBe(
			"Employers: from public web pages · U.S. Census Bureau, ACS 2020–2024",
		);
		const sourced = (source?: string) =>
			cityWork({
				...city,
				work: {
					...city.work,
					jobs: { count: 24081, year: 2024, ...(source ? { source } : {}) },
				},
			})?.source;
		expect(sourced()).toContain("Employers and jobs: from public web pages");
		expect(sourced("U.S. Census Bureau, LEHD")).toBe(
			"Employers: from public web pages · Jobs: U.S. Census Bureau, LEHD 2024 · U.S. Census Bureau, ACS 2020–2024",
		);
	});

	it("Work: the city's own count of jobs before the people there by day", () => {
		const work = cityWork({
			...city,
			work: { jobs: { count: 32421, year: 2022 } },
		});
		expect(work?.figures[0]).toEqual({
			figure: "32,421",
			label: "jobs in the city",
		});
		expect(cityWork({ ...city, work: undefined })).toBeNull();
	});

	it("Getting around: the nearest first, the card's figure, short names", () => {
		expect(cityRoute(city)).toEqual({
			stops: [
				{ icon: "train", minutes: 24, name: "MARTA rail" },
				{ icon: "city", minutes: 55, name: "Downtown" },
				{ icon: "plane", minutes: 60, name: "Airport" },
			],
			notes: ["Georgia 400, the city's highway"],
		});
		expect(cityRoute({ ...city, gettingAround: [] })).toBeNull();
	});

	it("Crime: the city, its state and the country, and who reported", () => {
		const crime = cityCrime(city);
		expect(crime?.scope).toBe("2025");
		expect(crime?.rows.map((r) => [r.who, r.rate, r.own])).toEqual([
			["Alpharetta", 60, true],
			["Georgia", 305, false],
			["U.S.", 330, false],
		]);
		expect(crime?.note).toBe(
			"Reported by the Alpharetta Police Department · source: FBI",
		);
		expect(cityCrime({ ...city, violentCrime: undefined })).toBeNull();
	});

	it("Crime: a city with no police of its own has its county's, said as that", () => {
		const crime = cityCrime({
			...city,
			violentCrime: city.violentCrime && {
				...city.violentCrime,
				agency: "DeKalb County Police Department",
				level: "county",
				place: "DeKalb County",
			},
		});
		expect(crime?.rows[0]).toMatchObject({ who: "DeKalb County", own: true });
		expect(crime?.note).toBe(
			"The area the DeKalb County Police Department serves, not Alpharetta alone · source: FBI",
		);
	});

	it("People: who has the address, who is inside the limits, and the state beside", () => {
		const people = cityPeople(city);
		expect(people?.amount).toBe("146,100");
		expect(people?.line).toBe(
			"people with an Alpharetta address · 65,818 inside the city limits",
		);
		expect(people?.trend).toEqual({
			values: [3128, 34854, 65818],
			change: "21×",
			since: "since 1980",
			basis: "residents inside the city limits, 1980–2020",
		});
		expect(people?.rows).toHaveLength(1);
		expect(people?.rows[0]?.bars.map((b) => b.display)).toEqual([
			"$147,612",
			"$77,353",
		]);
	});

	it("People: residents, for a city counted only inside its limits", () => {
		const people = cityPeople({
			...city,
			stats: city.stats.filter((s) => s.label === "Population"),
		});
		expect(people?.amount).toBe("65,818");
		expect(people?.line).toBe("residents");
	});

	it("Natural hazards: FEMA's one word, and what it rates moderate or higher", () => {
		expect(cityHazards(city)).toEqual({
			overall: "Relatively Low",
			highest: ["Tornado"],
			source: "FEMA National Risk Index, December 2025",
		});
		expect(cityHazards({ ...city, hazards: undefined })).toBeNull();
	});
});
