import { describe, expect, it } from "vitest";
import { isTabTarget, tutorialSteps } from "./tutorial";

describe("tutorialSteps", () => {
	it("starts with the swipe, covers both verdicts and Explore, then the tabs", () => {
		expect(tutorialSteps().map((s) => s.target)).toEqual([
			"none",
			"heart",
			"dislike",
			"explore",
			"you",
			"search",
		]);
	});

	it("adds the way inside only for a card that has one, in its own word", () => {
		const steps = tutorialSteps("Communities");
		const deck = steps.find((s) => s.target === "deck");
		expect(deck?.body).toContain("Communities");
		expect(steps.map((s) => s.target).indexOf("deck")).toBe(4);
		expect(tutorialSteps().some((s) => s.target === "deck")).toBe(false);
	});

	it("names each step once, so its dot has its own key", () => {
		const targets = tutorialSteps("Community").map((s) => s.target);
		expect(new Set(targets).size).toBe(targets.length);
	});

	it("tells the tab steps from the card's", () => {
		expect(
			tutorialSteps("Community")
				.filter((s) => isTabTarget(s.target))
				.map((s) => s.target),
		).toEqual(["you", "search"]);
	});
});
