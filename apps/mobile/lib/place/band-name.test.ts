import { describe, expect, it } from "vitest";
import { BAND_NAME_MIN, BAND_NAME_SIZE, bandNameFit } from "./band-name";

describe("bandNameFit — a place's name on its band", () => {
	it("keeps its own size when it fits the line", () => {
		expect(bandNameFit(180, 339)).toEqual({
			size: BAND_NAME_SIZE,
			wrap: false,
		});
		expect(bandNameFit(339, 339)).toEqual({
			size: BAND_NAME_SIZE,
			wrap: false,
		});
	});

	it("gets smaller to stay on one line", () => {
		// 32 × 339 / 370 = 29.3 → 29, and 370 × 29 / 32 = 335 fits.
		expect(bandNameFit(370, 339)).toEqual({ size: 29, wrap: false });
	});

	it("takes two lines at the smallest only when no size allowed fits one", () => {
		// Fits exactly at 26: one line.
		expect(bandNameFit(417, 339)).toEqual({ size: BAND_NAME_MIN, wrap: false });
		// Millwater Crossing at Hamilton Mill: two lines.
		expect(bandNameFit(560, 339)).toEqual({ size: BAND_NAME_MIN, wrap: true });
	});
});
