import { describe, expect, it } from "vitest";
import { nextStill, stillOpacity, stillScale } from "./stills";

/** What is seen of each of three photographs at a moment. */
const seen = (progress: number, looped = false) =>
	[0, 1, 2].map((i) => Number(stillOpacity(i, 3, progress, looped).toFixed(2)));

describe("a card's photographs", () => {
	it("opens on the first alone", () => {
		expect(seen(0)).toEqual([1, 0, 0]);
		expect(seen(0.2)).toEqual([1, 0, 0]);
	});

	it("brings each in over the one before, which stays until it is covered", () => {
		expect(seen((1 + 0.08) / 3)).toEqual([1, 0.5, 0]);
		expect(seen(1.5 / 3)).toEqual([0, 1, 0]);
		expect(seen(0.999)).toEqual([0, 0, 1]);
	});

	it("a second round begins with the last going out over the first", () => {
		expect(seen(0, true)).toEqual([1, 0, 1]);
		expect(seen(0.08 / 3, true)).toEqual([1, 0, 0.5]);
		expect(seen(0.3 / 3, true)).toEqual([1, 0, 0]);
	});

	it("something always covers the card", () => {
		for (let at = 0; at < 1; at += 0.01) {
			expect(Math.max(...seen(at)), String(at)).toBe(1);
		}
	});

	it("pushes in without a jump where a round ends", () => {
		expect(stillScale(2, 3, 0)).toBeCloseTo(stillScale(2, 3, 0.99999), 3);
		expect(stillScale(0, 3, 0)).toBe(1);
	});

	it("one photograph stays", () => {
		expect(stillOpacity(0, 1, 0.9, true)).toBe(1);
		expect(nextStill(1, 0.4)).toBe(0);
	});

	it("goes on to the start of the next, and from the last to the first", () => {
		expect(nextStill(3, 0.1)).toBeCloseTo(1 / 3);
		// Asked again as it stands at the start of one.
		expect(nextStill(3, 1 / 3)).toBeCloseTo(2 / 3);
		expect(nextStill(3, 0.9)).toBe(0);
	});
});
