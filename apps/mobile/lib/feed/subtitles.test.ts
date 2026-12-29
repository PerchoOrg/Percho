import { subtitleAt } from "@percho/shared/subtitles";
import { describe, expect, it } from "vitest";
import { laidSubtitles, parseSubtitles, subtitleEm } from "./subtitles";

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

describe("laidSubtitles", () => {
	// Flowery Branch as the worker cut it: 246 pt of a 390 pt phone's card.
	const cut = parseSubtitles([
		{ from: 0, to: 0.02, text: "Flowery Branch", starts: true },
		{ from: 0.02, to: 0.04, text: "ranked 22nd statewide" },
		{ from: 0.04, to: 0.06, text: "Older homes surround", starts: true },
		{ from: 0.06, to: 0.07, text: "Main Street" },
	]);

	it("fills this phone's line and never runs two sentences together", () => {
		// 307 pt: what a 428 pt phone has beside the buttons.
		expect(laidSubtitles(cut, cut, 307 / 15)).toEqual([
			{ from: 0, to: 0.04, text: "Flowery Branch ranked 22nd statewide" },
			{ from: 0.04, to: 0.07, text: "Older homes surround Main Street" },
		]);
		for (const line of laidSubtitles(cut, cut, 200 / 15)) {
			expect(subtitleEm(line.text)).toBeLessThanOrEqual((200 / 15) * 1.08);
		}
	});

	it("fills a line sooner than keep a name whole", () => {
		// His capture of 2026-12-29: "You can walk to Publix from", a third empty.
		const publix = parseSubtitles([
			{ from: 0, to: 0.02, text: "You can walk to Publix", starts: true },
			{ from: 0.02, to: 0.05, text: "from Mirror Lake Villa Rica" },
		]);
		expect(laidSubtitles(publix, publix, 307 / 15).map((l) => l.text)).toEqual([
			"You can walk to Publix from Mirror Lake",
			"Villa Rica",
		]);
	});

	it("takes one more word where it nearly fits", () => {
		// Bothell's opening, "…downtown block" and a fifth of the line empty.
		const bothell = parseSubtitles([
			{ from: 0, to: 0.02, text: "Bothell keeps one downtown", starts: true },
			{ from: 0.02, to: 0.04, text: "block car-free for shopping" },
			{ from: 0.04, to: 0.05, text: "and dining" },
		]);
		expect(
			laidSubtitles(bothell, bothell, 307 / 15).map((l) => l.text),
		).toEqual([
			"Bothell keeps one downtown block car-free",
			"for shopping and dining",
		]);
	});

	it("draws a sentence a little smaller sooner than leave its last word over", () => {
		const text = "Older homes surround Main Street";
		const one = parseSubtitles([{ from: 0, to: 0.1, text, starts: true }]);
		const wide = subtitleEm(text);
		expect(laidSubtitles(one, one, wide / 1.07)).toHaveLength(1);
		expect(laidSubtitles(one, one, wide / 1.1)).toHaveLength(2);
	});

	it("shows the script's commas inside a line and not at its end", () => {
		const list = parseSubtitles([
			{
				from: 0,
				to: 0.1,
				text: "You can swim here",
				punctuated: "You can swim here,",
				starts: true,
			},
			{ from: 0.1, to: 0.2, text: "pickleball and tennis nearby" },
		]);
		expect(laidSubtitles(list, list, 40).map((l) => l.text)).toEqual([
			"You can swim here, pickleball and tennis nearby",
		]);
		expect(laidSubtitles(list, list, 13).map((l) => l.text)).toEqual([
			"You can swim here",
			"pickleball and tennis nearby",
		]);
	});

	it("starts a translated line's sentence where the English one starts", () => {
		const zh = [
			{ from: 0, to: 0.04, text: "Flowery Branch 排在全州第22位" },
			{ from: 0.04, to: 0.06, text: "主街周围" },
			{ from: 0.06, to: 0.07, text: "是老房子" },
		];
		expect(laidSubtitles(zh, cut, 307 / 15).map((l) => l.text)).toEqual([
			"Flowery Branch 排在全州第22位",
			"主街周围 是老房子",
		]);
	});

	it("leaves a film that does not say where its sentences start", () => {
		const old = parseSubtitles([{ from: 0, to: 0.1, text: "As it was" }]);
		expect(laidSubtitles(old, old, 5)).toBe(old);
	});
});
