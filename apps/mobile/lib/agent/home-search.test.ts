import type { ClientHome } from "@percho/shared/messages";
import { describe, expect, it } from "vitest";
import {
	LIKED,
	NO_HOME_FILTERS,
	filterChips,
	homeFits,
	homeNamed,
	homesText,
	looksLikeAddress,
	searchHomes,
	whereOptions,
	withoutChip,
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
const f = (over: Partial<typeof NO_HOME_FILTERS>) => ({
	...NO_HOME_FILTERS,
	...over,
});

describe("homeFits", () => {
	it("passes everything with nothing asked", () => {
		expect(
			homeFits(home({ price: null, beds: null }), NO_HOME_FILTERS, now),
		).toBe(true);
	});

	it("holds a home to where: the hearted communities, or a city", () => {
		const where = f({ where: [LIKED, "Johns Creek"] });
		expect(homeFits(home({ liked: true }), where, now)).toBe(true);
		expect(homeFits(home({ city: "Johns Creek" }), where, now)).toBe(true);
		expect(homeFits(home({}), where, now)).toBe(false);
	});

	it("holds it to the price, and a home with none to no price asked", () => {
		const budget = f({ budget: { min: null, max: 900_000 } });
		expect(homeFits(home({}), budget, now)).toBe(true);
		expect(homeFits(home({ price: 950_000 }), budget, now)).toBe(false);
		expect(homeFits(home({ price: null }), budget, now)).toBe(false);
		expect(
			homeFits(home({}), f({ budget: { min: 850_000, max: null } }), now),
		).toBe(false);
	});

	it("holds it to rooms and size", () => {
		expect(homeFits(home({}), f({ bedsMin: 4 }), now)).toBe(true);
		expect(homeFits(home({}), f({ bedsMin: 5 }), now)).toBe(false);
		expect(homeFits(home({ baths: 2.5 }), f({ bathsMin: 3 }), now)).toBe(false);
		expect(homeFits(home({ sqft: null }), f({ sqftMin: 2000 }), now)).toBe(
			false,
		);
	});

	it("holds it to how lately it was listed, by the listing's own date", () => {
		expect(
			homeFits(home({ listedAt: "2026-12-20" }), f({ listedDays: 7 }), now),
		).toBe(true);
		expect(homeFits(home({}), f({ listedDays: 7 }), now)).toBe(false);
		expect(homeFits(home({}), f({ listedDays: 30 }), now)).toBe(true);
	});
});

describe("the box", () => {
	it("finds a home by part of its address, its community or its city", () => {
		expect(homeNamed(home({}), "meadow park")).toBe(true);
		expect(homeNamed(home({}), "Park Meadows suwanee")).toBe(true);
		expect(homeNamed(home({}), "412 Meadow Park Ln.")).toBe(true);
		expect(homeNamed(home({}), "duluth")).toBe(false);
		expect(homeNamed(home({}), "  ")).toBe(true);
	});

	it("looks an address up only when it names no home here", () => {
		expect(looksLikeAddress("850 Lake Medlock Dr", 0)).toBe(true);
		expect(looksLikeAddress("850 Lake Medlock Dr", 2)).toBe(false);
		expect(looksLikeAddress("suwanee", 0)).toBe(false);
	});
});

describe("homesText", () => {
	it("is a home's address over its page, for one and for several", () => {
		expect(homesText("Vivian", [home({})])).toBe(
			"Vivian, a home I’d like you to see: 412 Meadow Park Ln\nhttps://www.percho.co/v/fmls/1",
		);
		expect(
			homesText("Vivian", [home({}), home({ address: "9 Elm St", url: null })]),
		).toBe(
			"Vivian, 2 homes I’d like you to see:\n\n412 Meadow Park Ln\nhttps://www.percho.co/v/fmls/1\n\n9 Elm St",
		);
	});
});

describe("searchHomes", () => {
	it("sets the hearted communities' homes apart, each in the order given", () => {
		const homes = [
			home({ id: "a" }),
			home({ id: "b", liked: true }),
			home({ id: "c", price: 2_000_000, liked: true }),
			home({ id: "d" }),
		];
		const out = searchHomes(
			homes,
			f({ budget: { min: null, max: 1_000_000 } }),
			"",
			now,
		);
		expect(out.liked.map((h) => h.id)).toEqual(["b"]);
		expect(out.more.map((h) => h.id)).toEqual(["a", "d"]);
	});
});

describe("the sheet's places and the chips", () => {
	it("offers the hearted communities, then the cities of the lists by homes", () => {
		const homes = [
			home({ picked: true, city: "Suwanee" }),
			home({ picked: true, city: "Johns Creek" }),
			home({ picked: true, city: "Johns Creek", liked: true }),
			home({ city: "Decatur" }),
		];
		expect(whereOptions(homes)).toEqual([LIKED, "Johns Creek", "Suwanee"]);
		expect(whereOptions([home({ city: "Decatur" })])).toEqual([]);
	});

	it("says each condition as a chip, and takes one off by it", () => {
		const set = f({
			where: [LIKED, "Suwanee"],
			budget: { min: null, max: 900_000 },
			bedsMin: 4,
			sqftMin: 2000,
			listedDays: 7,
		});
		expect(filterChips(set).map((c) => c.label)).toEqual([
			"Where they liked",
			"Suwanee",
			"Up to $900K",
			"4+ beds",
			"2,000+ sqft",
			"Last 7 days",
		]);
		expect(withoutChip(set, "where:Suwanee").where).toEqual([LIKED]);
		expect(withoutChip(set, "bedsMin").bedsMin).toBeNull();
		expect(filterChips(withoutChip(set, "budget")).length).toBe(5);
		expect(filterChips(NO_HOME_FILTERS)).toEqual([]);
	});
});
