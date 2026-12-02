import { describe, expect, it } from "vitest";
import {
	STRIP_GAP,
	drawnRatio,
	stripCurrent,
	stripItems,
	stripLayout,
} from "./photo-strip";

const wide = { w: 1500, h: 1000 };

describe("drawnRatio", () => {
	it("keeps a photo's own shape", () => {
		expect(drawnRatio(wide)).toBeCloseTo(2 / 3);
	});
	it("caps a tall portrait photo", () => {
		expect(drawnRatio({ w: 576, h: 1200 })).toBe(1.25);
	});
	it("assumes 3:2 when the size is unknown", () => {
		expect(drawnRatio({ w: null, h: null })).toBeCloseTo(2 / 3);
	});
});

describe("stripLayout", () => {
	it("stacks photos with a gap and measures one copy", () => {
		const l = stripLayout([wide, { w: 600, h: 800 }, wide], 300);
		expect(l.heights).toEqual([200, 375, 200]);
		expect(l.tops).toEqual([0, 200 + STRIP_GAP, 575 + 2 * STRIP_GAP]);
		expect(l.length).toBe(775 + 3 * STRIP_GAP);
	});
});

describe("stripItems", () => {
	const l = stripLayout([wide, wide, wide, wide], 300); // 4 × 203 = 812

	it("draws only the photos near the window", () => {
		const items = stripItems(l, 0, 400, 0);
		expect(items.map((i) => i.key)).toEqual(["0:0", "0:1"]);
	});

	it("follows the last photo with the first, without a gap", () => {
		const items = stripItems(l, 700, 400, 0);
		expect(items.map((i) => i.key)).toEqual(["0:3", "1:0", "1:1"]);
		expect(items[1]?.top).toBe(812);
	});

	it("works above the start, under a finger pulling down", () => {
		const items = stripItems(l, -100, 200, 0);
		expect(items.map((i) => i.key)).toEqual(["-1:3", "0:0"]);
	});

	it("repeats a short gallery to fill the window", () => {
		const two = stripLayout([wide, wide], 300); // 406
		const keys = stripItems(two, 0, 900, 0).map((i) => i.key);
		expect(keys).toEqual(["0:0", "0:1", "1:0", "1:1", "2:0"]);
	});
});

describe("stripCurrent", () => {
	const l = stripLayout([wide, wide, wide], 300); // 609

	it("names the photo a third of the way down", () => {
		expect(stripCurrent(l, 0, 300)).toBe(0);
		expect(stripCurrent(l, 150, 300)).toBe(1);
	});

	it("wraps with the strip", () => {
		expect(stripCurrent(l, 609, 300)).toBe(0);
		expect(stripCurrent(l, -10, 300)).toBe(0);
		expect(stripCurrent(l, -150, 300)).toBe(2);
	});
});
