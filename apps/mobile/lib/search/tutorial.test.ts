import { describe, expect, it } from "vitest";
import { searchPageItems, searchTip } from "./tutorial";

const box = { x: 0, y: 0, width: 10, height: 10 };

describe("searchPageItems", () => {
	it("numbers down the page: the box, the slots and kinds, a place, the map", () => {
		const items = searchPageItems({
			slots: box,
			kinds: box,
			tile: box,
			box,
			switch: box,
		});
		expect(items.map((i) => [i.n, i.targets])).toEqual([
			[1, ["box"]],
			[2, ["slots", "kinds"]],
			[3, ["tile"]],
			[4, ["switch"]],
		]);
	});

	it("leaves out a line whose control is not on the page, and numbers on", () => {
		const items = searchPageItems({ slots: box, box, switch: box });
		expect(items.map((i) => [i.n, i.targets])).toEqual([
			[1, ["box"]],
			[2, ["slots"]],
			[3, ["switch"]],
		]);
	});
});

describe("searchTip", () => {
	it("points at the slots while nothing is chosen, at a place once something is", () => {
		expect(searchTip(false, [])).toBe("slots");
		expect(searchTip(true, [])).toBe("tile");
	});

	it("brings each once", () => {
		expect(searchTip(false, ["slots"])).toBeNull();
		expect(searchTip(true, ["slots", "tile"])).toBeNull();
	});
});
