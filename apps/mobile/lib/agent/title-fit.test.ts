import { describe, expect, it } from "vitest";
import { titleFit } from "./title-fit";

/** As measured: "Choose communities" 257, "Saved picks" 97, "Saved · 3" 80, 8 between. */
const fit = (screen: number, short = false) =>
	titleFit({
		room: screen - 40 - 8,
		title: 257,
		button: short ? 80 : 97,
		short,
	});

describe("titleFit", () => {
	it("leaves the title whole where both fit", () => {
		expect(fit(402)).toEqual({ short: false, scale: 1 });
		expect(fit(430)).toEqual({ short: false, scale: 1 });
	});

	it("draws the title a little smaller to keep the button's words whole", () => {
		const { short, scale } = fit(390);
		expect(short).toBe(false);
		expect(scale).toBeCloseTo(245 / 257);
	});

	it("turns to the short words where the title would lose over a tenth", () => {
		expect(fit(375)).toEqual({ short: true, scale: 1 });
		const then = fit(375, true);
		expect(then.short).toBe(true);
		expect(then.scale).toBeCloseTo(247 / 257);
	});

	it("never goes back to the whole words, nor under the least size", () => {
		expect(fit(430, true)).toEqual({ short: true, scale: 1 });
		expect(
			titleFit({ room: 100, title: 257, button: 80, short: true }),
		).toEqual({ short: true, scale: 0.6 });
	});
});
