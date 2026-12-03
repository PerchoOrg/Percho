import { describe, expect, it } from "vitest";
import {
	boxToRect,
	containRect,
	dragToBox,
	widerThanFrame,
} from "./subject-box";

describe("containRect", () => {
	it("centres a landscape photo in a tall slot", () => {
		expect(containRect(1500, 1000, 390, 600)).toEqual({
			x: 0,
			y: 170,
			w: 390,
			h: 260,
		});
	});

	it("centres a portrait photo in a wide slot", () => {
		expect(containRect(1000, 2000, 400, 400)).toEqual({
			x: 100,
			y: 0,
			w: 200,
			h: 400,
		});
	});

	it("is the slot when the photo's size is unknown", () => {
		expect(containRect(0, 0, 390, 600)).toEqual({ x: 0, y: 0, w: 390, h: 600 });
	});
});

describe("dragToBox", () => {
	const photo = { w: 400, h: 200 };

	it("reads a drag from either corner", () => {
		const box = [0.25, 0.25, 0.5, 0.5];
		expect(dragToBox({ x: 100, y: 50 }, { x: 300, y: 150 }, photo)).toEqual(
			box,
		);
		expect(dragToBox({ x: 300, y: 150 }, { x: 100, y: 50 }, photo)).toEqual(
			box,
		);
	});

	it("stops at the photo's edges", () => {
		expect(dragToBox({ x: -40, y: 20 }, { x: 900, y: 400 }, photo)).toEqual([
			0, 0.1, 1, 0.9,
		]);
	});

	it("is null for a tap", () => {
		expect(dragToBox({ x: 100, y: 50 }, { x: 103, y: 52 }, photo)).toBeNull();
	});
});

describe("boxToRect", () => {
	it("puts a box back on the drawn photo", () => {
		expect(boxToRect([0.25, 0.25, 0.5, 0.5], { w: 400, h: 200 })).toEqual({
			x: 100,
			y: 50,
			w: 200,
			h: 100,
		});
	});
});

describe("widerThanFrame", () => {
	// A 3:2 photo: the film's frame shows 45.7% of its width.
	it("is true past what the frame shows at once", () => {
		expect(widerThanFrame([0.2, 0.3, 0.6, 0.4], 1500, 1000)).toBe(true);
		expect(widerThanFrame([0.3, 0.3, 0.4, 0.4], 1500, 1000)).toBe(false);
	});

	it("is never true for a photo as narrow as the frame", () => {
		expect(widerThanFrame([0, 0.3, 1, 0.4], 1080, 1576)).toBe(false);
	});
});
