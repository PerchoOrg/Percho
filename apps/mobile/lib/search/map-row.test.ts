import { describe, expect, it } from "vitest";
import type { CommunityCardV3 } from "../feed/card-types";
import type { GeoUnit } from "../feed/geo-unit";
import { citiesInTurn, nextAfter, withKept } from "./map-row";
import type { SearchCommunity, SearchResult } from "./search-dto";

const unit = (citySlug: string, heat: number) =>
	({ id: `city:${citySlug}`, citySlug, heat }) as GeoUnit;
const sellsIn = (citySlug: string) =>
	({ geoUnitId: `city:${citySlug}`, homesForSale: 2 }) as CommunityCardV3;

describe("citiesInTurn", () => {
	const slugs = [
		"austell-ga",
		"atlanta-ga",
		"cumming-ga",
		"lawrenceville-ga",
		"milton-ga",
		"roswell-ga",
		"suwanee-ga",
	];
	const cities = slugs.map((slug) => ({ slug }));
	const geoUnits = [
		unit("atlanta-ga", 1),
		unit("lawrenceville-ga", 0.9),
		unit("cumming-ga", 0.8),
		unit("roswell-ga", 0.7),
		unit("suwanee-ga", 0.6),
		unit("milton-ga", 0.5),
		unit("austell-ga", 0.4),
	];

	it("begins in the north, the most sold first, then takes turns", () => {
		const communities = slugs.map(sellsIn);
		expect(
			citiesInTurn(cities, { geoUnits, communities }).map((c) => c.slug),
		).toEqual([
			"cumming-ga",
			"roswell-ga",
			"suwanee-ga",
			"atlanta-ga",
			"milton-ga",
			"lawrenceville-ga",
			"austell-ga",
		]);
	});

	it("has those with homes for sale before the rest", () => {
		const communities = [sellsIn("austell-ga")];
		expect(
			citiesInTurn(cities, { geoUnits, communities }).map((c) => c.slug)[0],
		).toBe("austell-ga");
	});
});

describe("nextAfter", () => {
	const region = {
		latitude: 34,
		longitude: -84,
		latitudeDelta: 0.02,
		longitudeDelta: 0.01,
	};
	const at = (path: string, off: number) => ({
		path,
		lat: 34 + off,
		lng: -84,
	});

	it("goes on with the nearest past the edges, without what it has", () => {
		const row = [{ path: "here" }];
		const places = [at("far", 0.05), at("here", 0), at("near", 0.02)];
		expect(nextAfter(row, places, region).map((p) => p.path)).toEqual([
			"near",
			"far",
		]);
	});

	it("stops at eight cards, and at six times what the map shows", () => {
		const places = Array.from({ length: 20 }, (_, i) => at(`${i}`, 0.01));
		const row = [{ path: "a" }, { path: "b" }];
		expect(nextAfter(row, places, region)).toHaveLength(6);
		expect(nextAfter(row, [at("seattle", 13)], region)).toEqual([]);
	});

	it("adds nothing to an empty row, nor to one long enough", () => {
		const places = [at("near", 0.02)];
		expect(nextAfter([], places, region)).toEqual([]);
		const long = Array.from({ length: 8 }, (_, i) => ({ path: `${i}` }));
		expect(nextAfter(long, places, region)).toEqual([]);
	});
});

describe("withKept", () => {
	const community = (slug: string) =>
		({ id: slug, slug, name: slug }) as SearchCommunity;
	const answer = (...slugs: string[]) =>
		({ communities: slugs.map(community) }) as SearchResult;
	const has = (r: SearchResult | null) => r?.communities.map((c) => c.slug);
	const at = ["a", "b", "c"].map(community);

	it("keeps the one whose card is up until the new answer has it", () => {
		expect(has(withKept(answer("a"), at, "/community/c"))).toEqual(["a", "c"]);
		const now = answer("c", "d");
		expect(withKept(now, at, "/community/c")).toBe(now);
	});

	it("adds nothing where no card of theirs is up", () => {
		const now = answer("a");
		expect(withKept(now, at, "/city/b")).toBe(now);
		expect(withKept(now, [], "/community/b")).toBe(now);
		expect(withKept(null, at, "/community/b")).toBeNull();
	});
});
