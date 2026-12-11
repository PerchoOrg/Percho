import { describe, expect, it } from "vitest";
import {
	DEFAULT_COLLAPSE_AT,
	PAGE_BAR_ROW,
	PAGE_DISC,
	PAGE_DISC_SLOP,
	collapseThreshold,
	isCollapsed,
} from "./page-bar";

describe("page bar", () => {
	it("gives a disc a 44 × 44 hit area", () => {
		expect(PAGE_DISC + 2 * PAGE_DISC_SLOP).toBe(PAGE_BAR_ROW);
		expect(PAGE_BAR_ROW).toBeGreaterThanOrEqual(44);
	});

	it("collapses at the large title's foot", () => {
		expect(collapseThreshold({ y: 0, height: 54 })).toBe(54);
		// A title under other content collapses once IT has gone under the bar.
		expect(collapseThreshold({ y: 120, height: 54 })).toBe(174);
	});

	it("never asks for a negative scroll", () => {
		expect(collapseThreshold({ y: -10, height: 4 })).toBe(0);
	});

	it("shows the small title only once the large one has scrolled away", () => {
		const at = collapseThreshold({ y: 0, height: 54 });
		expect(isCollapsed(0, at)).toBe(false);
		expect(isCollapsed(53.5, at)).toBe(false);
		expect(isCollapsed(54, at)).toBe(true);
		expect(isCollapsed(400, at)).toBe(true);
	});

	it("stays open on an overscroll bounce", () => {
		expect(isCollapsed(-60, DEFAULT_COLLAPSE_AT)).toBe(false);
	});

	it("does not collapse with no title to measure", () => {
		expect(isCollapsed(10, 0)).toBe(false);
	});
});
