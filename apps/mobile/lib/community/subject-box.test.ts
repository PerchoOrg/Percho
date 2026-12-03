import { describe, expect, it } from "vitest";
import {
	boxToRect,
	containRect,
	dragToBox,
	proposalFrames,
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

describe("proposalFrames", () => {
	// A 3:2 photo: the film's frame shows 45.7% of its width, all of its height.
	it("holds a subject that fits, wherever it is", () => {
		const p = proposalFrames([0.7, 0.3, 0.25, 0.4], "place", 1500, 1000);
		expect(p?.change).toBe("fix");
		expect(p?.now.x).toBeCloseTo(0.2716, 3);
		// The frame has moved right far enough to hold the whole box.
		expect(p?.next.x).toBeLessThanOrEqual(0.7);
		expect((p?.next.x ?? 0) + (p?.next.w ?? 0)).toBeGreaterThanOrEqual(0.95);
		expect(p?.end).toBeUndefined();
	});

	it("pans across wide lettering, from one end to the other", () => {
		const p = proposalFrames([0.2, 0.3, 0.6, 0.4], "text", 1500, 1000);
		expect(p?.change).toBe("pan");
		expect(p?.next.x).toBeCloseTo(0.2, 3);
		expect((p?.end?.x ?? 0) + (p?.end?.w ?? 0)).toBeCloseTo(0.8, 3);
	});

	it("moves onto the middle of a wide building without panning", () => {
		const p = proposalFrames([0.4, 0.3, 0.6, 0.4], "place", 1500, 1000);
		expect(p?.change).toBe("shift");
		expect(p?.end).toBeUndefined();
		expect((p?.next.x ?? 0) + (p?.next.w ?? 0) / 2).toBeCloseTo(0.7, 3);
	});

	it("pans a box a person drew as soon as it is too wide", () => {
		expect(
			proposalFrames([0.25, 0.3, 0.5, 0.4], "text", 1500, 1000)?.change,
		).toBe("shift");
		expect(
			proposalFrames([0.25, 0.3, 0.5, 0.4], "always", 1500, 1000)?.change,
		).toBe("pan");
	});

	it("is null without the photo's size", () => {
		expect(proposalFrames([0.2, 0.3, 0.6, 0.4], "text", 0, 0)).toBeNull();
	});
});
