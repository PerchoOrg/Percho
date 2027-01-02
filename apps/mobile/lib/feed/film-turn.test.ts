import { describe, expect, it } from "vitest";
import { pictureAt, turnStep, turnTo } from "./film-turn";

// Four pictures: 0–0.2, 0.2–0.5, 0.5–0.8, 0.8–1.
const ENDS = [0.2, 0.5, 0.8, 1];

describe("turnStep", () => {
	it("turns back from the left of the screen and on from the rest", () => {
		expect(turnStep(40, 400)).toBe(-1);
		expect(turnStep(119, 400)).toBe(-1);
		expect(turnStep(120, 400)).toBe(1);
		expect(turnStep(390, 400)).toBe(1);
	});
});

describe("pictureAt", () => {
	it("is the first picture whose end is at or past the film's place", () => {
		expect(pictureAt(ENDS, 0)).toBe(0);
		expect(pictureAt(ENDS, 0.2)).toBe(0);
		expect(pictureAt(ENDS, 0.21)).toBe(1);
		expect(pictureAt(ENDS, 0.99)).toBe(3);
	});

	it("is the last picture past every end, and the first of none", () => {
		expect(pictureAt([0.2, 0.5], 0.7)).toBe(1);
		expect(pictureAt([], 0.7)).toBe(0);
	});
});

describe("turnTo", () => {
	it("goes on to the start of the next picture, and lands inside it", () => {
		const to = turnTo(ENDS, 0.1, 1);
		expect(to).toBeGreaterThan(0.2);
		expect(to).toBeLessThan(0.21);
		expect(pictureAt(ENDS, to)).toBe(1);
	});

	it("goes on one picture a tap, each from where the last landed", () => {
		let at = 0;
		const seen = [pictureAt(ENDS, at)];
		for (let i = 0; i < 3; i++) {
			at = turnTo(ENDS, at, 1);
			seen.push(pictureAt(ENDS, at));
		}
		expect(seen).toEqual([0, 1, 2, 3]);
	});

	it("goes back to the start of the picture before, from anywhere in this one", () => {
		expect(pictureAt(ENDS, turnTo(ENDS, 0.79, -1))).toBe(1);
		expect(pictureAt(ENDS, turnTo(ENDS, 0.95, -1))).toBe(2);
	});

	it("goes back to the film's start from its first two pictures", () => {
		expect(turnTo(ENDS, 0.1, -1)).toBe(0);
		expect(turnTo(ENDS, 0.3, -1)).toBe(0);
	});

	it("starts the film over from the last picture with no page after it", () => {
		expect(turnTo(ENDS, 0.9, 1)).toBe(0);
	});

	it("goes on from the last picture to where the page after the film begins", () => {
		const to = turnTo(ENDS, 0.9, 1, 0.94);
		expect(to).toBeGreaterThan(0.94);
		expect(to).toBeLessThan(0.95);
	});
});
