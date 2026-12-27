import { describe, expect, it } from "vitest";
import {
	type Around,
	alsoHereLine,
	aroundRegion,
	aroundStopAt,
	frameBetween,
	googleUrl,
	labelSides,
	mapPlaces,
	numberedPlaces,
	pairRegion,
	parseAround,
	priceSpan,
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

	it("frames the city view round its limits and places, the region round every anchor", () => {
		const city = parseAround(SUWANEE);
		if (!city) throw new Error("no answer");
		// The city view leaves the anchors out: downtown Atlanta is not in it.
		expect(aroundRegion(city)?.latitudeDelta).toBeLessThan(0.15);
		const wide = regionFrame(city);
		expect(wide?.latitudeDelta).toBeGreaterThan(34.08 - 33.749);
		expect(wide?.longitudeDelta).toBeGreaterThan(-84.02 - -84.388);
		// No second view for a community, or for a city with no anchors.
		const { scope: _scope, ...community } = SUWANEE;
		const near = parseAround(community);
		expect(near && regionFrame(near)).toBeNull();
		const bare = parseAround({
			...SUWANEE,
			region: { limits: SUWANEE.region.limits, anchors: [] },
		});
		expect(bare && regionFrame(bare)).toBeNull();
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

describe("aroundStopAt", () => {
	const around = {
		community: { name: "Martin's Landing" },
		kinds: [{ key: "eat", label: "Eat & drink", places: [] }],
		endCardAt: 0.9958,
		wholeEndCardAt: 0.9541,
		bodyUid: "113058fc3af56bbf665e29585e2aea87",
	} as unknown as Around;

	it("stops the body cut at its own mark", () => {
		expect(
			aroundStopAt(
				around,
				"https://videodelivery.net/113058fc3af56bbf665e29585e2aea87/manifest/video.m3u8",
			),
		).toBe(0.9958);
	});

	it("stops a whole film a card loaded earlier before its name card", () => {
		expect(
			aroundStopAt(
				around,
				"https://videodelivery.net/4b5bd52d92f05805e4632fe8390c1766/manifest/video.m3u8",
			),
		).toBe(0.9541);
	});

	it("reads an answer without bodyUid as before, and stops nothing without places", () => {
		const { bodyUid: _gone, ...old } = around as Around & { bodyUid?: string };
		expect(
			aroundStopAt(
				old as Around,
				"https://videodelivery.net/x/manifest/video.m3u8",
			),
		).toBe(0.9958);
		expect(aroundStopAt({ ...around, kinds: [] }, undefined)).toBeUndefined();
		expect(aroundStopAt(null, undefined)).toBeUndefined();
	});
});

describe("what a place's card opens (phase1338)", () => {
	const near = [
		{ slug: "hillbrooke", distance: "1.1 mi" },
		{ slug: "gone", distance: "1.2 mi" },
		{ slug: "seven-oaks", distance: "1.7 mi" },
	];
	const community = (slug: string, price?: string) => ({
		slug,
		name: slug,
		lat: 34.07,
		lng: -84.2,
		photoUrl: `https://x/${slug}.jpg`,
		...(price ? { price } : {}),
	});
	const around = parseAround({
		community: { name: "Windward" },
		kinds: [
			{
				key: "outdoors",
				label: "Outdoors",
				places: [
					{
						...place("park", 34.0672, -84.2184),
						address: "4780 Webb Bridge Rd",
						near,
					},
				],
			},
		],
		nearCommunities: [
			community("hillbrooke", "$690K"),
			community("seven-oaks", "$1M"),
			{ slug: "bad" },
		],
	});
	const park = around?.kinds[0]?.places[0];

	it("puts each near community with its distance, and drops one not sent", () => {
		expect(park?.near?.map((c) => [c.slug, c.price, c.distance])).toEqual([
			["hillbrooke", "$690K", "1.1 mi"],
			["seven-oaks", "$1M", "1.7 mi"],
		]);
	});

	it("says their prices as a span, by what they are worth", () => {
		expect(priceSpan(park?.near ?? [])).toBe("$690K – $1M");
		expect(priceSpan((park?.near ?? []).slice(0, 1))).toBe("$690K");
		expect(priceSpan([])).toBeNull();
	});

	it("finds the place on Google by its name and address", () => {
		const url = new URL(
			googleUrl({ name: "Joe's & Co", address: "1 Main St, Milton, GA" }),
		);
		expect(url.searchParams.get("q")).toBe("Joe's & Co, 1 Main St, Milton, GA");
		expect(new URL(googleUrl({ name: "Joe's" })).searchParams.get("q")).toBe(
			"Joe's",
		);
		expect(park?.address).toBe("4780 Webb Bridge Rd");
	});

	it("frames the points in the part of the map that shows", () => {
		const map = { width: 390, height: 800, top: 100, bottom: 400 };
		const points = [
			{ lat: 34.0672, lng: -84.2184 },
			{ lat: 34.09, lng: -84.19 },
		];
		const r = frameBetween(points, map)!;
		for (const p of points) {
			const y = 400 - ((p.lat - r.latitude) / r.latitudeDelta) * 800;
			const x = 195 + ((p.lng - r.longitude) / r.longitudeDelta) * 390;
			expect(y).toBeGreaterThanOrEqual(143);
			expect(y).toBeLessThanOrEqual(357);
			expect(x).toBeGreaterThanOrEqual(43);
			expect(x).toBeLessThanOrEqual(347);
		}
	});
});
