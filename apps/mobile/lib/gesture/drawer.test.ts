import { describe, expect, it } from "vitest";
import {
	DRAWER_STRIP,
	drawerEnd,
	drawerPull,
	drawerRest,
	drawerShape,
	filmEdge,
	frameRise,
} from "./drawer";

/** The card on a 390 pt phone. */
const CARD = 537;
const shape = drawerShape(CARD, 110);

describe("drawerShape", () => {
	it("leaves the strip under the film, and keeps two fifths of it open", () => {
		expect(shape.film).toBe(CARD - DRAWER_STRIP);
		expect(shape.low).toBeCloseTo(CARD * 0.4);
		expect(shape.reach).toBeCloseTo(shape.film - shape.low);
	});

	it("never keeps a film too low to hold its buttons, nor a very tall one", () => {
		expect(drawerShape(350, 0).low).toBe(160);
		expect(drawerShape(700, 0).low).toBe(230);
	});

	it("is nothing before the page is measured", () => {
		expect(drawerShape(0, -8)).toEqual({ film: 0, low: 0, reach: 0, rise: 0 });
	});
});

describe("drawerEnd", () => {
	it("does not grow or scroll for a page that fits", () => {
		expect(drawerEnd(shape, CARD, 100)).toBe(shape.reach);
	});

	it("grows the frame, then scrolls the rest", () => {
		const room = CARD - shape.low;
		expect(drawerEnd(shape, CARD, room + 40)).toBeCloseTo(shape.reach + 110);
		expect(drawerEnd(shape, CARD, room + 910)).toBeCloseTo(shape.reach + 910);
	});
});

describe("filmEdge and frameRise", () => {
	it("moves the film's edge with the finger, and stops it at both ends", () => {
		expect(filmEdge(0, shape)).toBe(shape.film);
		expect(filmEdge(50, shape)).toBe(shape.film - 50);
		expect(filmEdge(9999, shape)).toBeCloseTo(shape.low);
		expect(filmEdge(-20, shape)).toBe(shape.film);
	});

	it("grows only past open, and gives it back as a card turns", () => {
		expect(frameRise(shape.reach, shape, 0)).toBe(0);
		expect(frameRise(shape.reach + 40, shape, 0)).toBeCloseTo(40);
		expect(frameRise(shape.reach + 900, shape, 0)).toBe(110);
		expect(frameRise(shape.reach + 900, shape, -0.5)).toBe(55);
		expect(frameRise(shape.reach + 900, shape, 1)).toBe(0);
	});
});

describe("drawerPull", () => {
	const { reach } = shape;
	const max = reach + 800;

	it("follows the finger from shut into the page", () => {
		expect(drawerPull(0, 120, reach, max)).toBe(120);
		expect(drawerPull(0, reach + 30, reach, max)).toBe(reach + 30);
	});

	it("shuts only by a pull that began at the page's top", () => {
		expect(drawerPull(reach, -100, reach, max)).toBe(reach - 100);
		// Scrolled: the same hundred points past the top barely show.
		expect(drawerPull(reach + 50, -150, reach, max)).toBeCloseTo(reach - 35);
	});

	it("gives a little below shut and past the end", () => {
		expect(drawerPull(0, -100, reach, max)).toBeCloseTo(-22);
		expect(drawerPull(max, 100, reach, max)).toBeCloseTo(max + 32);
		expect(drawerPull(max, 900, reach, max)).toBe(max + 70);
	});
});

describe("drawerRest", () => {
	const { reach } = shape;
	const max = reach + 800;

	it("opens on a flick or a quarter of the way, and falls back otherwise", () => {
		expect(drawerRest(0, 20, 900, reach, max)).toBe("open");
		expect(drawerRest(0, reach * 0.3, 0, reach, max)).toBe("open");
		expect(drawerRest(0, reach * 0.1, 0, reach, max)).toBe("shut");
		expect(drawerRest(0, reach * 0.5, -900, reach, max)).toBe("shut");
	});

	it("shuts from the top on a flick down or a fifth of the way", () => {
		expect(drawerRest(reach, reach - 10, -900, reach, max)).toBe("shut");
		expect(drawerRest(reach, reach * 0.7, 0, reach, max)).toBe("shut");
		expect(drawerRest(reach, reach * 0.9, 0, reach, max)).toBe("open");
	});

	it("stays open when a scroll ran past the top", () => {
		expect(drawerRest(reach + 200, reach - 30, -900, reach, max)).toBe("open");
	});

	it("runs on inside the page and comes back from past its end", () => {
		expect(drawerRest(reach + 200, reach + 300, 800, reach, max)).toBe("coast");
		expect(drawerRest(max, max + 30, 800, reach, max)).toBe("end");
	});
});
