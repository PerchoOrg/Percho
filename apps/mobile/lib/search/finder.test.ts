import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
	type FinderFilters,
	type FinderPlace,
	NO_FILTERS,
	districtsWords,
	driveHolds,
	filtersCount,
	filtersLine,
	findPlaces,
	groupsOn,
	kindsWords,
	nearPlaces,
	rangeWords,
	toggled,
	whereWords,
} from "@percho/shared/finder";
import { describe, expect, it } from "vitest";
import { communityFeatures } from "../feed/place-score";
import { parsePoolResponse } from "../feed/pool-dto";

/** The live pool of 2026-12-07: 59 filmed communities, 55 with home facts. */
const pool = parsePoolResponse(
	JSON.parse(
		readFileSync(
			join(__dirname, "../feed/fixtures/live-pool-2026-12-07.json"),
			"utf8",
		),
	),
).pool;
const PLACES: FinderPlace[] = pool.communities.map((c) => ({
	id: c.id,
	city: c.city,
	features: communityFeatures(c),
}));
const names = (list: readonly FinderPlace[]) =>
	list.map((p) => pool.communities.find((c) => c.id === p.id)?.name);

describe("findPlaces", () => {
	it("finds everything when nothing is asked", () => {
		expect(findPlaces(PLACES, NO_FILTERS)).toHaveLength(59);
		expect(groupsOn(NO_FILTERS)).toEqual([]);
	});

	it("takes any of the cities, and all of the conditions", () => {
		const cumming = findPlaces(PLACES, { ...NO_FILTERS, where: ["Cumming"] });
		expect(cumming).toHaveLength(10);
		const two = findPlaces(PLACES, {
			...NO_FILTERS,
			where: ["Cumming", "Suwanee"],
		});
		expect(two).toHaveLength(19);
		const dear = findPlaces(PLACES, {
			...NO_FILTERS,
			where: ["Cumming", "Suwanee"],
			price: ["to1500", "over1500"],
		});
		expect(dear.length).toBeGreaterThan(0);
		expect(dear.length).toBeLessThan(19);
		for (const p of dear) {
			expect(p.features.price).toBeGreaterThanOrEqual(1_000_000);
		}
		// A band holds its lower edge and not its upper.
		const mid = findPlaces(PLACES, { ...NO_FILTERS, price: ["to750"] });
		for (const p of mid) {
			expect(p.features.price).toBeGreaterThanOrEqual(500_000);
			expect(p.features.price).toBeLessThan(750_000);
		}
		// The five bands hold every place between them.
		expect(
			findPlaces(PLACES, {
				...NO_FILTERS,
				price: ["under500", "to750", "to1m", "to1500", "over1500"],
			}),
		).toHaveLength(59);
	});

	it("reads the homes sold there: kinds, age, size, dues, what is shared", () => {
		const gated = findPlaces(PLACES, { ...NO_FILTERS, amenities: ["gated"] });
		expect(gated.length).toBeGreaterThan(5);
		for (const p of gated) expect(p.features.amenities).toContain("gated");
		// Amenities add up: a gate AND a golf course.
		const both = findPlaces(PLACES, {
			...NO_FILTERS,
			amenities: ["gated", "golf"],
		});
		expect(both.length).toBeLessThan(gated.length);
		// Kinds are any-of: a community that sells both counts for either.
		const townhomes = findPlaces(PLACES, {
			...NO_FILTERS,
			kinds: ["townhome"],
		});
		const houses = findPlaces(PLACES, { ...NO_FILTERS, kinds: ["house"] });
		expect(townhomes.length + houses.length).toBeGreaterThan(55);
		const fresh = findPlaces(PLACES, { ...NO_FILTERS, built: ["new"] });
		for (const p of fresh)
			expect(p.features.built).toBeGreaterThanOrEqual(2020);
	});

	it("leaves a place whose sales were not counted out of what asks for them", () => {
		const bare = PLACES.filter((p) => p.features.homeKinds === undefined);
		expect(bare).toHaveLength(4);
		const anyKind = findPlaces(PLACES, {
			...NO_FILTERS,
			kinds: ["house", "townhome", "condo"],
		});
		expect(anyKind).toHaveLength(55);
		// Where and price still find them.
		expect(
			findPlaces(PLACES, { ...NO_FILTERS, where: ["Fripp Island"] }),
		).toHaveLength(1);
	});

	it("lays a kind over the conditions", () => {
		expect(findPlaces(PLACES, NO_FILTERS, "all")).toHaveLength(59);
		const lake = findPlaces(PLACES, NO_FILTERS, "lake");
		expect(lake.length).toBeGreaterThan(2);
		expect(names(lake)).toContain("Windward");
		expect(
			findPlaces(PLACES, { ...NO_FILTERS, where: ["Alpharetta"] }, "lake")
				.length,
		).toBeLessThan(lake.length);
	});

	// The one kind the phone still sets (phase1083): More's "Lot size" option
	// reads "1/3 acre or more", and this is what holds it to that.
	it("finds by big lots the places whose middle lot is a third of an acre or more", () => {
		const big = findPlaces(PLACES, NO_FILTERS, "lots");
		expect(big.length).toBeGreaterThan(0);
		expect(big.length).toBeLessThan(PLACES.length);
		const found = new Set(big.map((p) => p.id));
		for (const p of PLACES) {
			const acres = p.features.lotAcres;
			expect(found.has(p.id)).toBe(acres !== undefined && acres >= 0.33);
		}
	});
});

describe("nearPlaces", () => {
	it("offers what misses one thing when nothing passes, the asked city first", () => {
		const f = {
			...NO_FILTERS,
			where: ["Cumming"],
			kinds: ["condo" as const],
		};
		expect(findPlaces(PLACES, f)).toEqual([]);
		const near = nearPlaces(PLACES, f);
		expect(near.length).toBeGreaterThan(0);
		expect(near.length).toBeLessThanOrEqual(6);
		expect(near[0]?.city).toBe("Cumming");
	});

	it("offers nothing when nothing was asked", () => {
		expect(nearPlaces(PLACES, NO_FILTERS)).toEqual([]);
	});
});

describe("driveHolds", () => {
	const suwanee: FinderPlace = {
		id: "suwanee",
		city: "Suwanee",
		state: "GA",
		features: {
			id: "suwanee",
			kind: "community",
			tags: [],
			rush: { buckhead: 45 },
		},
	};
	const dallas: FinderPlace = {
		id: "dallas",
		city: "Dallas",
		state: "TX",
		features: { id: "dallas", kind: "community", tags: [] },
	};
	const all = [suwanee, dallas];

	it("asks the drive of places that have one, and of no others", () => {
		expect(driveHolds(all, [])).toBe(true);
		expect(driveHolds(all, ["Suwanee|GA"])).toBe(true);
		expect(driveHolds(all, ["Dallas|TX"])).toBe(false);
		expect(driveHolds(all, ["Dallas|TX", "Suwanee|GA"])).toBe(true);
	});
});

describe("words", () => {
	it("says the conditions as the slots print them", () => {
		// Unset, a slot names itself.
		expect(whereWords([])).toBe("Where");
		expect(whereWords(["Cumming", "Suwanee", "Duluth"])).toBe("Cumming +2");
		expect(kindsWords([])).toBe("Home");
		expect(kindsWords(["townhome"])).toBe("Townhomes");
		expect(toggled(["a", "b"], "a")).toEqual(["b"]);
		expect(toggled(["a"], "b")).toEqual(["a", "b"]);
	});
	it("says the school districts on the row that opens them (phase1600)", () => {
		expect(districtsWords([])).toBe("Any");
		expect(districtsWords(["Forsyth County"])).toBe("Forsyth County Schools");
		expect(districtsWords(["City Schools of Decatur", "Cobb County"])).toBe(
			"City Schools of Decatur +1",
		);
	});

	it("counts and says what one Filters button holds (phase1127)", () => {
		expect(filtersCount(NO_FILTERS)).toBe(0);
		expect(filtersLine(NO_FILTERS)).toBe("");
		const f: FinderFilters = {
			...NO_FILTERS,
			where: ["|north"],
			commute: { to: "perimeter", max: 45 },
			budget: { min: 500_000, max: 900_000 },
			kinds: ["townhome"],
			bedsMin: 4,
			amenities: ["pool", "gated"],
		};
		// Where is one thing, places and drive together; so is each of More's groups.
		expect(filtersCount(f)).toBe(5);
		expect(filtersLine(f)).toBe(
			"North Atlanta · 45 min to Perimeter · $500K–$900K · Townhomes · 2 more",
		);
		// A place of work with no most narrows nothing, but there is something to clear.
		expect(
			filtersCount({ ...NO_FILTERS, commute: { to: "airport", max: null } }),
		).toBe(1);
	});
});

describe("price ranges (phase776)", () => {
	const place = (
		lo: number,
		hi: number,
		price = (lo + hi) / 2,
	): FinderPlace => ({
		id: `p${lo}`,
		city: "Suwanee",
		features: { id: `p${lo}`, kind: "community", price, tags: [] },
		priceRange: { lo, hi },
	});

	it("finds a place under a band when any of its range is in it", () => {
		const wide = place(450_000, 900_000, 620_000);
		const under = { ...NO_FILTERS, price: ["under500" as const] };
		expect(findPlaces([wide], under)).toHaveLength(1);
		expect(findPlaces([wide], { ...NO_FILTERS, price: ["to1m"] })).toHaveLength(
			1,
		);
		expect(
			findPlaces([wide], { ...NO_FILTERS, price: ["over1500"] }),
		).toHaveLength(0);
		// A range ending where a band starts is not in it; one starting there is.
		expect(
			findPlaces([place(300_000, 500_000)], {
				...NO_FILTERS,
				price: ["to750"],
			}),
		).toHaveLength(1);
		expect(findPlaces([place(500_000, 600_000)], under)).toHaveLength(0);
	});

	it("says a range in the cards' figures", () => {
		expect(rangeWords({ lo: 452_000, hi: 898_000 })).toBe("$452K – $898K");
		expect(rangeWords({ lo: 950_000, hi: 1_240_000 })).toBe("$950K – $1.24M");
		expect(rangeWords({ lo: 600_000, hi: 600_400 })).toBe("$600K");
	});
});

describe("conditions kept by an older build (phase1095)", () => {
	it("are read without the groups added since, as none", () => {
		// The agent's Picks draft, kept on the phone before phase1095.
		const old = {
			where: ["Cumming"],
			price: [],
			kinds: [],
			grade: null,
			minutes: null,
			amenities: [],
			built: [],
			size: [],
			dues: [],
		} as unknown as FinderFilters;
		expect(() => findPlaces(PLACES, old)).not.toThrow();
		expect(findPlaces(PLACES, old)).toHaveLength(10);
		expect(groupsOn(old)).toEqual(["where"]);
	});

	it("count a place of work with no most as nothing chosen", () => {
		expect(
			groupsOn({ ...NO_FILTERS, commute: { to: "perimeter", max: null } }),
		).toEqual([]);
		expect(
			groupsOn({ ...NO_FILTERS, commute: { to: "perimeter", max: 45 } }),
		).toEqual(["commute"]);
	});
});
