import { describe, expect, it } from "vitest";
import { FOLLOW_GONE_AT, FOLLOW_SLIDE, followLook } from "./follow";

describe("followLook", () => {
	it("shows the block of the card in front whole, where it rests", () => {
		expect(followLook(0)).toEqual({ opacity: 1, translateX: -0 });
	});

	it("fades and slides with the card, the same on either side", () => {
		const ahead = followLook(0.3);
		const behind = followLook(-0.3);
		expect(ahead.opacity).toBeCloseTo(0.5);
		expect(behind.opacity).toBeCloseTo(0.5);
		expect(ahead.translateX).toBeCloseTo(-0.3 * FOLLOW_SLIDE);
		expect(behind.translateX).toBeCloseTo(0.3 * FOLLOW_SLIDE);
	});

	it("is gone before the two blocks would sit on top of each other", () => {
		expect(followLook(FOLLOW_GONE_AT).opacity).toBe(0);
		expect(followLook(0.5).opacity + followLook(-0.5).opacity).toBeLessThan(
			0.4,
		);
		expect(followLook(1).opacity).toBe(0);
	});

	it("hands over with the turn: what fades from one block arrives on the next", () => {
		// The deck at 3.8 — card 3 leaving, card 4 arriving.
		expect(followLook(3.8 - 4).opacity).toBeGreaterThan(0.6);
		expect(followLook(3.8 - 3).opacity).toBe(0);
	});
});
