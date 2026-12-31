import { describe, expect, it } from "vitest";
import { parseFilmWords } from "./film-words";

describe("parseFilmWords", () => {
	it("reads what is drawn over a film, and the same in the buyer's language", () => {
		expect(
			parseFilmWords({
				segments: [
					{ name: "The gate", endFraction: 0.4, distance: "0 mi" },
					{ name: "The lake", endFraction: 1 },
				],
				subtitles: [{ from: 0, to: 0.1, text: "Past the gate" }],
				frameCredits: [{ from: 0.4, to: 0.5, text: "Ann" }],
				inLang: {
					lang: "zh",
					subtitles: [{ from: 0, to: 0.1, text: "穿过大门" }],
				},
			}),
		).toEqual({
			segments: [
				{ name: "The gate", endFraction: 0.4, distance: "0 mi" },
				{ name: "The lake", endFraction: 1 },
			],
			subtitles: [{ from: 0, to: 0.1, text: "Past the gate" }],
			said: [{ from: 0, to: 0.1, text: "穿过大门" }],
			credits: [{ from: 0.4, to: 0.5, text: "Ann" }],
		});
	});

	it("has nothing said where the film is not in that language yet", () => {
		const film = { segments: [], subtitles: [], frameCredits: [] };
		expect(parseFilmWords({ ...film, inLang: { lang: "zh" } })?.said).toEqual(
			[],
		);
		expect(parseFilmWords(film)?.said).toEqual([]);
	});

	it("is null for an answer that is not one", () => {
		expect(parseFilmWords({ error: "unavailable" })).toBeNull();
		expect(parseFilmWords(null)).toBeNull();
	});
});
