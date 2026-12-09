import { describe, expect, it } from "vitest";
import { portraitFrame } from "./portrait";

describe("portraitFrame", () => {
	it("lowers a film in a short hero until the circle clears the row", () => {
		// His phone: 462-wide hero, 460 tall, the row's foot at 105.
		const f = portraitFrame(462, 460, 105);
		expect(f.width).toBeCloseTo(462);
		expect(f.circleTop).toBeCloseTo(105);
		expect(f.top).toBeLessThan(0);
		// The foot still reaches the hero's bottom.
		expect(f.top + f.height).toBeGreaterThanOrEqual(460);
	});

	it("never moves the film below its own top edge", () => {
		const f = portraitFrame(390, 400, 300);
		expect(f.top).toBe(0);
		expect(f.circleTop).toBeCloseTo(0.17 * f.height);
	});

	it("keeps the centred crop where the circle is already clear", () => {
		// Full screen: the film covers by height, trimmed at the sides.
		const f = portraitFrame(390, 844, 100);
		expect(f.top).toBeCloseTo(0);
		expect(f.left).toBeLessThan(0);
		expect(f.circleRight).toBeCloseTo(0.03 * f.width + f.left);
		expect(f.circleTop).toBeGreaterThan(100);
	});
});
