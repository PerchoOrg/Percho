import { describe, expect, it } from "vitest";
import { cellWidth } from "./cell-width";

/** Android's own point sizes, and the rows a phone's sheet comes to. */
const RATIOS = [2, 2.625, 2.75, 3, 3.5];
const ROWS = [320, 343.238, 361, 375.2380981445312, 379.4285583496094, 411.5];

describe("cellWidth", () => {
	it("never adds up to more than the row", () => {
		for (const ratio of RATIOS)
			for (const row of ROWS)
				for (const columns of [1, 2, 3, 4]) {
					const cell = cellWidth(row, columns, 8, ratio);
					expect(cell * columns + 8 * (columns - 1)).toBeLessThanOrEqual(row);
				}
	});

	it("is a whole number of pixels", () => {
		for (const ratio of RATIOS)
			for (const row of ROWS) {
				const px = cellWidth(row, 3, 8, ratio) * ratio;
				expect(Math.abs(px - Math.round(px))).toBeLessThan(1e-6);
			}
	});

	it("gives up less than a pixel a cell", () => {
		for (const ratio of RATIOS)
			for (const row of ROWS)
				for (const columns of [2, 3, 4]) {
					const exact = (row - 8 * (columns - 1)) / columns;
					const lost = exact - cellWidth(row, columns, 8, ratio);
					expect(lost).toBeGreaterThanOrEqual(0);
					expect(lost).toBeLessThan(1 / ratio);
				}
	});
});
