import { describe, expect, it } from "vitest";
import { parseSearchResult } from "./search-dto";

describe("parseSearchResult", () => {
	it("keeps well-formed rows and drops the rest", () => {
		const r = parseSearchResult({
			listings: [
				{
					id: "a",
					slug: "a",
					address: "1 St",
					city: "Duluth",
					price: 1,
					lat: 1,
					lng: 2,
				},
				{ id: "b" },
				null,
			],
			communities: [
				{ id: "c", slug: "c", name: "Windward", city: "Alpharetta" },
				"junk",
			],
		});
		expect(r.listings.map((l) => l.id)).toEqual(["a"]);
		expect(r.listings[0]?.state).toBe("GA");
		expect(r.listings[0]?.lng).toBe(2);
		expect(r.communities.map((c) => c.slug)).toEqual(["c"]);
	});

	it("tolerates a bare or empty body", () => {
		expect(parseSearchResult(undefined)).toEqual({
			cities: [],
			areas: [],
			schools: [],
			listings: [],
			communities: [],
			candidates: [],
		});
		expect(parseSearchResult({ listings: "x" }).listings).toEqual([]);
	});

	it("reads cities (phase409) and drops a city without a slug", () => {
		const r = parseSearchResult({
			cities: [
				{
					slug: "peachtree-corners-ga",
					name: "Peachtree Corners",
					county: "Gwinnett",
				},
				{ name: "No slug" },
			],
		});
		expect(r.cities.map((c) => c.slug)).toEqual(["peachtree-corners-ga"]);
		expect(r.cities[0]?.state).toBe("GA");
	});

	it("reads metro areas (phase1554)", () => {
		const r = parseSearchResult({
			areas: [
				{ slug: "south-florida-fl", name: "South Florida", state: "FL" },
				{ name: "No slug" },
			],
		});
		expect(r.areas.map((a) => a.slug)).toEqual(["south-florida-fl"]);
	});

	it("reads schools (phase410) and drops one without a point", () => {
		const r = parseSearchResult({
			schools: [
				{
					id: "s1",
					name: "Lambert High School",
					level: "high",
					zip: "30024",
					lat: 34.1,
					lng: -84.1,
				},
				{ id: "s2", name: "No point" },
			],
		});
		expect(r.schools.map((x) => x.id)).toEqual(["s1"]);
		expect(r.schools[0]?.zip).toBe("30024");
	});
	it("reads what an empty search named, and nothing else of `place`", () => {
		expect(
			parseSearchResult({ place: { kind: "city", name: "Roswell" } }).placeKind,
		).toBe("city");
		expect(
			parseSearchResult({ place: { kind: "county" } }).placeKind,
		).toBeUndefined();
		expect("placeKind" in parseSearchResult({})).toBe(false);
	});
	it("names the place only when the server is sure which it is", () => {
		const place = {
			kind: "community",
			name: "Hamilton Commons",
			city: "Cumming",
			state: "GA",
			communityId: "e1",
			lat: 34.2,
			lng: -84.1,
		};
		expect(parseSearchResult({ place }).place).toEqual({
			name: "Hamilton Commons",
			city: "Cumming",
			state: "GA",
			communityId: "e1",
			lat: 34.2,
			lng: -84.1,
		});
		expect(
			parseSearchResult({ place: { kind: "community", name: "Oak" } }).place,
		).toBeUndefined();
		expect(
			parseSearchResult({ place: { kind: "city", name: "Roswell" } }).place
				?.name,
		).toBe("Roswell");
	});

	it("knows the closest names from the names asked for", () => {
		expect(parseSearchResult({ close: true }).close).toBe(true);
		expect("close" in parseSearchResult({})).toBe(false);
	});

	it("reads the communities a request may mean, and which has a film", () => {
		const r = parseSearchResult({
			candidates: [
				{
					id: "a",
					name: "River Walk",
					city: "Peachtree Corners",
					lat: 33.98,
					lng: -84.2,
				},
				{ id: "b", name: "Riverwalk", slug: "riverwalk" },
				{ name: "no id" },
			],
		});
		expect(r.candidates.map((c) => c.id)).toEqual(["a", "b"]);
		expect(r.candidates[0]?.lat).toBe(33.98);
		expect(r.candidates[1]?.slug).toBe("riverwalk");
	});
});
