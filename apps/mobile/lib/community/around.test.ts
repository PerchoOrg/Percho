import { describe, expect, it } from "vitest";
import {
	alsoHereLine,
	aroundRegion,
	numberedPlaces,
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
	it("gives the rating and the count, or nothing without a rating", () => {
		expect(ratingLine({ rating: 4.5, reviews: 867 })).toBe(
			"★ 4.5 · 867 reviews",
		);
		expect(ratingLine({ rating: 4.6, reviews: 8533 })).toBe(
			"★ 4.6 · 8,533 reviews",
		);
		expect(ratingLine({})).toBeNull();
	});
});
