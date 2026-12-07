import { describe, expect, it } from "vitest";
import { HISTORY_MAX, withSearch } from "./history";

describe("withSearch", () => {
	it("puts the newest first, and says a search once", () => {
		expect(withSearch(["Suwanee", "30024"], "Windermere")).toEqual([
			"Windermere",
			"Suwanee",
			"30024",
		]);
		// Asked again, however it is typed, it moves to the head.
		expect(withSearch(["Suwanee", "30024"], "  30024 ")).toEqual([
			"30024",
			"Suwanee",
		]);
		expect(withSearch(["Lambert High"], "lambert   high")).toEqual([
			"lambert high",
		]);
	});

	it("keeps nothing too short to have been a search", () => {
		expect(withSearch(["Suwanee"], "s")).toEqual(["Suwanee"]);
		expect(withSearch(["Suwanee"], "   ")).toEqual(["Suwanee"]);
	});

	it("keeps only the latest few", () => {
		let list: string[] = [];
		for (let i = 0; i < HISTORY_MAX + 3; i++)
			list = withSearch(list, `place ${i}`);
		expect(list).toHaveLength(HISTORY_MAX);
		expect(list[0]).toBe(`place ${HISTORY_MAX + 2}`);
	});
});
