import { describe, expect, it } from "vitest";
import { searchTutorialSteps } from "./tutorial";

const box = { x: 0, y: 0, width: 10, height: 10 };

describe("searchTutorialSteps", () => {
	it("goes down the page: the slots, the kinds, a place, the box, the map", () => {
		expect(
			searchTutorialSteps({
				slots: box,
				kinds: box,
				tile: box,
				box,
				switch: box,
			}).map((s) => s.target),
		).toEqual(["slots", "kinds", "tile", "box", "switch"]);
	});

	it("leaves out a step whose control is not on the page", () => {
		expect(
			searchTutorialSteps({ slots: box, kinds: box, box, switch: box }).map(
				(s) => s.target,
			),
		).toEqual(["slots", "kinds", "box", "switch"]);
	});
});
