import { describe, expect, it } from "vitest";
import { flipAnswer, removeAnswer } from "../feed/signals";
import { EMPTY_SIGNALS } from "../feed/signals";
import { answeredRows } from "./answered";

const ANSWERS = [
	{
		axis: "budget",
		cardId: "to-budget",
		chose: "right" as const,
		value: 900_000,
		otherValue: 525_000,
	},
	{
		axis: "side-of-town",
		cardId: "to-side",
		chose: "left" as const,
		pick: "GA-400",
		pass: "I-85",
	},
	{ axis: "density", cardId: "to-quiet-vs-walkable", chose: "left" as const },
];

describe("answeredRows", () => {
	it("reads each place question as the door chosen, with the door it can be turned to", () => {
		expect(answeredRows(ANSWERS)).toEqual([
			{
				cardId: "to-budget",
				prompt: "Where does your budget sit?",
				label: "Around $900K",
				other: "Around $525K",
			},
			{
				cardId: "to-side",
				prompt: "Which side of town?",
				label: "Up GA-400",
				other: "Up I-85",
			},
			{
				cardId: "to-quiet-vs-walkable",
				prompt: "Quiet, or in the middle of it?",
				label: "A quiet street",
				other: "Walk to everything",
			},
		]);
	});

	it("offers no other door for a budget whose second figure was never kept", () => {
		expect(
			answeredRows([
				{ axis: "budget", cardId: "to-budget", chose: "right", value: 900_000 },
			]),
		).toEqual([
			{
				cardId: "to-budget",
				prompt: "Where does your budget sit?",
				label: "Around $900K",
			},
		]);
	});

	it("leaves out the questions about the inside of a house", () => {
		expect(
			answeredRows([{ axis: "year", cardId: "to-era", chose: "left" }]),
		).toEqual([]);
		expect(answeredRows(undefined)).toEqual([]);
	});
});

describe("changing an answer", () => {
	const signals = {
		...EMPTY_SIGNALS,
		answers: ANSWERS,
		questionSkips: { "to-side": 1, "to-club": 2 },
	};

	it("turns an answer to its other door, figure and highway with it", () => {
		const turned = flipAnswer(
			flipAnswer(signals, "to-budget", 5),
			"to-side",
			6,
		);
		expect(answeredRows(turned.answers).map((r) => [r.label, r.other])).toEqual(
			[
				["Around $525K", "Around $900K"],
				["Up I-85", "Up GA-400"],
				["A quiet street", "Walk to everything"],
			],
		);
		expect(turned.answers?.[0]).toMatchObject({ chose: "left", at: 5 });
		expect(turned.answers?.[1]).toMatchObject({
			chose: "right",
			pick: "I-85",
			pass: "GA-400",
		});
	});

	it("takes an answer back, and lets the question be asked again", () => {
		const taken = removeAnswer(signals, "to-side");
		expect(taken.answers?.map((a) => a.cardId)).toEqual([
			"to-budget",
			"to-quiet-vs-walkable",
		]);
		expect(taken.questionSkips).toEqual({ "to-club": 2 });
	});
});
