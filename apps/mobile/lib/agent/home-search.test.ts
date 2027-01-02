import { communityKey, highKey } from "@percho/shared/finder";
import { type LiveHome, traitBits } from "@percho/shared/finder-homes";
import type { ClientHome } from "@percho/shared/messages";
import { describe, expect, it } from "vitest";
import { homesSaid, leavesNone, placesLeft, showWords } from "../search/among";
import type { NamedPlace } from "../search/where-places";
import {
	type HomeFilters,
	NO_HOME_FILTERS,
	eitherNamed,
	homesAmong,
	homesNamed,
	likedChips,
	linksText,
	namedHomes,
	nothingNamed,
	searchHomes,
} from "./home-search";

const now = Date.parse("2026-12-23T12:00:00Z");
const home = (over: Partial<ClientHome>): ClientHome => ({
	id: "h",
	photo: null,
	price: 800_000,
	beds: 4,
	baths: 3,
	sqft: 2900,
	address: "412 Meadow Park Ln",
	community: "Park Meadows",
	office: null,
	mls: null,
	url: "https://www.percho.co/v/fmls/1",
	city: "Suwanee",
	lat: 34.05,
	lng: -84.07,
	listedAt: "2026-12-01",
	liked: false,
	picked: false,
	...over,
});
const fact = (over: Partial<LiveHome>): LiveHome => ({
	price: 1,
	beds: 1,
	baths: 1,
	sqft: 1,
	acres: 0.3,
	built: 2005,
	kind: "house",
	hoa: 100,
	traits: 0,
	pending: false,
	high: null,
	...over,
});
const place = (id: string, name: string, city: string): NamedPlace => ({
	id,
	name,
	city,
	state: "GA",
	features: {
		id,
		kind: "community",
		tags: [],
		point: { lat: 34.05, lng: -84.07 },
	},
});
const f = (over: Partial<HomeFilters>): HomeFilters => ({
	...NO_HOME_FILTERS,
	...over,
});

const PARK = place("park", "Park Meadows", "Suwanee");
const WIND = place("wind", "Windward", "Alpharetta");
const NORTH = highKey("North Gwinnett High School", "Gwinnett");
const HOMES = [
	home({ id: "a", mls: "7712345" }),
	home({
		id: "b",
		price: null,
		beds: null,
		address: "9 Elm St",
		listedAt: "2026-12-20",
	}),
	home({
		id: "c",
		community: "Windward",
		city: "Alpharetta",
		address: "20 Lake Windward Dr",
		mls: "7799999",
		liked: true,
	}),
];
const FACTS = new Map([
	[
		"park",
		{
			has: ["pool" as const],
			homes: [
				fact({ id: "a", traits: traitBits(["basement"]), high: NORTH }),
				fact({ id: "b", kind: "townhome" }),
				fact({ id: "under-contract", pending: true }),
			],
		},
	],
	["wind", { has: [], homes: [fact({ id: "c", hoa: 300 })] }],
	["empty", { has: ["golf" as const], homes: [] }],
]);
const AMONG = homesAmong(
	HOMES,
	FACTS,
	[PARK, WIND, place("empty", "Golf Club", "Duluth")],
	now,
);
const ids = (over: Partial<HomeFilters>) => {
	const out = searchHomes(HOMES, AMONG, f(over));
	return out && [...out.liked, ...out.more].map((h) => h.id);
};

describe("searchHomes", () => {
	it("sets the hearted communities' homes apart, each in the order given", () => {
		const out = searchHomes(HOMES, AMONG, NO_HOME_FILTERS);
		expect(out?.liked.map((h) => h.id)).toEqual(["c"]);
		expect(out?.more.map((h) => h.id)).toEqual(["a", "b"]);
	});

	it("is on the page before what Filters ask is in, and waits for it once something is asked", () => {
		expect(searchHomes(HOMES, null, NO_HOME_FILTERS)?.more).toHaveLength(2);
		expect(searchHomes(HOMES, null, f({ bedsMin: 3 }))).toBeNull();
		expect(searchHomes(HOMES, null, f({ listedDays: 7 }))).toBeNull();
	});

	it("asks the price, rooms and size of the listing as it is drawn", () => {
		// Search's answer, a few minutes older, has them at $1 and one bedroom.
		expect(ids({ budget: { min: 800_000, max: 800_000 } })).toEqual(["c", "a"]);
		expect(ids({ budget: { min: null, max: 900_000 } })).not.toContain("b");
		expect(ids({ bedsMin: 4 })).toEqual(["c", "a"]);
		expect(ids({ sqftMin: 3000 })).toEqual([]);
	});

	it("asks the rest as Search does", () => {
		expect(ids({ kinds: ["townhome"] })).toEqual(["b"]);
		expect(ids({ traits: ["basement"] })).toEqual(["a"]);
		expect(ids({ duesMax: 200 })).toEqual(["a", "b"]);
		expect(ids({ amenities: ["pool"] })).toEqual(["a", "b"]);
		expect(ids({ where: [NORTH] })).toEqual(["a"]);
		expect(ids({ where: ["Alpharetta|GA"] })).toEqual(["c"]);
		expect(ids({ where: [communityKey("Windward", "wind")] })).toEqual(["c"]);
	});

	it("asks how lately it was listed, by the listing's own date", () => {
		expect(ids({ listedDays: 7 })).toEqual(["b"]);
		expect(ids({ listedDays: 30 })).toEqual(["c", "a", "b"]);
		expect(ids({ listedDays: 7, where: ["Alpharetta|GA"] })).toEqual([]);
	});

	it("keeps a home Search's answer does not have yet, in its own community", () => {
		const late = [
			...HOMES,
			home({ id: "new", community: "Windward", city: "Alpharetta" }),
			home({ id: "far", community: "Nowhere Yet", city: "Cumming" }),
		];
		const among = homesAmong(late, FACTS, [PARK, WIND], now);
		const found = (over: Partial<HomeFilters>) =>
			searchHomes(late, among, f(over))?.more.map((h) => h.id);
		expect(found({ where: ["Alpharetta|GA"] })).toEqual(["new"]);
		expect(found({ where: ["Cumming|GA"] })).toEqual(["far"]);
		expect(found({ bedsMin: 4 })).toEqual(["a", "new", "far"]);
	});
});

describe("what the sheets choose from", () => {
	it("is the communities with a home to send, and the homes are what is counted", () => {
		expect(AMONG.places.map((p) => p.id)).toEqual(["park", "wind"]);
		expect(showWords(AMONG, NO_HOME_FILTERS)).toBe("Show 3 homes");
		expect(showWords(AMONG, f({ listedDays: 7 }))).toBe("Show 1 home");
		expect(leavesNone(AMONG, f({ listedDays: 7 }), { bedsMin: 2 })).toBe(true);
		expect(leavesNone(AMONG, NO_HOME_FILTERS, { amenities: ["golf"] })).toBe(
			true,
		);
	});

	it("offers the hearted communities first", () => {
		expect(likedChips(HOMES, AMONG)).toEqual([
			{ key: "Windward|community:wind", label: "Windward" },
		]);
		const none = HOMES.map((h) => ({ ...h, liked: false }));
		expect(likedChips(none, AMONG)).toEqual([]);
	});
});

describe("the box", () => {
	const named = namedHomes(HOMES);
	const typed = (words: string) => homesNamed(words, named).map((h) => h.id);

	it("finds a home by its address, as it is typed or pasted with its city", () => {
		expect(typed("412 mea")).toEqual(["a"]);
		expect(typed("412 Meadow Park Ln, Suwanee")).toEqual(["a"]);
		expect(typed("windward")).toEqual(["c"]);
		expect(typed("ward")).toEqual([]);
		// Its city is a place to choose, not every home in it.
		expect(typed("suwanee")).toEqual([]);
		expect(typed("  ")).toEqual([]);
	});

	it("finds a home by its FMLS number, however that is written", () => {
		for (const words of ["7712345", "FMLS #7712345", "fmls 77123", "#77123"])
			expect(typed(words)).toEqual(["a"]);
		expect(typed("77")).toEqual([]);
	});

	// Windward has a tour; Park Meadows has homes for sale and none.
	const TOURED = {
		places: [WIND],
		offers: { areas: [], cities: [] },
		homes: FACTS,
	};
	const rows = (
		words: string,
		kind: "communities" | "homes",
		among: typeof AMONG | null = AMONG,
	) =>
		eitherNamed(words, kind, TOURED, among).map((r) => [
			r.key,
			r.name,
			r.sub,
			r.homes ?? false,
		]);

	it("with homes up, names the homes in a place, and the community to pick under them", () => {
		expect(rows("windward", "homes")).toEqual([
			["Windward|community:wind", "Homes in Windward", "1 for sale", true],
			[undefined, "Windward", expect.stringContaining("Alpharetta"), false],
		]);
		expect(rows("suwanee", "homes")).toEqual([
			["Suwanee|GA", "Suwanee", "City · 2 homes", false],
		]);
		expect(rows("north gwin", "homes")).toEqual([
			[
				NORTH,
				expect.any(String),
				"High school · Gwinnett County · 1 home",
				false,
			],
		]);
	});

	it("offers a community with no tour as its homes alone, whichever is up", () => {
		const park = [
			[
				"Park Meadows|community:park",
				"Homes in Park Meadows",
				"2 for sale",
				true,
			],
		];
		expect(rows("park mea", "homes")).toEqual(park);
		expect(rows("park mea", "communities")).toEqual(park);
	});

	it("with communities up, names the one to pick, before the homes are in too", () => {
		const wind = [
			[undefined, "Windward", expect.stringContaining("Alpharetta"), false],
		];
		expect(rows("windward", "communities")).toEqual(wind);
		expect(rows("windward", "communities", null)).toEqual(wind);
		expect(rows("windward", "homes", null)).toEqual(wind);
		expect(rows("park mea", "communities", null)).toEqual([]);
	});

	it("says what was not found", () => {
		expect(nothingNamed("850 Lake Medlock Dr")).toBe(
			"Percho has no home for sale at that address.",
		);
		expect(nothingNamed("FMLS #7000000")).toBe(
			"No home for sale here has that FMLS number.",
		);
		expect(nothingNamed("https://www.zillow.com/homedetails/x")).toMatch(
			/from that link/,
		);
		expect(nothingNamed("xyz")).toBe("Nothing by that name yet.");
	});
});

describe("communities under the same conditions", () => {
	const both = { ...AMONG, communities: true as const };
	const left = (over: Partial<HomeFilters>) =>
		placesLeft(both, f(over))?.map((p) => p.place.id);

	it("keeps a community with a home that fits, how lately it was listed too", () => {
		expect(left({ kinds: ["townhome"] })).toEqual(["park"]);
		expect(left({ listedDays: 7 })).toEqual(["park"]);
		expect(left({ listedDays: 30 })).toEqual(["park", "wind"]);
		// One home is new and another has a basement: no one home is both.
		expect(left({ listedDays: 7, traits: ["basement"] })).toEqual([]);
	});

	it("does not know how lately before the homes to send are in", () => {
		const early = {
			places: both.places,
			homes: FACTS,
			communities: true as const,
		};
		expect(placesLeft(early, f({ listedDays: 7 }))).toBeNull();
		expect(showWords(early, f({ listedDays: 7 }))).toBe("Done");
		expect(leavesNone(early, NO_HOME_FILTERS, { listedDays: 7 })).toBe(false);
	});

	it("counts communities on the sheets, and greys what leaves none", () => {
		expect(showWords(both, NO_HOME_FILTERS)).toBe("Show 2 communities");
		expect(showWords(both, f({ listedDays: 7 }))).toBe("Show 1 community");
		expect(leavesNone(both, f({ listedDays: 7 }), { duesMax: 200 })).toBe(
			false,
		);
		expect(
			leavesNone(both, f({ listedDays: 7 }), { where: ["Alpharetta|GA"] }),
		).toBe(true);
	});

	it("says how many of a community's homes fit, of all it has", () => {
		expect(homesSaid(both, PARK, NO_HOME_FILTERS)).toBe("2 for sale");
		expect(homesSaid(both, PARK, f({ listedDays: 7 }))).toBe(
			"1 of 2 homes fit",
		);
	});
});

describe("linksText", () => {
	const a = {
		what: "home" as const,
		name: "412 Meadow Park Ln",
		url: "https://www.percho.co/v/fmls/1",
	};
	const wind = {
		what: "community" as const,
		name: "Windward",
		url: "https://www.percho.co/c/windward",
	};

	it("is what it is called over its page, for one and for several", () => {
		expect(linksText("Vivian", [a])).toBe(
			"Vivian, a home I’d like you to see: 412 Meadow Park Ln\nhttps://www.percho.co/v/fmls/1",
		);
		expect(linksText("Vivian", [wind])).toBe(
			"Vivian, a community I’d like you to see: Windward\nhttps://www.percho.co/c/windward",
		);
		expect(
			linksText("Vivian", [a, { ...a, name: "9 Elm St", url: null }]),
		).toBe(
			"Vivian, 2 homes I’d like you to see:\n\n412 Meadow Park Ln\nhttps://www.percho.co/v/fmls/1\n\n9 Elm St",
		);
	});

	it("says both kinds, and keeps the order they were picked in", () => {
		const text = linksText("Lily", [a, wind, a]);
		expect(text).toMatch(
			/^Lily, a community and 2 homes I’d like you to see:\n/,
		);
		expect(text.indexOf("Meadow")).toBeLessThan(text.indexOf("Windward"));
	});
});
