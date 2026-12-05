import { describe, expect, it } from "vitest";
import {
	alsoHereLine,
	aroundRegion,
	mapPlaces,
	numberedPlaces,
	pairRegion,
	parseAround,
	ratingLine,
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
