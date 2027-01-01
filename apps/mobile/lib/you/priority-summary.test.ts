import { defaultWeights } from "@percho/shared/priorities";
import { describe, expect, it } from "vitest";
import { NOTHING_HIGH, prioritySummary } from "./priority-summary";

describe("prioritySummary", () => {
	it("names what is on the two highest steps, highest first", () => {
		expect(
			prioritySummary({ ...defaultWeights(), safety: 2, schools: 3, cost: 2 }),
		).toBe("Schools, Safety, Cost");
	});

	it("keeps the pages' order among priorities on the same step", () => {
		expect(
			prioritySummary({ ...defaultWeights(), cost: 3, commute: 3, safety: 3 }),
		).toBe("Safety, Convenience, Cost");
	});

	it("says so when nothing is that high", () => {
		expect(prioritySummary(defaultWeights())).toBe(NOTHING_HIGH);
		expect(prioritySummary({ ...defaultWeights(), cost: 0 })).toBe(
			NOTHING_HIGH,
		);
	});

	it("leaves out a key the buyer cannot state", () => {
		expect(prioritySummary({ ...defaultWeights(), community: 3 })).toBe(
			NOTHING_HIGH,
		);
	});
});
