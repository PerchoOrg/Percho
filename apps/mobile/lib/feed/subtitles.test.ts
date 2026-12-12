import { subtitleAt } from "@percho/shared/subtitles";
import { describe, expect, it } from "vitest";
import { parseSubtitles } from "./subtitles";

describe("parseSubtitles", () => {
	it("keeps the phrases in film order", () => {
		const subs = parseSubtitles([
			{ from: 0.2, to: 0.4, text: "around a brick clubhouse," },
			{ from: 0, to: 0.2, text: "Waterhaven anchors daily life" },
		]);
		expect(subs.map((s) => s.text)).toEqual([
			"Waterhaven anchors daily life",
			"around a brick clubhouse,",
		]);
	});

	it("leaves out a bad phrase and keeps the rest", () => {
		const subs = parseSubtitles([
			{ from: 0.3, to: 0.2, text: "backwards" },
			{ from: 0.1, to: 1.2, text: "past the end" },
			{ from: 0.1, to: 0.2 },
			"words",
			{ from: 0.5, to: 0.6, text: " Kept. " },
		]);
		expect(subs).toEqual([{ from: 0.5, to: 0.6, text: "Kept." }]);
	});

	it("is empty for anything that is not a list", () => {
		expect(parseSubtitles(undefined)).toEqual([]);
		expect(parseSubtitles({ from: 0, to: 1, text: "x" })).toEqual([]);
	});

	it("shows nothing between two lines", () => {
		const subs = parseSubtitles([
			{ from: 0, to: 0.2, text: "One." },
			{ from: 0.4, to: 0.6, text: "Two." },
		]);
		expect(subtitleAt(subs, 0.1)?.text).toBe("One.");
		expect(subtitleAt(subs, 0.3)).toBeNull();
		expect(subtitleAt(subs, 0.4)?.text).toBe("Two.");
		expect(subtitleAt(subs, 0.6)).toBeNull();
	});
});
