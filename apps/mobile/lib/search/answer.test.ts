import { describe, expect, it, vi } from "vitest";

vi.mock("../install-id", () => ({ installId: async () => "x" }));
vi.mock("../supabase", () => ({ supabase: () => ({}) }));
vi.mock("../api/base", () => ({ communityRequestUrl: () => "" }));

import {
	awayWords,
	closestFirst,
	heldTogether,
	milesBetween,
	nearbyByMile,
	nearestByMiles,
	pileTitle,
	unmetOf,
} from "./answer";
import type { SearchResult } from "./search-dto";

const result = (over: Partial<SearchResult> = {}): SearchResult => ({
	cities: [],
	areas: [],
	schools: [],
	listings: [],
	communities: [],
	candidates: [],
	...over,
});
const downs = {
	name: "Windsor Downs",
	communityId: "w",
	city: "Cumming",
	state: "GA",
	lat: 34.2,
	lng: -84.1,
};
const windward = {
	id: "a",
	slug: "windward",
	name: "Windward",
	city: "Alpharetta",
	state: "GA",
};

describe("unmetOf", () => {
	it("is met by what the phone or the server found", () => {
		expect(unmetOf("w", result(), 1)).toBeNull();
		expect(unmetOf("w", result({ communities: [windward] }), 0)).toBeNull();
	});
	it("knows a community we have with no film, before the names like it", () => {
		expect(
			unmetOf(
				"w",
				result({
					placeKind: "community",
					place: downs,
					candidates: [{ id: "x", name: "Windsor Down" }],
				}),
				0,
			),
		).toEqual({ kind: "known", place: downs });
	});
	it("asks which when several may be meant", () => {
		const candidates = [
			{ id: "x", name: "Oak Crossing" },
			{ id: "y", name: "Post Oak" },
		];
		expect(
			unmetOf("oak", result({ placeKind: "community", candidates }), 0),
		).toEqual({
			kind: "several",
			candidates,
		});
	});
	it("tells the closest names from the names asked for", () => {
		expect(
			unmetOf("w", result({ communities: [windward], close: true }), 0),
		).toEqual({ kind: "close" });
	});
	it("takes a name that is only like it when it may be a slip of the hand", () => {
		const walk = { id: "r", name: "River Walk" };
		const candidates = [walk, { id: "c", name: "Cash Farms" }];
		expect(unmetOf("rivewalk", result({ candidates }), 0)).toEqual({
			kind: "several",
			candidates: [walk],
		});
		expect(unmetOf("Zzyx Farms", result({ candidates }), 0)).toEqual({
			kind: "unknown",
		});
	});
	it("puts the closest name first, a city or a community", () => {
		expect(
			closestFirst("windwrd", ["Winder", "Windcroft", "Windward"], (n) => n)[0],
		).toBe("Windward");
	});
	it("does not know a name nothing is like", () => {
		expect(unmetOf("w", result(), 0)).toEqual({ kind: "unknown" });
	});
	it("leaves a school's name to the school it found", () => {
		const school = { id: "s", name: "Lambert High School", lat: 34, lng: -84 };
		expect(unmetOf("w", result({ schools: [school] }), 0)).toBeNull();
	});
});

describe("pileTitle", () => {
	it("says which of the five it is", () => {
		expect(pileTitle(null, "Milton", 11)).toBe("11 for “Milton”");
		expect(pileTitle({ kind: "known", place: downs }, "windsor downs", 0)).toBe(
			"No video tour of Windsor Downs yet",
		);
		expect(pileTitle({ kind: "several", candidates: [] }, "oak", 0)).toBe(
			"Which one do you mean?",
		);
		expect(pileTitle({ kind: "close" }, "windwrd", 1)).toBe(
			"Closest names to “windwrd”",
		);
		expect(pileTitle({ kind: "unknown" }, "Zzyx Farms", 0)).toBe(
			"We don’t know “Zzyx Farms” yet",
		);
	});
});

describe("distances", () => {
	const alpharetta = { lat: 34.0754, lng: -84.2941 };
	const atlanta = { lat: 33.749, lng: -84.388 };
	it("is right to within a mile across the metro area", () => {
		expect(milesBetween(atlanta, alpharetta)).toBeCloseTo(23.2, 0);
	});
	it("is written to a tenth when it is close, and never as nothing", () => {
		expect(awayWords(1.62)).toBe("1.6 mi away");
		expect(awayWords(9.97)).toBe("10 mi away");
		expect(awayWords(14.4)).toBe("14 mi away");
		expect(awayWords(0.01)).toBe("0.1 mi away");
	});
	it("lists the nearest first and leaves out a place with no point", () => {
		const places: { id: string; lat?: number; lng?: number }[] = [
			{ id: "far", ...atlanta },
			{ id: "none" },
			{ id: "near", lat: 34.08, lng: -84.29 },
		];
		expect(
			nearestByMiles(places, alpharetta, 5).map((n) => n.place.id),
		).toEqual(["near", "far"]);
		expect(nearestByMiles(places, alpharetta, 1)).toHaveLength(1);
	});
	it("puts what is nearby under the mile it is within", () => {
		// 0.0145° of latitude is a mile.
		const up = (id: string, miles: number) => ({
			id,
			lat: alpharetta.lat + miles * 0.01447,
			lng: alpharetta.lng,
		});
		const said = (places: ReturnType<typeof up>[]) =>
			nearbyByMile(places, alpharetta).map((n) => [n.place.id, n.under]);
		expect(
			said([up("d", 4), up("c", 2.5), up("a", 0.5), up("b", 1.5)]),
		).toEqual([
			["a", "Within 1 mile"],
			["b", "Within 2 miles"],
			["c", "Within 3 miles"],
		]);
		// None that near: the few nearest, and it says so.
		expect(said([6, 5, 4, 7].map((m) => up(`${m}`, m)))).toEqual(
			["4", "5", "6"].map((id) => [id, "None within 3 miles. The nearest:"]),
		);
		expect(said([])).toEqual([]);
	});
	it("does not hold the coast and the metro area in one map", () => {
		const coast = { lat: 32.32, lng: -80.47 };
		expect(heldTogether([alpharetta, coast, atlanta])).toEqual([
			alpharetta,
			atlanta,
		]);
		expect(heldTogether([])).toEqual([]);
	});
});
