import { describe, expect, it } from "vitest";
import {
	clusterAt,
	clusterPlaces,
	parseMapPlaces,
	zoomRegionFor,
} from "./map-places";

const US = {
	latitude: 37,
	longitude: -95,
	latitudeDelta: 40,
	longitudeDelta: 30,
};
const SIZE = { w: 400, h: 800 };

describe("parseMapPlaces", () => {
	it("keeps well-formed places and drops the rest", () => {
		expect(
			parseMapPlaces({
				places: [
					{
						kind: "city",
						slug: "suwanee-ga",
						name: "Suwanee",
						lat: 34.05,
						lng: -84.07,
					},
					{ kind: "home", slug: "x", name: "X", lat: 1, lng: 1 },
					{ kind: "community", slug: "y", name: "Y", lat: null, lng: 1 },
				],
			}),
		).toEqual([
			{
				kind: "city",
				slug: "suwanee-ga",
				name: "Suwanee",
				lat: 34.05,
				lng: -84.07,
			},
		]);
		expect(parseMapPlaces(null)).toEqual([]);
		expect(parseMapPlaces({ places: "no" })).toEqual([]);
	});
});

describe("clusterPlaces", () => {
	const atlanta = [
		{
			kind: "community" as const,
			slug: "a",
			name: "A",
			lat: 34.05,
			lng: -84.07,
		},
		{
			kind: "community" as const,
			slug: "b",
			name: "B",
			lat: 34.02,
			lng: -84.2,
		},
		{
			kind: "city" as const,
			slug: "suwanee-ga",
			name: "Suwanee",
			lat: 34.05,
			lng: -84.07,
		},
	];
	const fripp = {
		kind: "community" as const,
		slug: "fripp-island",
		name: "Fripp Island",
		lat: 32.32,
		lng: -80.47,
	};

	it("puts one metro into one mark and a far place into its own, named", () => {
		const out = clusterPlaces([...atlanta, fripp], US, SIZE);
		expect(out).toHaveLength(2);
		const metro = out.find((c) => c.count === 3);
		expect(metro?.name).toBeUndefined();
		expect(out.find((c) => c.count === 1)?.name).toBe("Fripp Island");
	});

	it("does not regroup when the map pans at the same zoom", () => {
		const moved = { ...US, latitude: 30, longitude: -90 };
		const keys = (r: typeof US) =>
			clusterPlaces([...atlanta, fripp], r, SIZE)
				.map((c) => c.key)
				.sort();
		expect(keys(moved)).toEqual(keys(US));
	});

	it("draws nothing before the map has a size", () => {
		expect(clusterPlaces(atlanta, US, { w: 0, h: 0 })).toEqual([]);
	});
});

describe("tapping a mark", () => {
	const places = [
		{ kind: "community" as const, slug: "a", name: "A", lat: 34.0, lng: -84.0 },
		{ kind: "community" as const, slug: "b", name: "B", lat: 34.3, lng: -84.4 },
		{ kind: "community" as const, slug: "c", name: "C", lat: 32.3, lng: -80.5 },
	];
	const clusters = clusterPlaces(places, US, SIZE);
	const metro = clusters.find((c) => c.count === 2);

	it("finds the mark under the finger and nothing far from one", () => {
		expect(
			clusterAt(clusters, { latitude: 34.1, longitude: -84.2 }, US, SIZE)
				?.count,
		).toBe(2);
		expect(
			clusterAt(clusters, { latitude: 45, longitude: -110 }, US, SIZE),
		).toBeUndefined();
	});

	it("zooms to the group's members, at least 3x closer", () => {
		if (!metro) throw new Error("no metro mark");
		const r = zoomRegionFor(metro, US);
		expect(r.latitudeDelta).toBeLessThanOrEqual(US.latitudeDelta / 3);
		expect(r.latitudeDelta).toBeGreaterThanOrEqual(0.3 * 1.6);
		expect(r.longitudeDelta / r.latitudeDelta).toBeCloseTo(0.75);
	});

	it("takes a lone place down to the community dots", () => {
		const lone = clusters.find((c) => c.count === 1);
		if (!lone) throw new Error("no lone mark");
		expect(
			zoomRegionFor(lone, { ...US, latitudeDelta: 0.5 }).latitudeDelta,
		).toBe(0.2);
	});
});
