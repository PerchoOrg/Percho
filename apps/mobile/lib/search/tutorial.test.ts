import { describe, expect, it } from "vitest";
import { searchTutorialSteps } from "./tutorial";

const box = { x: 0, y: 0, width: 10, height: 10 };

describe("searchTutorialSteps", () => {
	it("is three steps: the slots and kinds, a place, the box and the map", () => {
		expect(
			searchTutorialSteps({
				slots: box,
				kinds: box,
				tile: box,
				box,
				switch: box,
			}).map((s) => s.targets),
		).toEqual([["slots", "kinds"], ["tile"], ["box", "switch"]]);
	});

	it("leaves out a step, or a control, that is not on the page", () => {
		expect(
			searchTutorialSteps({ slots: box, box }).map((s) => s.targets),
		).toEqual([["slots"], ["box"]]);
	});
});
