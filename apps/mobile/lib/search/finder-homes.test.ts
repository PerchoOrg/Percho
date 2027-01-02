/** The one rule Search, the agent's Picks and the server find by (phase1653). */
import {
	type FinderFilters,
	type FinderPlace,
	NO_FILTERS,
	communityKey,
	highKey,
	whereLabel,
} from "@percho/shared/finder";
import {
	type LiveHome,
	type LiveHomes,
	askingRange,
	findByHomes,
	homesWords,
	homesWordsOf,
	leavesAny,
	parseLiveHomes,
	schoolsOf,
	toRow,
	traitBits,
	whereToggled,
	withParts,
} from "@percho/shared/finder-homes";
import { describe, expect, it } from "vitest";
import { type Among, leavesNone, showWords } from "./among";

const LAMBERT = highKey("Lambert High School", "Forsyth");
const home = (h: Partial<LiveHome> = {}): LiveHome => ({
	price: 600_000,
	beds: 4,
	baths: 3,
	sqft: 3000,
	acres: 0.3,
	built: 2005,
	kind: "house",
	hoa: null,
	traits: 0,
	pending: false,
	high: null,
	...h,
});
/** `at` north of downtown by default. */
const place = (
	id: string,
	city: string,
	features: Partial<FinderPlace["features"]> = {},
	lat = 34.07,
	lng = -84.3,
): FinderPlace & { name: string } => ({
	id,
	name: id,
	city,
	state: "GA",
	features: {
		id,
		kind: "community",
		tags: [],
		point: { lat, lng },
		...features,
	},
});
const PLACES = [
	place("sold-out", "Milton"),
	place("two-halves", "Milton", { dues: 90, grade: 1, rush: { buckhead: 50 } }),
	place("whole", "Alpharetta", { dues: 250, grade: 0 }),
];
const LIVE: LiveHomes = new Map([
	["sold-out", { has: ["pool" as const], homes: [] }],
	[
		"two-halves",
		{
			has: ["pool" as const],
			homes: [
				home({ price: 450_000, beds: 3, high: LAMBERT }),
				home({ price: 900_000, beds: 5, traits: traitBits(["gated"]) }),
			],
		},
	],
	[
		"whole",
		{
			has: [],
			homes: [home({ price: 500_000, beds: 5, hoa: 80, pending: true })],
		},
	],
]);
const ask = (f: Partial<FinderFilters>): FinderFilters => ({
	...NO_FILTERS,
	...f,
});
const found = (f: Partial<FinderFilters>) =>
	findByHomes(PLACES, LIVE, ask(f)).map((x) => x.place.id);

describe("findByHomes", () => {
	it("with nothing asked holds every community, those with homes first", () => {
		expect(found({})).toEqual(["two-halves", "whole", "sold-out"]);
	});
	it("wants one home that meets every number, not two that share them", () => {
		expect(found({ budget: { min: null, max: 500_000 }, bedsMin: 5 })).toEqual([
			"whole",
		]);
	});
	it("holds a price to the dollar, both ends in", () => {
		const exact = (min: number, max: number) => found({ budget: { min, max } });
		expect(exact(500_000, 500_000)).toEqual(["whole"]);
		expect(exact(500_001, 899_999)).toEqual([]);
		expect(exact(450_000, 450_000)).toEqual(["two-halves"]);
	});
	it("takes a home's own HOA fee, else what is usual there", () => {
		expect(found({ duesMax: 100 })).toEqual(["two-halves", "whole"]);
	});
	it("asks the community what it shares, and a gate of either", () => {
		expect(found({ amenities: ["pool"] })).toEqual(["two-halves", "sold-out"]);
		const gated = findByHomes(PLACES, LIVE, ask({ amenities: ["gated"] }));
		expect(gated.map((x) => x.place.id)).toEqual(["two-halves"]);
		expect(gated[0]?.fit).toHaveLength(1);
	});
	it("asks the school rating and the drive of the community", () => {
		expect(found({ grade: 0 })).toEqual(["whole"]);
		expect(found({ commute: { to: "buckhead", max: 60 } })).toEqual([
			"two-halves",
		]);
		expect(found({ commute: { to: "buckhead", max: 45 } })).toEqual([]);
	});
	it("shows of a high school its own homes", () => {
		const [only, ...rest] = findByHomes(
			PLACES,
			LIVE,
			ask({ where: [LAMBERT] }),
		);
		expect(rest).toEqual([]);
		expect(only?.place.id).toBe("two-halves");
		expect(only && homesWords(only, ask({ where: [LAMBERT] }))).toBe(
			"1 of 2 homes fit",
		);
	});
});

describe("withParts", () => {
	it("puts a city in every part that holds a third of its communities", () => {
		const split = [
			place("a", "Alpharetta", {}, 34.07, -84.3),
			place("b", "Alpharetta", {}, 34.07, -84.1),
		];
		const all = withParts(split);
		const [n, e] = all.map((p) => p.parts);
		expect(n).toEqual(e);
		expect(new Set(n)).toEqual(new Set(["north", "northeast"]));
		const live: LiveHomes = new Map();
		for (const where of ["|north", "|northeast"])
			expect(findByHomes(all, live, ask({ where: [where] }))).toHaveLength(2);
	});
});

describe("whereToggled", () => {
	const all = withParts(PLACES);
	it("keeps a part or its city, whichever was tapped last", () => {
		expect(whereToggled(all, ["|north"], "Milton|GA")).toEqual(["Milton|GA"]);
		expect(whereToggled(all, ["Milton|GA"], "|north")).toEqual(["|north"]);
		expect(whereToggled(all, ["Milton|GA"], "Alpharetta|GA")).toEqual([
			"Milton|GA",
			"Alpharetta|GA",
		]);
		expect(whereToggled(all, ["Milton|GA"], "Milton|GA")).toEqual([]);
	});
	it("keeps a community or the city or the part it is in, whichever was tapped last", () => {
		const one = communityKey("Two Halves", "two-halves");
		expect(whereLabel(one)).toBe("Two Halves");
		expect(found({ where: [one] })).toEqual(["two-halves"]);
		expect(whereToggled(all, ["Milton|GA"], one)).toEqual([one]);
		expect(whereToggled(all, [one], "|north")).toEqual(["|north"]);
		expect(whereToggled(all, [one], "Alpharetta|GA")).toEqual([
			one,
			"Alpharetta|GA",
		]);
		expect(whereToggled(all, [one, LAMBERT], one)).toEqual([LAMBERT]);
	});
});

describe("what a place says of its homes", () => {
	it("says how many fit once a home is asked for something", () => {
		const homes = [home(), home({ pending: true }), home()];
		expect(homesWords({ homes, fit: homes }, NO_FILTERS)).toBe(
			"2 for sale · 1 pending",
		);
		expect(homesWords({ homes, fit: [home()] }, ask({ bedsMin: 4 }))).toBe(
			"1 of 3 homes fit",
		);
		expect(homesWords({ homes: [], fit: [] }, NO_FILTERS)).toBe(
			"None for sale now",
		);
		// Looked up by name, and not in the part asked for: what it has.
		const at = place("a", "Milton", {}, 34.1, -84.3);
		const here = { has: [], homes };
		expect(homesWordsOf(at, here, ask({ bedsMin: 4 }))).toBe(
			"3 of 3 homes fit",
		);
		expect(
			homesWordsOf(at, here, ask({ bedsMin: 4, where: ["Suwanee|GA"] })),
		).toBe("2 for sale · 1 pending");
		expect(askingRange(homes)).toEqual({ lo: 600_000, hi: 600_000 });
		expect(askingRange([])).toBeNull();
	});
	it("names the high schools its homes are in", () => {
		expect(schoolsOf(PLACES, LIVE).high).toEqual([
			{ key: LAMBERT, name: "Lambert High School", county: "Forsyth" },
		]);
	});
});

describe("an option", () => {
	const among: Among = { places: PLACES, homes: LIVE };
	it("is greyed when it would leave nothing, and not before the homes are in", () => {
		const budget = { budget: { min: null, max: 480_000 } };
		expect(leavesNone(among, ask(budget), { bedsMin: 4 })).toBe(true);
		expect(leavesNone(among, ask(budget), { bedsMin: 3 })).toBe(false);
		expect(leavesAny(PLACES, LIVE, NO_FILTERS, { amenities: ["adult"] })).toBe(
			false,
		);
		expect(
			leavesNone({ ...among, homes: null }, ask(budget), { bedsMin: 4 }),
		).toBe(false);
	});
	it("and the button at the foot says how many are left", () => {
		expect(showWords(among, NO_FILTERS)).toBe("Show 3 communities");
		expect(showWords(among, ask({ grade: 0 }))).toBe("Show 1 community");
		expect(showWords(among, ask({ bedsMin: 6 }))).toBe(
			"No home fits all of it",
		);
		expect(showWords({ ...among, homes: null }, NO_FILTERS)).toBe("Done");
	});
	it("is asked of the homes where homes are chosen", () => {
		const recent: LiveHomes = new Map([
			["whole", { has: [], homes: [home({ beds: 5 })] }],
		]);
		const homes: Among = {
			...among,
			listedWithin: (days) => (days === null ? LIVE : recent),
		};
		// Milton's sold-out community shares a pool, and has no home to send.
		const pool = ask({ amenities: ["pool"], where: ["Milton|GA"] });
		expect(leavesNone(homes, pool, { bedsMin: 5 })).toBe(false);
		expect(leavesNone(homes, pool, { listedDays: 7 })).toBe(true);
		expect(leavesNone(homes, NO_FILTERS, { listedDays: 7 })).toBe(false);
		expect(showWords(homes, NO_FILTERS)).toBe("Show 3 homes");
		expect(showWords(homes, { ...NO_FILTERS, listedDays: 7 })).toBe(
			"Show 1 home",
		);
		expect(showWords(homes, ask({ bedsMin: 6 }))).toBe(
			"No home fits all of it",
		);
		expect(showWords({ ...homes, homes: null }, NO_FILTERS)).toBe("Done");
	});
});

describe("the homes as they are sent", () => {
	it("come back as they were, and a body that is not them is not read", () => {
		const one = home({
			hoa: 0,
			traits: traitBits(["ownPool", "new"]),
			pending: true,
			high: LAMBERT,
		});
		const at = "2027-01-01T20:00:00.000Z";
		const read = parseLiveHomes({
			at,
			schools: [LAMBERT],
			places: {
				a: {
					has: ["pool", "moat"],
					homes: [toRow(one, new Map([[LAMBERT, 0]]))],
				},
			},
		});
		expect(read?.at).toBe(Date.parse(at));
		expect(read?.places.get("a")).toEqual({ has: ["pool"], homes: [one] });
		const named = parseLiveHomes({
			at,
			schools: [LAMBERT],
			places: {
				a: {
					has: [],
					homes: [[...toRow(one, new Map([[LAMBERT, 0]])), "the-id"]],
				},
			},
		});
		expect(named?.places.get("a")?.homes).toEqual([{ ...one, id: "the-id" }]);
		expect(parseLiveHomes({ error: "no" })).toBeNull();
		expect(parseLiveHomes(null)).toBeNull();
	});
});
