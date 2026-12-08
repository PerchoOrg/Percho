import { describe, expect, it } from "vitest";
import { scrimPath, tutorialSteps, union } from "./tutorial";

describe("tutorialSteps", () => {
	it("is four steps: the swipe, yes or no, find out more, the tabs", () => {
		expect(tutorialSteps().map((s) => s.target)).toEqual([
			"none",
			"verdicts",
			"actions",
			"tabs",
		]);
	});

	it("names the button over Explore in its own word when the card has one", () => {
		expect(tutorialSteps("Homes")[2]?.body).toContain(
			"Homes: what’s for sale inside",
		);
		expect(tutorialSteps("Community")[2]?.body).toContain(
			"Community: the communities inside",
		);
		expect(tutorialSteps()[2]?.body).not.toContain(":");
	});

	it("names each step once, so its dot has its own key", () => {
		const targets = tutorialSteps("Homes").map((s) => s.target);
		expect(new Set(targets).size).toBe(targets.length);
	});
});

describe("union", () => {
	it("holds both boxes", () => {
		expect(
			union(
				{ x: 10, y: 20, width: 30, height: 10 },
				{ x: 50, y: 0, width: 10, height: 50 },
			),
		).toEqual({ x: 10, y: 0, width: 50, height: 50 });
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
