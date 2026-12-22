import { describe, expect, it } from "vitest";
import { agentTutorialSteps } from "./tutorial";

describe("agentTutorialSteps", () => {
	it("walks the tab in its order, one control a step", () => {
		const all = new Set(["send", "look", "picks", "spot"] as const);
		expect(agentTutorialSteps(all).map((s) => s.target)).toEqual([
			"send",
			"look",
			"picks",
			"spot",
		]);
	});

	it("leaves out a control that is not on the page", () => {
		const steps = agentTutorialSteps(new Set(["send", "look", "picks"]));
		expect(steps.map((s) => s.target)).toEqual(["send", "look", "picks"]);
	});
});
