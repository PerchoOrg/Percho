import { describe, expect, it } from "vitest";
import { deckWords, grow, scrimPath, tipForFilm, union } from "./tutorial";

describe("the page's boxes", () => {
	it("holds both boxes in their union", () => {
		expect(
			union(
				{ x: 10, y: 20, width: 30, height: 10 },
				{ x: 50, y: 0, width: 10, height: 50 },
			),
		).toEqual({ x: 10, y: 0, width: 50, height: 50 });
	});

	it("grows a box the same on every side", () => {
		expect(grow({ x: 10, y: 10, width: 20, height: 20 }, 8)).toEqual({
			x: 2,
			y: 2,
			width: 36,
			height: 36,
		});
	});
});

describe("scrimPath", () => {
	it("is the page alone with no hole", () => {
		expect(scrimPath(100, 200, [])).toBe("M0 0H100V200H0Z");
	});

	it("adds one closed rounded box per hole", () => {
		const d = scrimPath(100, 200, [
			{ x: 10, y: 10, width: 40, height: 40 },
			{ x: 10, y: 100, width: 80, height: 30 },
		]);
		expect(d.match(/Z/g)).toHaveLength(3);
		expect(d).toContain("M28 10H32A18 18 0 0 1 50 28");
		// A hole lower than twice the radius is rounded by half its height.
		expect(d).toContain("M25 100H75A15 15 0 0 1 90 115");
	});
});

describe("deckWords", () => {
	it("says what the button over Explore opens", () => {
		expect(deckWords("Homes")).toBe("Homes for sale here");
		expect(deckWords("Community")).toBe("The communities here");
	});
});

describe("tipForFilm", () => {
	it("owes nothing on the first two films", () => {
		expect(tipForFilm(1, [])).toBeNull();
		expect(tipForFilm(2, [])).toBeNull();
	});

	it("brings the heart on the third film, Explore from the fifth", () => {
		expect(tipForFilm(3, [])).toBe("heart");
		expect(tipForFilm(4, ["heart"])).toBeNull();
		expect(tipForFilm(5, ["heart"])).toBe("explore");
		expect(tipForFilm(9, ["heart"])).toBe("explore");
	});

	it("does not bring a tip already seen", () => {
		expect(tipForFilm(6, ["heart", "explore"])).toBeNull();
	});
});
