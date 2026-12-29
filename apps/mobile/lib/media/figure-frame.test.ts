import { figureFrame } from "@percho/shared/figure-frame";
import { describe, expect, it } from "vitest";

/** Where the figures' band lands on the screen. */
const band = (width: number, height: number) => {
	const f = figureFrame(width, height);
	return { ...f, from: f.left + 0.085 * f.width, to: f.left + 0.76 * f.width };
};

describe("figureFrame", () => {
	it("keeps the figures whole at the whole screen, on every phone", () => {
		for (const [w, h] of [
			[428, 926], // his phone
			[393, 852],
			[402, 874],
			[440, 956],
			[375, 667],
			[360, 800],
			[412, 915],
		] as const) {
			const f = band(w, h);
			expect(f.from, `${w}×${h}`).toBeGreaterThanOrEqual(11.99);
			expect(f.to, `${w}×${h}`).toBeLessThanOrEqual(w - 11.99);
			// No side open, and nothing over the top.
			expect(f.left).toBeLessThanOrEqual(0);
			expect(f.left + f.width).toBeGreaterThanOrEqual(w - 0.01);
			expect(f.top).toBeLessThanOrEqual(0);
			// A thin strip at the foot at most.
			expect(f.height / h).toBeGreaterThan(0.9);
		}
	});

	it("draws the page's own hero as cover did: the whole width, the middle", () => {
		const f = figureFrame(428, 460);
		expect(f.width).toBe(428);
		expect(f.left).toBe(0);
		expect(f.top).toBeCloseTo((460 - f.height) / 2);
	});
});
