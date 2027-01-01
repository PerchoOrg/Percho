import { describe, expect, it } from "vitest";
import { isNorthern, northFirst, startsNorth } from "./north";
import { EMPTY_SIGNALS } from "./signals";

const north = (x: string) => x.startsWith("n");

describe("northFirst", () => {
	it("is the northern ones, then one of the rest and one northern in turn", () => {
		expect(
			northFirst(["a", "b", "n1", "c", "n2", "n3", "n4"], { north, start: 2 }),
		).toEqual(["n1", "n2", "a", "n3", "b", "n4", "c"]);
	});

	it("goes on where the buyer is", () => {
		expect(
			northFirst(["a", "b", "n1", "n2"], { north, start: 2, before: 2 }),
		).toEqual(["a", "n1", "b", "n2"]);
	});

	it("never puts one group before another, and leaves none out", () => {
		const group = (x: string) => (x.endsWith("!") ? "none for sale" : "sale");
		expect(
			northFirst(["a", "b", "n1", "n2!", "c!"], { north, start: 3, group }),
		).toEqual(["n1", "a", "b", "c!", "n2!"]);
	});
});

describe("isNorthern", () => {
	it("goes by the city's unit id", () => {
		expect(isNorthern("city:alpharetta-ga")).toBe(true);
		expect(isNorthern("city:atlanta-ga")).toBe(false);
		expect(isNorthern("city:alpharetta-tx")).toBe(false);
		expect(isNorthern(undefined)).toBe(false);
	});
});

describe("startsNorth", () => {
	it("until the first heart", () => {
		expect(startsNorth(EMPTY_SIGNALS, undefined)).toBe(true);
		expect(
			startsNorth({ ...EMPTY_SIGNALS, likedCommunityIds: ["x"] }, undefined),
		).toBe(false);
	});
});
