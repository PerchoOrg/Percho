import { describe, expect, it } from "vitest";
import {
	LOOKS,
	type LookName,
	type NameSide,
	UP,
	anchorOf,
	lookOf,
	nameAt,
	pastPad,
} from "./map-looks";

const looks = Object.keys(LOOKS) as LookName[];
const sides: NameSide[] = ["below", "right", "left", "above"];
const each = looks.flatMap((look) =>
	sides.map((side) => [look, side] as const),
);

describe("a place's look", () => {
	it("says the level by its size and a film by its shape", () => {
		expect(lookOf("city", true)).toBe("city");
		expect(lookOf("area", false)).toBe("basicArea");
		for (const film of [true, false]) {
			const [area, city, community] = (
				["area", "city", "community"] as const
			).map((level) => LOOKS[lookOf(level, film)]);
			if (!area || !city || !community) throw new Error("no look");
			expect(area.r).toBeGreaterThanOrEqual(city.r);
			expect(city.r).toBeGreaterThan(community.r);
			expect(city.size).toBeGreaterThan(community.size);
		}
		// Nothing on a page is set under 12.
		for (const look of looks) {
			expect(LOOKS[look].size).toBeGreaterThanOrEqual(12);
		}
	});
});

describe("the mark whose card is up", () => {
	it("is larger and stays inside its pad", () => {
		for (const [look, { r, pad }] of Object.entries(LOOKS)) {
			if (look === "count") continue;
			expect(r + UP.more + UP.rim).toBeLessThanOrEqual(pad / 2);
		}
	});
});

describe("a mark's box, which Android draws as one picture", () => {
	it.each(each)("holds the whole name of %s, %s", (look, side) => {
		const { pad } = LOOKS[look];
		const past = pastPad(look, side);
		const at = nameAt(look, side);
		const left = at.left ?? pad - (at.right ?? 0) - at.width;
		const top = at.top ?? pad - (at.bottom ?? 0) - at.height;
		expect(left).toBeGreaterThanOrEqual(-past.paddingLeft);
		expect(top).toBeGreaterThanOrEqual(-past.paddingTop);
		expect(left + at.width).toBeLessThanOrEqual(pad + past.paddingRight);
		expect(top + at.height).toBeLessThanOrEqual(pad + past.paddingBottom);
	});

	it.each(each)("stands on its place by the middle of %s, %s", (look, side) => {
		const { pad } = LOOKS[look];
		const past = pastPad(look, side);
		const { x, y } = anchorOf(look, side);
		const w = past.paddingLeft + pad + past.paddingRight;
		const h = past.paddingTop + pad + past.paddingBottom;
		expect(x * w).toBeCloseTo(past.paddingLeft + pad / 2);
		expect(y * h).toBeCloseTo(past.paddingTop + pad / 2);
	});
});
