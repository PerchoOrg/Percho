import { describe, expect, it } from "vitest";
import { agentTutorialSteps } from "./tutorial";

describe("agentTutorialSteps", () => {
	it("walks the tab in its order, one control a step", () => {
		const all = new Set(["clients", "new", "made"] as const);
		expect(agentTutorialSteps(all).map((s) => s.target)).toEqual([
			"new",
			"made",
			"clients",
		]);
	});

	it("leaves out a control that is not on the page", () => {
		const steps = agentTutorialSteps(new Set(["new", "clients"]));
		expect(steps.map((s) => s.target)).toEqual(["new", "clients"]);
	});
});
