import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { communityFeatures } from "../feed/place-score";
import { parsePoolResponse } from "../feed/pool-dto";
import {
	type FinderPlace,
	NO_FILTERS,
	countOfKind,
	countWith,
	findPlaces,
	groupsOn,
	kindsWords,
	moreCount,
	nearPlaces,
	priceBars,
	priceOfStops,
	priceStops,
	priceWords,
	toggled,
	whereWords,
} from "./finder";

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
			price: [1_000_000, null],
		});
		expect(dear.length).toBeGreaterThan(0);
		expect(dear.length).toBeLessThan(19);
		for (const p of dear) {
			expect(p.features.price).toBeGreaterThanOrEqual(1_000_000);
		}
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
		expect(countOfKind(PLACES, NO_FILTERS, "all")).toBe(59);
		const lake = findPlaces(PLACES, NO_FILTERS, "lake");
		expect(lake.length).toBeGreaterThan(2);
		expect(names(lake)).toContain("Windward");
		expect(
			findPlaces(PLACES, { ...NO_FILTERS, where: ["Alpharetta"] }, "lake")
				.length,
		).toBeLessThan(lake.length);
	});
});

describe("counts beside the options", () => {
	it("says how many are left if an option is chosen, the rest as they stand", () => {
		const f = { ...NO_FILTERS, where: ["Cumming"] };
		// In a group that takes several, the count is for that one alone.
		expect(countWith(PLACES, f, "all", "where", "Suwanee")).toBe(9);
		expect(countWith(PLACES, NO_FILTERS, "all", "kinds", "condo")).toBe(
			findPlaces(PLACES, { ...NO_FILTERS, kinds: ["condo"] }).length,
		);
		// Amenities narrow as they add up.
		const gated = { ...NO_FILTERS, amenities: ["gated" as const] };
		expect(countWith(PLACES, gated, "all", "amenities", "golf")).toBe(
			findPlaces(PLACES, { ...NO_FILTERS, amenities: ["gated", "golf"] })
				.length,
		);
		expect(countWith(PLACES, f, "all", "minutes", 10)).toBe(
			findPlaces(PLACES, { ...f, minutes: 10 }).length,
		);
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

describe("the price picker", () => {
	it("counts the places between each pair of stops, and all of them", () => {
		const bars = priceBars(PLACES, NO_FILTERS, "all");
		expect(bars).toHaveLength(10);
		expect(bars.reduce((a, b) => a + b, 0)).toBe(59);
		// A price already chosen does not empty its own picture.
		expect(
			priceBars(PLACES, { ...NO_FILTERS, price: [null, 500_000] }, "all"),
		).toEqual(bars);
	});

	it("goes from stops to a range and back", () => {
		expect(priceOfStops(0, 10)).toBeNull();
		expect(priceOfStops(2, 5)).toEqual([500_000, 800_000]);
		expect(priceOfStops(0, 4)).toEqual([null, 700_000]);
		expect(priceStops([500_000, 800_000])).toEqual([2, 5]);
		expect(priceStops([null, 700_000])).toEqual([0, 4]);
		expect(priceStops(null)).toEqual([0, 10]);
	});
});

describe("words", () => {
	it("says the conditions as the slots print them", () => {
		expect(priceWords(null)).toBe("Any price");
		expect(priceWords([null, 700_000])).toBe("$700K or less");
		expect(priceWords([1_250_000, null])).toBe("$1.25M or more");
		expect(priceWords([500_000, 800_000])).toBe("$500K – $800K");
		expect(whereWords([])).toBe("Anywhere");
		expect(whereWords(["Cumming", "Suwanee", "Duluth"])).toBe("Cumming +2");
		expect(kindsWords([])).toBe("Any home");
		expect(kindsWords(["townhome"])).toBe("Townhomes");
		expect(moreCount({ ...NO_FILTERS, grade: 2, dues: ["low"] })).toBe(2);
		expect(toggled(["a", "b"], "a")).toEqual(["b"]);
		expect(toggled(["a"], "b")).toEqual(["a", "b"]);
	});
});
