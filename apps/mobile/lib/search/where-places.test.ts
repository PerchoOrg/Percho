import {
	NO_FILTERS,
	areaKey,
	cityKey,
	findPlaces,
	finderQuery,
	highKey,
} from "@percho/shared/finder";
import type { LiveHome, LiveHomes } from "@percho/shared/finder-homes";
/** The places the box names, open to the whole country (phase1602, phase1653). */
import { describe, expect, it } from "vitest";
import type { CommunityCardV3 } from "../feed/card-types";
import type { GeoUnit } from "../feed/geo-unit";
import { communityFeatures } from "../feed/place-score";
import { whereChips, whereNamed, wherePlaces } from "./where-places";

const community = (
	name: string,
	city: string,
	state: string,
	at: [number, number],
	price: number,
) =>
	({
		id: name,
		slug: name.toLowerCase(),
		kind: "community",
		name,
		city,
		state,
		lat: at[0],
		lng: at[1],
		geoUnitId: `city:${city.toLowerCase()}-${state.toLowerCase()}`,
		priceRange: { lo: price, mid: price, hi: price },
	}) as unknown as CommunityCardV3;

const unit = (
	level: "city" | "area",
	name: string,
	slug: string,
	state: string,
	at: [number, number],
	price: string,
	more: Partial<GeoUnit> = {},
): GeoUnit => ({
	id: `${level}:${slug}`,
	level,
	name,
	state,
	centroid: { lat: at[0], lng: at[1] },
	heroUrl: `https://videodelivery.net/${slug}/thumbnails/thumbnail.jpg?time=1s`,
	...(level === "city" ? { citySlug: slug } : { areaSlug: slug }),
	glance: {
		place: { lead: name, rest: "" },
		cells: [{ value: price, label: "median price" }],
	},
	communityCount: 0,
	sampleCommunityNames: [],
	stats: {},
	...more,
});

const ATL = "greater-atlanta-ga";
const SEA = "greater-seattle-wa";
const POOL = {
	communities: [
		community("Laurel", "Suwanee", "GA", [34.05, -84.07], 600_000),
		community("Eagle's Landing", "Mcdonough", "GA", [33.45, -84.15], 400_000),
		// 244 miles out: in no part of Atlanta.
		community("Fripp Island", "Fripp Island", "SC", [32.32, -80.47], 900_000),
	],
	geoUnits: [
		unit("city", "Suwanee", "suwanee-ga", "GA", [34.05, -84.07], "$535K"),
		unit("city", "Seattle", "seattle-wa", "WA", [47.6, -122.33], "$850K"),
		unit("city", "Bellevue", "bellevue-wa", "WA", [47.61, -122.2], "$1.5M"),
	],
	areas: [
		unit("area", "Greater Seattle", SEA, "WA", [47.62, -122.35], "$725K", {
			citySlugs: ["seattle-wa", "bellevue-wa"],
			also: "Seattle-Tacoma-Bellevue, WA",
		}),
		unit("area", "Greater Atlanta", ATL, "GA", [33.76, -84.42], "$403K", {
			citySlugs: ["suwanee-ga"],
		}),
	],
};
const BASIC = {
	areas: [
		{
			slug: "greater-new-york-ny",
			name: "Greater New York",
			state: "NY",
			also: "New York-Newark-Jersey City, NY-NJ",
			posterUrl: "https://www.percho.co/api/photo/square/basic-cards/ny.jpg",
			lat: 40.66,
			lng: -73.94,
			price: 699_000,
		},
		{
			slug: "dallas-fort-worth-tx",
			name: "Dallas–Fort Worth",
			state: "TX",
			also: "Dallas-Fort Worth-Arlington, TX",
			lat: 32.8,
			lng: -96.8,
			price: 412_000,
		},
		{
			slug: "washington-dc-area-dc",
			name: "Washington, D.C. Area",
			state: "DC",
			also: "Washington-Arlington-Alexandria, DC-VA-MD-WV",
		},
	],
	cities: [
		{ slug: "dallas-ga", name: "Dallas", state: "GA", lat: 33.9, lng: -84.8 },
		{ slug: "mcdonough-ga", name: "McDonough", state: "GA" },
	],
};
const WHERE = wherePlaces(POOL, BASIC);
const COMMUNITIES = POOL.communities.map((c) => ({
	id: c.id,
	name: c.name,
	city: c.city,
	...(c.state ? { state: c.state } : {}),
	features: communityFeatures(c),
	...(c.priceRange ? { priceRange: c.priceRange } : {}),
}));
const ALL = [...WHERE.areas, ...WHERE.cities, ...COMMUNITIES];
const find = (f: Partial<typeof NO_FILTERS>) =>
	findPlaces(ALL, { ...NO_FILTERS, ...f }).map((p) => p.id);

const ATLANTA = areaKey("Greater Atlanta", ATL);
const SEATTLE = areaKey("Greater Seattle", SEA);
const DALLAS = areaKey("Dallas–Fort Worth", "dallas-fort-worth-tx");

describe("wherePlaces", () => {
	it("puts Atlanta first, then those with a film, then the largest", () => {
		expect(WHERE.areas.map((a) => a.name)).toEqual([
			"Greater Atlanta",
			"Greater Seattle",
			"Greater New York",
			"Dallas–Fort Worth",
			"Washington, D.C. Area",
		]);
	});
	it("draws each as its card does", () => {
		const [atlanta] = WHERE.areas;
		expect(atlanta?.lines).toMatchObject({ price: "$403K", where: "GA" });
		const ny = WHERE.areas[2];
		expect(ny?.lines.price).toBe("$699K");
		expect(ny?.imageUrl).toBe(
			"https://www.percho.co/api/photo/full/basic-cards/ny.jpg",
		);
	});
});

describe("what a place chosen finds", () => {
	it("is no city and no metro area until one is named", () => {
		expect(find({})).toEqual(["Laurel", "Eagle's Landing", "Fripp Island"]);
		expect(find({ budget: { min: null, max: 500_000 } })).toEqual([
			"Eagle's Landing",
		]);
	});
	it("is the place itself, then the communities in it", () => {
		expect(find({ where: [cityKey("Suwanee", "GA")] })).toEqual([
			"city:suwanee-ga",
			"Laurel",
		]);
		expect(find({ where: [ATLANTA] })).toEqual([
			`area:${ATL}`,
			"Laurel",
			"Eagle's Landing",
		]);
	});
	it("is a metro area's cities where it has no community", () => {
		expect(find({ where: [SEATTLE] })).toEqual([
			`area:${SEA}`,
			"city:seattle-wa",
			"city:bellevue-wa",
		]);
	});
	it("is a metro area's communities once it has one", () => {
		const kirkland = community(
			"Rose Hill",
			"Bellevue",
			"WA",
			[47.6, -122.2],
			1_000_000,
		);
		const later = wherePlaces(
			{ ...POOL, communities: [...POOL.communities, kirkland] },
			BASIC,
		);
		expect(later.cities.find((c) => c.name === "Bellevue")?.area).toBe(
			undefined,
		);
	});
	it("is the one card where there is nothing else", () => {
		expect(find({ where: [DALLAS] })).toEqual(["area:dallas-fort-worth-tx"]);
	});
	it("tells Dallas, Georgia from Dallas–Fort Worth", () => {
		expect(find({ where: [cityKey("Dallas", "GA")] })).toEqual([
			"city:dallas-ga",
		]);
	});
	it("takes a city whichever way a record spells it", () => {
		expect(find({ where: [cityKey("McDonough", "GA")] })).toEqual([
			"city:mcdonough-ga",
			"Eagle's Landing",
		]);
	});
	it("keeps the older keys: a name alone, a part, a city in a part", () => {
		expect(find({ where: ["Suwanee"] })).toEqual(["city:suwanee-ga", "Laurel"]);
		expect(find({ where: ["|south"] })).toEqual(["Eagle's Landing"]);
		expect(find({ where: ["Suwanee|northeast"] })).toEqual([
			"city:suwanee-ga",
			"Laurel",
		]);
	});
	it("holds a place to a price, and to nothing it cannot answer", () => {
		const cheap = { min: null, max: 800_000 };
		expect(find({ where: [SEATTLE], budget: cheap })).toEqual([`area:${SEA}`]);
		expect(find({ where: [DALLAS], amenities: ["pool"] })).toEqual([]);
	});
});

describe("asking the server", () => {
	it("sends no comma inside a name: commas part them", () => {
		const dc = areaKey("Washington, D.C. Area", "washington-dc-area-dc");
		expect(finderQuery({ ...NO_FILTERS, where: [dc] }, "all")).toBe(
			`where=${encodeURIComponent("Washington D.C. Area|washington-dc-area-dc")}`,
		);
	});
});

describe("whereChips", () => {
	it("offers the parts that hold a community and the cities with the most", () => {
		const suwanee = COMMUNITIES.filter((c) => c.city === "Suwanee");
		const { parts, cities } = whereChips([...COMMUNITIES, ...suwanee]);
		expect(parts).toEqual([
			{ key: "|northeast", label: "Northeast" },
			{ key: "|south", label: "South" },
		]);
		expect(cities.map((c) => c.label)).toEqual([
			"Suwanee",
			"Fripp Island",
			"Mcdonough",
		]);
		expect(cities[0]?.key).toBe("Suwanee|GA");
	});
});

const LAMBERT = highKey("Lambert High School", "Forsyth");
const HOME: LiveHome = {
	price: 600_000,
	beds: 4,
	baths: 3,
	sqft: 3000,
	acres: 0.3,
	built: 2001,
	kind: "house",
	hoa: 90,
	traits: 0,
	pending: false,
	high: LAMBERT,
};
const LIVE: LiveHomes = new Map([["Laurel", { has: [], homes: [HOME] }]]);

describe("whereNamed", () => {
	const named = (q: string) =>
		whereNamed(q, WHERE, COMMUNITIES, LIVE).map((r) => `${r.name} — ${r.sub}`);

	it("finds a metro area by its name, a main city or a state it is in", () => {
		expect(named("tacoma")).toEqual([
			"Greater Seattle — Metro area · Washington",
		]);
		expect(named("fort w")).toEqual(["Dallas–Fort Worth — Metro area · Texas"]);
		expect(named("texas")).toEqual(["Dallas–Fort Worth — Metro area · Texas"]);
		expect(named("NJ")).toEqual(["Greater New York — Metro area · New York"]);
		expect(named("new jersey")).toEqual([
			"Greater New York — Metro area · New York",
		]);
	});
	it("finds a city, a part of Atlanta, a community's city with no card", () => {
		expect(named("dallas")).toEqual([
			"Dallas — City · Georgia",
			"Dallas–Fort Worth — Metro area · Texas",
		]);
		expect(named("south")).toEqual(["South of Atlanta — Part of Atlanta"]);
		expect(named("fripp")).toEqual([
			"Fripp Island — City · South Carolina",
			"Fripp Island — Community · Fripp Island",
		]);
		// Once, though a community's record spells it otherwise.
		expect(named("mcd")).toEqual(["McDonough — City · Georgia"]);
	});
	it("finds a high school its homes are in, and a community, which is not a place to choose", () => {
		expect(whereNamed("lambert", WHERE, COMMUNITIES, LIVE)).toEqual([
			{
				id: LAMBERT,
				key: LAMBERT,
				name: "Lambert High School",
				sub: "High school · Forsyth County",
			},
		]);
		expect(whereNamed("laurel", WHERE, COMMUNITIES, LIVE)).toEqual([
			{ id: "Laurel", name: "Laurel", sub: "Community · Suwanee" },
		]);
		// The schools wait for the homes; the rest does not.
		expect(whereNamed("lambert", WHERE, COMMUNITIES, null)).toEqual([]);
	});
	it("finds nothing for a name we do not have", () => {
		expect(named("paris")).toEqual([]);
		expect(named("  ")).toEqual([]);
	});
});
