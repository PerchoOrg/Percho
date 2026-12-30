import { describe, expect, it } from "vitest";
import {
	HOLD_AREA,
	clearOfTicks,
	clusterAt,
	clusterPlaces,
	namesThatFit,
	nearestTo,
	offName,
	parseMapPlaces,
	placesInView,
	regionAround,
	regionHolding,
	runsInto,
	standingApart,
	underNearestCount,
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

describe("a name that opens (phase1468)", () => {
	// 400 × 800 pt over 0.2° × 0.4°: 2000 pt a degree each way.
	const region = {
		latitude: 34,
		longitude: -84,
		latitudeDelta: 0.4,
		longitudeDelta: 0.2,
	};
	const pt = 1 / 2000;
	const at = { name: "Peachtree Corners", lat: 34, lng: -84 };
	const off = (right: number, below: number) =>
		offName(
			at,
			{ latitude: 34 - below * pt, longitude: -84 + right * pt },
			region,
			SIZE,
		);

	it("takes a tap anywhere along the name, and says how far the others fell", () => {
		expect(off(0, 0)).toBe(0);
		expect(off(80, 5)).toBe(0);
		expect(off(-80, -5)).toBe(0);
		expect(off(0, 31)).toBeCloseTo(20);
		expect(off(120, 0)).toBeGreaterThan(20);
	});

	it("is written under the count nearest its middle, clear of that place's own name", () => {
		const count = (right: number, name?: string) => ({
			key: `${right}`,
			lat: 34,
			lng: -84 + right * pt,
			count: name ? 1 : 9,
			spanLat: 0,
			spanLng: 0,
			...(name ? { name } : {}),
		});
		const under = (
			clusters: ReturnType<typeof count>[],
			named: boolean,
		): { right: number; below: number } => {
			const to = underNearestCount(at, clusters, region, SIZE, named);
			return {
				right: Math.round((to.lng + 84) / pt),
				below: Math.round((34 - to.lat) / pt),
			};
		};
		expect(under([count(40), count(-60)], true)).toEqual({
			right: 40,
			below: 24,
		});
		expect(under([count(10, "Seattle")], false).below).toBe(24);
		expect(under([count(10, "Seattle")], true).below).toBe(40);
		// None near: its own point.
		expect(under([count(90)], true)).toEqual({ right: 0, below: 0 });
	});

	it("knows when a grey name would run into it", () => {
		const lake = (right: number, below: number) => ({
			name: "Berkeley Lake",
			lat: 34 - below * pt,
			lng: -84 + right * pt,
		});
		expect(runsInto(lake(80, 0), at, region, SIZE)).toBe(true);
		expect(runsInto(lake(200, 0), at, region, SIZE)).toBe(false);
		expect(runsInto(lake(0, 30), at, region, SIZE)).toBe(false);
	});

	it("keeps what a city's card says, when the server sends it", () => {
		const city = {
			kind: "city",
			slug: "seattle-wa",
			name: "Seattle",
			lat: 47.6,
			lng: -122.33,
			state: "WA",
			county: "King",
			posterUrl: "https://x/p.jpg",
		};
		expect(parseMapPlaces({ places: [city] })).toEqual([city]);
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

const at = (id: string, lat: number, lng: number, name = id) => ({
	id,
	name,
	lat,
	lng,
});

describe("Send picks' map (phase1132)", () => {
	it("opens on Atlanta's places, not on the one filmed on the coast", () => {
		const r = regionAround([
			at("suwanee", 34.05, -84.07),
			at("smyrna", 33.88, -84.51),
			at("fripp", 32.33, -80.49),
		]);
		expect(r.latitude).toBeCloseTo(33.965, 3);
		expect(r.longitude).toBeCloseTo(-84.29, 3);
		expect(r.longitudeDelta).toBeCloseTo(0.55, 2);
	});

	it("goes to the coast when nothing else is left, and no closer than a neighborhood", () => {
		const r = regionAround([at("fripp", 32.33, -80.49)]);
		expect(r.latitude).toBeCloseTo(32.33);
		expect(r.latitudeDelta).toBeGreaterThan(0.05);
	});

	it("opens on Atlanta with nothing to show", () => {
		expect(regionAround([]).latitude).toBeCloseTo(33.9);
	});

	const REGION = {
		latitude: 34,
		longitude: -84,
		latitudeDelta: 0.2,
		longitudeDelta: 0.1,
	};

	it("takes what is on the glass, nearest the middle first", () => {
		const all = [
			at("edge", 34.09, -84),
			at("off", 34.2, -84),
			at("mid", 34.01, -84),
		];
		const seen = placesInView(all, REGION);
		expect(seen.map((p) => p.id)).toEqual(["edge", "mid"]);
		expect(nearestTo(seen, REGION, 1).map((p) => p.id)).toEqual(["mid"]);
	});

	it("moves a count out from under a tick, and leaves the others", () => {
		const count = at("n", 34, -84);
		const far = at("m", 34.05, -84);
		// 0.005° is 20 pt: the tick is over the count's right half.
		const [a, b] = clearOfTicks(
			[count, far],
			[{ lat: 34, lng: -83.995 }],
			REGION,
			SIZE,
		);
		expect(a?.lng).toBeCloseTo(-84.003, 4);
		expect(b).toBe(far);
	});

	it("writes a name only where it covers no dot and no other name", () => {
		// 400 × 800 on 0.1° × 0.2°: 0.01° is 40 pt either way.
		const names = (list: ReturnType<typeof at>[]) => [
			...namesThatFit(list, REGION, SIZE),
		];
		expect(names([at("a", 34, -84), at("b", 34, -83.96)])).toEqual(["a", "b"]);
		// A dot right under the first: its name has nowhere to go; the lower one's has.
		expect(names([at("a", 34, -84), at("b", 33.993, -84)])).toEqual(["b"]);
		// Two long names side by side: the first given is written.
		expect(
			names([
				at("a", 34, -84, "Medlock Bridge"),
				at("b", 34, -83.98, "Seven Oaks Farm"),
			]),
		).toEqual(["a"]);
	});

	it("keeps the room of a name that is drawn whatever lies under it", () => {
		// The second's dot is in the first's name, and the names would cross.
		const asked = at("a", 34, -84, "Windsor Downs");
		const near = at("b", 33.996, -84.01, "Pleasant Wood");
		expect([...namesThatFit([asked, near], REGION, SIZE)]).toEqual(["b"]);
		expect([...namesThatFit([asked, near], REGION, SIZE, 1)]).toEqual(["a"]);
	});
});

describe("regionHolding", () => {
	const map = { w: 390, h: 370 };
	const edges = { top: 120, right: 36, bottom: 44, left: 36 };
	/** Where the map draws a point, in its own points from the top left. */
	const at = (
		p: { lat: number; lng: number },
		r: NonNullable<ReturnType<typeof regionHolding>>,
	) => ({
		x: map.w / 2 + ((p.lng - r.longitude) / r.longitudeDelta) * map.w,
		y: map.h / 2 - ((p.lat - r.latitude) / r.latitudeDelta) * map.h,
	});

	it.each([
		[
			"wide",
			[
				{ lat: 34.05, lng: -84.4 },
				{ lat: 34.06, lng: -84.1 },
			],
		],
		[
			"tall",
			[
				{ lat: 33.8, lng: -84.3 },
				{ lat: 34.2, lng: -84.29 },
			],
		],
		["one place", [{ lat: 34.05, lng: -84.4 }]],
	])("puts every place clear of the edges: %s", (_, points) => {
		const r = regionHolding(points, map, edges);
		if (!r) throw new Error("no region");
		for (const p of points) {
			const { x, y } = at(p, r);
			expect(x).toBeGreaterThanOrEqual(edges.left - 0.5);
			expect(x).toBeLessThanOrEqual(map.w - edges.right + 0.5);
			expect(y).toBeGreaterThanOrEqual(edges.top - 0.5);
			expect(y).toBeLessThanOrEqual(map.h - edges.bottom + 0.5);
		}
	});
	it("stays far out on a metro area found alone", () => {
		const miami = [{ lat: 25.77, lng: -80.19 }];
		expect(regionHolding(miami, map, edges)?.latitudeDelta).toBeCloseTo(0.05);
		expect(
			regionHolding(miami, map, edges, HOLD_AREA)?.latitudeDelta,
		).toBeCloseTo(0.55);
	});

	it("asks for a shape the map has, so what it shows is what was asked", () => {
		const r = regionHolding([{ lat: 34, lng: -84 }], map, edges);
		if (!r) throw new Error("no region");
		const squeeze = Math.cos((34 * Math.PI) / 180);
		expect((r.longitudeDelta * squeeze) / r.latitudeDelta).toBeCloseTo(
			map.w / map.h,
			5,
		);
		expect(r.latitudeDelta).toBeCloseTo(0.05, 5);
	});
	it("has none for no places", () => {
		expect(regionHolding([], map, edges)).toBeNull();
	});
});

describe("standingApart", () => {
	const region = {
		latitude: 34,
		longitude: -84,
		latitudeDelta: 0.5,
		longitudeDelta: 0.5,
	};
	const size = { w: 400, h: 400 };
	const places = [
		{ name: "A", lat: 34.001, lng: -84.001 },
		{ name: "B", lat: 34.002, lng: -84.002 },
		{ name: "C", lat: 34.2, lng: -84.2 },
	];
	it("counts what would lie over each other and leaves the rest alone", () => {
		const { alone, groups } = standingApart(places, region, size);
		expect(alone.map((p) => p.name)).toEqual(["C"]);
		expect(groups.map((g) => g.count)).toEqual([2]);
	});
	it("keeps the one whose card is up out of a count", () => {
		const { alone, groups } = standingApart(
			places,
			region,
			size,
			(p) => p.name === "A",
		);
		expect(alone.map((p) => p.name)).toEqual(["A", "B", "C"]);
		expect(groups).toEqual([]);
	});
});
