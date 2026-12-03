import { describe, expect, it } from "vitest";
import { changesLine } from "./film-recut";

describe("changesLine", () => {
	it("says what a re-cut would do", () => {
		expect(changesLine({ deleted: 2, reframed: 3 })).toBe(
			"2 to remove, 3 to re-frame",
		);
		expect(changesLine({ deleted: 1, reframed: 0 })).toBe("1 to remove");
		expect(changesLine({ deleted: 0, reframed: 4 })).toBe("4 to re-frame");
	});

	it("says so when nothing is waiting", () => {
		expect(changesLine({ deleted: 0, reframed: 0 })).toBe("Nothing waiting");
	});
});
