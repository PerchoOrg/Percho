import { describe, expect, it } from "vitest";
import type { ShelfEntry } from "./shelves";
import { SORTS, dollarsIn, sortSaves } from "./sort";

const save = (id: string, place?: string, price?: string): ShelfEntry => ({
	id,
	kind: "community",
	title: id,
	href: `/community/${id}`,
	...(place ? { place } : {}),
	lines: {
		name: id,
		where: place ?? "",
		...(price ? { price } : {}),
		figures: [],
	},
});
const ids = (list: readonly ShelfEntry[]) => list.map((e) => e.id);

/** Newest first, as the store keeps them. */
const SAVES = [
	save("range", "Suwanee", "$535K–$1.2M"),
	save("none", "Alpharetta"),
	save("home", "Milton", "$685,000"),
	save("loading"),
	save("city", "Suwanee", "$534K"),
	save("dear", "Alpharetta", "$2.1M"),
];

describe("sortSaves", () => {
	it("leaves the saves as they were saved until asked", () => {
		expect(sortSaves(SAVES, "saved")).toBe(SAVES);
	});

	it("goes up by the low end of what the tile prints, down by the high end", () => {
		expect(ids(sortSaves(SAVES, "priceUp"))).toEqual([
			"city",
			"range",
			"home",
			"dear",
			"none",
			"loading",
		]);
		expect(ids(sortSaves(SAVES, "priceDown"))).toEqual([
			"dear",
			"range",
			"home",
			"city",
			"none",
			"loading",
		]);
	});

	it("puts a city's saves together, in the order they were saved", () => {
		expect(ids(sortSaves(SAVES, "city"))).toEqual([
			"none",
			"dear",
			"home",
			"range",
			"city",
			"loading",
		]);
	});

	it("does not touch the list it was given", () => {
		const before = ids(SAVES);
		sortSaves(SAVES, "priceUp");
		expect(ids(SAVES)).toEqual(before);
	});
});

describe("dollarsIn", () => {
	it("reads every price the app prints", () => {
		expect(dollarsIn("$685,000")).toEqual([685_000]);
		expect(dollarsIn("$535K–$746K")).toEqual([535_000, 746_000]);
		expect(dollarsIn("$2.1M")).toEqual([2_100_000]);
		expect(dollarsIn(undefined)).toEqual([]);
	});
});

it("offers each order once", () => {
	expect(new Set(SORTS.map((s) => s.value)).size).toBe(SORTS.length);
});
