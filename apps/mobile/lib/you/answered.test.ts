import { describe, expect, it } from "vitest";
import { answeredLabels } from "./answered";

describe("answeredLabels", () => {
	it("reads each place question as the door chosen, budget with its figure", () => {
		expect(
			answeredLabels([
				{ axis: "budget", cardId: "to-budget", chose: "right", value: 900_000 },
				{ axis: "density", cardId: "to-quiet-vs-walkable", chose: "left" },
				{ axis: "club", cardId: "to-club", chose: "right" },
			]),
		).toEqual(["Around $900K", "A quiet street", "No club, lower dues"]);
	});

	it("leaves out the questions about the inside of a house", () => {
		expect(
			answeredLabels([{ axis: "year", cardId: "to-era", chose: "left" }]),
		).toEqual([]);
		expect(answeredLabels(undefined)).toEqual([]);
	});
});
