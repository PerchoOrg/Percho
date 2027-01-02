import { describe, expect, it } from "vitest";
import { LOOKS, type LookName, nameOff } from "./map-looks";
import {
	HOLD_AREA,
	clusterAt,
	clusterPlaces,
	countsBeside,
	mapShape,
	nameOver,
	namesThatFit,
	nearestTo,
	parseMapPlaces,
	placesInView,
	regionAround,
	regionCentredOn,
	regionHolding,
	standingApart,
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
		const mark = [{ lat: 34, lng: -83.995 }];
		const [a, b] = countsBeside([count, far], mark, REGION, SIZE);
		expect(a?.lng).toBeCloseTo(-84.003, 4);
		expect(b).toBe(far);
		// Further from a metro area's photograph, which is larger.
		const [c] = countsBeside([count], mark, REGION, SIZE, LOOKS.area.r);
		expect(c?.lng).toBeCloseTo(-84.00475, 5);
	});

	/** Each name written, and its side: "a below". */
	const names = (
		list: (ReturnType<typeof at> & { as?: LookName | "school" | "county" })[],
		opts: Parameters<typeof namesThatFit>[3] = {},
	) =>
		[...namesThatFit(list, REGION, SIZE, opts)].map(
			([id, n]) => `${id} ${n.side}`,
		);
	/** A place this many screen points right of and below the first. */
	const by = (id: string, right: number, below: number, name?: string) =>
		at(id, 34 - below / 4000, -84 + right / 4000, name);

	it("writes a name on the first side where it covers no dot and no other name", () => {
		expect(names([by("a", 0, 0), by("b", 160, 0)])).toEqual([
			"a below",
			"b below",
		]);
		const avalon = by("a", 0, 0, "Avalon");
		const under = by("u", 0, 30, "");
		const right = by("r", 40, 0, "");
		const left = by("l", -40, 0, "");
		const over = by("o", 0, -30, "");
		expect(names([avalon, under])).toEqual(["a right"]);
		expect(names([avalon, under, right])).toEqual(["a left"]);
		expect(names([avalon, under, right, left])).toEqual(["a above"]);
		expect(names([avalon, under, right, left, over])).toEqual([]);
		// Two long names side by side: the first given has the better place.
		expect(
			names([
				by("a", 0, 0, "Medlock Bridge"),
				by("b", 80, 0, "Seven Oaks Farm"),
			]),
		).toEqual(["a below", "b right"]);
	});

	it("keeps two names from reading as one", () => {
		// "Wilburn House" over "Metropolis", a line apart.
		const top = by("top", 0, 0, "Wilburn House");
		const next = (below: number) => by("next", -60, below, "Metropolis");
		const block = [by("w", -100, 30, ""), by("s", -60, 60, "")];
		expect(names([...block, top, next(40)])).toEqual(["top below"]);
		expect(names([...block, top, next(48)])).toEqual([
			"top below",
			"next right",
		]);
	});

	it("reckons a name by its letters, and in lines", () => {
		const box = (name: string) => {
			const b = namesThatFit([by("a", 0, 0, name)], REGION, SIZE).get("a")?.box;
			return b ? [Math.round(b.r - b.l), Math.round(b.b - b.t)] : null;
		};
		// Their widths on the phone, and a point of air at each end.
		expect(box("Avalon")).toEqual([46, 13]);
		for (const [name, w] of [
			["Avalon", 42.1],
			["Woodmont", 68.5],
			["Park Regency", 86.4],
			["Willow Springs", 93.5],
		] as const) {
			expect(Math.abs((box(name)?.[0] ?? 0) - 2 - w)).toBeLessThan(4);
		}
		expect(box("Paramount at Buckhead")?.[1]).toBe(28);
		expect(box("The Overlook at Marietta Country Club")?.[1]).toBe(43);
	});

	it("keeps the room of a name that is drawn whatever lies under it", () => {
		// The second's dot is in the first's name, and the names would cross.
		const asked = by("a", 0, 0, "Windsor Downs");
		const near = by("b", -60, 12, "Pleasant Wood");
		expect(names([asked, near])).toEqual(["a right", "b below"]);
		// Shut in on every side: named all the same, where it covers least.
		const shut = [
			by("n", 0, -24, ""),
			by("e", 30, 0, ""),
			by("w", -30, 0, ""),
			by("s", 0, 34, ""),
		];
		expect(names([asked, ...shut])).toEqual([]);
		expect(names([asked, ...shut], { always: 1 })).toEqual(["a below"]);
	});

	it("writes every level by the one rule, each in its own size", () => {
		const looks = Object.keys(LOOKS) as LookName[];
		for (const as of looks) {
			const one = { ...by("a", 0, 0, "Norcross"), as };
			const { r, pad, line } = LOOKS[as];
			const written = namesThatFit([one], REGION, SIZE).get("a");
			expect(written?.side).toBe("below");
			expect(Math.round((written?.box.b ?? 0) - (written?.box.t ?? 0))).toBe(
				line - 2,
			);
			// Its name starts off the mark, and its box holds the mark.
			expect(nameOff(as, "above")).toBeGreaterThanOrEqual(r);
			expect(pad).toBeGreaterThan(r * 2);
			// A mark under it moves the name to its right.
			const under = by("u", 0, r + 20, "");
			expect(names([one, under])).toEqual(["a right"]);
		}
		// The same name takes more room the higher the level.
		const wide = (as: LookName) => {
			const box = namesThatFit(
				[{ ...by("a", 0, 0, "Norcross"), as }],
				REGION,
				SIZE,
			).get("a")?.box;
			return (box?.r ?? 0) - (box?.l ?? 0);
		};
		expect(wide("area")).toBeGreaterThan(wide("city"));
		expect(wide("city")).toBeGreaterThan(wide("community"));
		expect(wide("community")).toBeGreaterThan(wide("basicCommunity"));
	});

	it("writes a county's name in the middle of it, and only where all the rest leave room", () => {
		const cobb = { ...by("cobb", 0, 0, "Cobb"), as: "county" as const };
		const dot = (right: number) => ({
			...by("d", right, 0, ""),
			as: "basicCity" as const,
		});
		expect(names([dot(60), cobb])).toEqual(["cobb below"]);
		expect(names([dot(20), cobb])).toEqual([]);
		// It is in no name's way.
		expect(names([cobb, by("a", 0, -20, "Avalon")])).toEqual([
			"cobb below",
			"a right",
		]);
	});

	it("always names the one whose card is up, and no other for it unless it is in the way", () => {
		const shut = [
			by("n", 0, -30, ""),
			by("e", 40, 0, ""),
			by("w", -40, 0, ""),
			// Its name is where the middle one's would go.
			by("s", 60, 26, "Kimball Bridge"),
		];
		const middle = by("a", 0, 0, "Avalon");
		const far = by("f", 0, 200, "Windward");
		const list = [...shut, middle, far];
		expect(names(list)).toEqual(["s below", "a below", "f below"]);
		const crowded = [
			...shut.slice(0, 3),
			by("s", 0, 30, "Kimball"),
			middle,
			far,
		];
		expect(names(crowded)).toEqual(["s below", "f below"]);
		expect(names(crowded, { up: "a" })).toHaveLength(3);
		expect(names(crowded, { up: "f" })).toEqual(["s below", "f below"]);
		// With photographs on every side, the side that covers least of one.
		const near = [
			by("n", 0, -24, ""),
			by("e", 30, 14, ""),
			by("w", -30, 0, ""),
		];
		const ring = [...near, by("s", 0, 22, ""), middle];
		expect(names(ring, { up: "a" })).toEqual(["a right"]);
	});

	it("is moved by no school and no point, and says which it lies on", () => {
		const film = by("film", 0, 0, "Grandview");
		const school = {
			...by("school", 0, 24, "Haynes Bridge"),
			as: "school" as const,
		};
		const clear = {
			...by("clear", 0, 60, "Milton High"),
			as: "school" as const,
		};
		const point = {
			...by("point", 60, 62, "Oak Hill"),
			as: "basicCommunity" as const,
		};
		const list = [film, school, clear, point];
		expect(names(list)).toEqual(["film below", "clear right"]);
		const written = namesThatFit(list, REGION, SIZE);
		const on = (p: typeof film) => nameOver(written, p, REGION, SIZE, 6, p.id);
		expect(on(school)).toBe("film");
		expect(on(clear)).toBeUndefined();
		expect(on(point)).toBe("clear");
	});

	it("gives a tap on a name to the place it names, though another's photograph is nearer", () => {
		const list = [
			by("a", 0, 0, "Park Regency"),
			by("under", 0, 30, ""),
			by("b", 100, 25, ""),
		];
		const written = namesThatFit(list, REGION, SIZE);
		expect(written.get("a")?.side).toBe("right");
		const tap = by("tap", 90, 4);
		expect(nameOver(written, tap, REGION, SIZE, 4)).toBe("a");
		expect(
			nameOver(written, by("tap", 90, 40), REGION, SIZE, 4),
		).toBeUndefined();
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

describe("regionCentredOn", () => {
	const region = {
		latitude: 33.9,
		longitude: -84.3,
		latitudeDelta: 0.8,
		longitudeDelta: 0.5,
	};
	it("puts the place in the middle of what is clear, as close in as before", () => {
		const at = { lat: 34.2, lng: -84.1 };
		const to = regionCentredOn(at, region, SIZE, { top: 100, bottom: 200 });
		expect(to.latitudeDelta).toBe(0.8);
		expect(to.longitudeDelta).toBe(0.5);
		expect(to.longitude).toBe(-84.1);
		// From the top of an 800 pt map: clear from 100 to 600, so 350.
		const fromTop =
			((to.latitude + to.latitudeDelta / 2 - at.lat) / to.latitudeDelta) * 800;
		expect(fromTop).toBeCloseTo(350);
	});
});

describe("mapShape", () => {
	// As Apple's map reported them, 402 pt wide.
	const at = (
		latitude: number,
		latitudeDelta: number,
		longitudeDelta: number,
	) => mapShape({ latitude, longitude: -84, latitudeDelta, longitudeDelta });
	it("is the map's own, however close in it is", () => {
		expect(at(34.0449, 0.63064, 0.51078)).toBeCloseTo(402 / 599.67, 2);
		expect(at(34.0365, 0.0278, 0.02252)).toBeCloseTo(402 / 599.67, 2);
	});
	it("is another once the map is shorter", () => {
		expect(at(33.9632, 0.14666, 0.12808)).toBeCloseTo(402 / 555.67, 2);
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
