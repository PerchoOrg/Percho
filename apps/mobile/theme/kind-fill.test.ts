import { describe, expect, it } from "vitest";
import { KIND_WORD } from "../lib/place/lines";
import { colors, kindFill, kindLine } from "./tokens";

/** WCAG relative luminance of a `#RRGGBB`. */
function luminance(hex: string): number {
	const [r = 0, g = 0, b = 0] = [1, 3, 5].map((i) => {
		const v = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
		return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

describe("the kind tag's colours (phase1652)", () => {
	it("gives each kind its own, a community the app's green", () => {
		expect(new Set(Object.values(kindFill)).size).toBe(4);
		expect(kindFill.Community).toBe(colors.accent);
		for (const word of Object.values(KIND_WORD)) {
			expect(kindFill[word]).toBeDefined();
		}
	});

	it("keeps its white word readable on each", () => {
		for (const fill of Object.values(kindFill)) {
			expect(1.05 / (luminance(fill) + 0.05)).toBeGreaterThan(7);
		}
	});

	it("draws a community's line in the map's green, which does not read as black", () => {
		expect(kindLine).toEqual({ ...kindFill, Community: colors.pos });
		const ink = luminance(colors.ink) + 0.05;
		for (const line of Object.values(kindLine)) {
			expect((luminance(line) + 0.05) / ink).toBeGreaterThan(1.7);
			expect(1.05 / (luminance(line) + 0.05)).toBeGreaterThan(4.5);
		}
	});
});
