import { describe, expect, it } from "vitest";
import {
	alsoHereLine,
	aroundRegion,
	aroundTitle,
	distanceFrom,
	driveLabel,
	labelSides,
	limitsFrame,
	mapPlaces,
	numberedPlaces,
	pairRegion,
	parseAround,
	ratingLine,
	regionFrame,
} from "./around";

const place = (id: string, lat: number, lng: number) => ({
	id,
	name: `Place ${id}`,
	distance: "0.7 mi",
	lat,
	lng,
	photoUrl: `https://x/${id}.jpg`,
});

describe("parseAround", () => {
	it("keeps whole places and drops broken ones and empty kinds", () => {
		const out = parseAround({
			community: { name: "Avensong", lat: 34.1, lng: -84.26 },
			kinds: [
				{
					key: "eat",
					label: "Eat & drink",
					places: [place("1", 34.11, -84.27), { id: "2" }],
				},
				{ key: "do", label: "Things to do", places: [{ name: "no id" }] },
			],
		});
		expect(out?.kinds).toHaveLength(1);
		expect(out?.kinds[0]?.places.map((p) => p.id)).toEqual(["1"]);
	});

	it("keeps where the end card begins, when it is a fraction of the film", () => {
		const base = { community: { name: "Avensong" }, kinds: [] };
		expect(parseAround({ ...base, endCardAt: 0.9466 })?.endCardAt).toBeCloseTo(
			0.9466,
		);
		expect(parseAround({ ...base, endCardAt: 1 })?.endCardAt).toBeUndefined();
		expect(parseAround(base)?.endCardAt).toBeUndefined();
	});

	it("refuses a body with no community name", () => {
		expect(parseAround({ kinds: [] })).toBeNull();
		expect(parseAround(null)).toBeNull();
	});
});

describe("numberedPlaces / aroundRegion", () => {
	const around = parseAround({
		community: { name: "Avensong", lat: 34.1, lng: -84.26 },
		kinds: [
			{
				key: "errands",
				label: "Groceries & errands",
				places: [place("a", 34.0, -84.3)],
			},
			{ key: "eat", label: "Eat & drink", places: [place("b", 34.2, -84.2)] },
		],
	});

	it("numbers in page order", () => {
		expect(numberedPlaces(around!).map((p) => [p.n, p.id])).toEqual([
			[1, "a"],
			[2, "b"],
		]);
	});

	it("frames every place and the community", () => {
		const r = aroundRegion(around!);
		expect(r?.latitude).toBeCloseTo(34.1);
		expect(r?.latitudeDelta).toBeCloseTo(0.27);
	});
});

describe("alsoHereLine", () => {
	it("names two and counts the rest", () => {
		expect(
			alsoHereLine(["Regal Avalon", "Rumi's Kitchen", "Whole Foods"]),
		).toBe("Regal Avalon, Rumi's Kitchen +1");
		expect(alsoHereLine(["Eclipse di Luna"])).toBe("Eclipse di Luna");
		expect(alsoHereLine(undefined)).toBeNull();
	});
});

describe("ratingLine", () => {
	it("says whose rating it is, without a count, or nothing without a rating", () => {
		expect(ratingLine({ rating: 4.5 })).toBe("★ 4.5 on Google reviews");
		expect(ratingLine({})).toBeNull();
	});
});

describe("pairRegion", () => {
	it("holds both points, the pair above the middle", () => {
		const home = { lat: 34.1, lng: -84.26 };
		const shop = { lat: 34.12, lng: -84.3 };
		const r = pairRegion(home, shop);
		for (const p of [home, shop]) {
			expect(Math.abs(p.lat - r.latitude)).toBeLessThan(r.latitudeDelta / 2);
			expect(Math.abs(p.lng - r.longitude)).toBeLessThan(r.longitudeDelta / 2);
		}
		expect(r.latitude).toBeLessThan((home.lat + shop.lat) / 2);
	});

	it("does not zoom past a few streets for a place next door", () => {
		const r = pairRegion(
			{ lat: 34.1, lng: -84.26 },
			{ lat: 34.1001, lng: -84.26 },
		);
		expect(r.latitudeDelta).toBe(0.012);
	});
});

describe("mapPlaces", () => {
	it("adds the film's places after the page's, not to its count", () => {
		const around = parseAround({
			community: { name: "Avensong" },
			kinds: [{ key: "eat", label: "Eat", places: [place("a", 34, -84)] }],
			filmPlaces: [
				place("club", 34.01, -84.01),
				place("a", 34, -84),
				{ id: "bad" },
			],
		});
		expect(numberedPlaces(around!).map((p) => p.id)).toEqual(["a"]);
		expect(mapPlaces(around!).map((p) => p.id)).toEqual(["a", "club"]);
	});
});

describe("a city's page (phase714)", () => {
	const SUWANEE = {
		community: { name: "Suwanee", lat: 34.0568, lng: -84.0647 },
		scope: "city",
		kinds: [
			{
				key: "outdoors",
				label: "Outdoors",
				places: [place("1", 34.0515, -84.0713), place("2", 34.06, -84.05)],
			},
		],
		region: {
			limits: [
				{ lat: 34.02, lng: -84.11 },
				{ lat: 34.02, lng: -84.02 },
				{ lat: 34.08, lng: -84.02 },
				{ lat: 34.08, lng: -84.11 },
				{ lat: "x", lng: 0 },
			],
			anchors: [
				{
					name: "Downtown Atlanta",
					lat: 33.749,
					lng: -84.388,
					miles: 33,
					minutes: { min: 49, max: 74 },
				},
				{ name: "Perimeter Center", lat: 33.9235, lng: -84.3414 },
				{ name: "MARTA Doraville", lat: 33.9026, lng: -84.2803 },
				{ name: "no point" },
				{ lat: 33.9, lng: -84.3 },
			],
			neighbours: [{ name: "Duluth", lat: 34.0029, lng: -84.1446 }, null],
		},
	};

	it("reads the scope and the region, dropping what is malformed", () => {
		const out = parseAround(SUWANEE);
		expect(out?.scope).toBe("city");
		expect(out?.region?.limits).toHaveLength(4);
		expect(out?.region?.anchors.map((a) => a.name)).toEqual([
			"Downtown Atlanta",
			"Perimeter Center",
			"MARTA Doraville",
		]);
		expect(out?.region?.anchors[0]).toMatchObject({
			miles: 33,
			minutes: { min: 49, max: 74 },
		});
		expect(out?.region?.anchors[1]?.minutes).toBeUndefined();
		expect(out?.region?.neighbours).toEqual([
			{ name: "Duluth", lat: 34.0029, lng: -84.1446 },
		]);
	});

	it("reads no region off a community's answer, and none that holds nothing", () => {
		const { scope: _scope, ...community } = SUWANEE;
		expect(parseAround(community)?.region).toBeUndefined();
		expect(parseAround(community)?.scope).toBeUndefined();
		expect(
			parseAround({ ...SUWANEE, region: { limits: [{ lat: 1, lng: 1 }] } })
				?.region,
		).toBeUndefined();
	});

	it('titles the page by its scope, with no "more"', () => {
		const city = parseAround(SUWANEE);
		const { scope: _scope, ...community } = SUWANEE;
		expect(city && aroundTitle(city)).toBe("2 places in Suwanee");
		const near = parseAround(community);
		expect(near && aroundTitle(near)).toBe("2 places nearby");
		const one = parseAround({
			...community,
			kinds: [
				{ key: "eat", label: "Eat", places: [place("1", 34.05, -84.07)] },
			],
		});
		expect(one && aroundTitle(one)).toBe("1 place nearby");
	});

	it("says what a place's distance is from", () => {
		expect(
			distanceFrom({ community: { name: "Suwanee" }, scope: "city" }),
		).toBe("downtown Suwanee");
		expect(distanceFrom({ community: { name: "Avensong" } })).toBe("Avensong");
	});

	it("prints a drive as clear roads to rush hour", () => {
		expect(driveLabel({ min: 49, max: 74 })).toBe("49–74 min");
		expect(driveLabel({ min: 30, max: 30 })).toBe("30 min");
	});

	it("frames the region round the city and every anchor, the city round its limits", () => {
		const city = parseAround(SUWANEE);
		if (!city?.region) throw new Error("no region");
		const wide = regionFrame(city);
		// Downtown Atlanta to the city's north edge, with a margin.
		expect(wide?.latitudeDelta).toBeGreaterThan(34.08 - 33.749);
		expect(wide?.longitudeDelta).toBeGreaterThan(-84.02 - -84.388);
		const tight = limitsFrame(city.region);
		expect(tight?.latitude).toBeCloseTo(34.05, 2);
		expect(tight?.latitudeDelta).toBeLessThan(0.1);
		expect(limitsFrame({ limits: [], anchors: [], neighbours: [] })).toBeNull();
	});

	it("hangs a name on the left when another dot sits just to its right", () => {
		const frame = {
			latitude: 33.9,
			longitude: -84.2,
			latitudeDelta: 0.6,
			longitudeDelta: 0.7,
		};
		// Perimeter Center, with MARTA Doraville a little east of it, and
		// Downtown Atlanta far to the south.
		expect(
			labelSides(
				[
					{ lat: 33.9235, lng: -84.3414 },
					{ lat: 33.9026, lng: -84.2803 },
					{ lat: 33.749, lng: -84.388 },
				],
				frame,
			),
		).toEqual(["left", "right", "right"]);
	});
});
