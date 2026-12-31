import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useLangStore } from "../state/lang";
import { askFilmWords, forgetFilmWords } from "./use-film-words";

const UID = "a976813a113f0233156c57d503fbfe25";
const words = { segments: [], subtitles: [], frameCredits: [] };
const answers = (...list: (Response | Error)[]) => {
	const fetched = vi.fn(async (_url: string) => {
		const next = list.shift();
		if (!next || next instanceof Error) throw next ?? new Error("offline");
		return next;
	});
	vi.stubGlobal("fetch", fetched);
	return fetched;
};
const ok = () => new Response(JSON.stringify(words));

describe("a film's words", () => {
	beforeEach(() => {
		vi.useFakeTimers();
		forgetFilmWords();
	});
	afterEach(() => {
		vi.useRealTimers();
		vi.unstubAllGlobals();
		useLangStore.setState({ chosen: null, lang: "en" });
	});

	it("are asked for once a launch, by the film's id", async () => {
		const fetched = answers(ok(), ok());
		await Promise.all([askFilmWords(UID), askFilmWords(UID)]);
		await askFilmWords(UID);
		expect(fetched).toHaveBeenCalledTimes(1);
		expect(fetched.mock.calls[0]?.[0]).toMatch(
			new RegExp(`/api/mobile/film/${UID}$`),
		);
	});

	it("are asked for again in another language", async () => {
		const fetched = answers(ok(), ok());
		await askFilmWords(UID);
		useLangStore.setState({ lang: "ko" });
		await askFilmWords(UID);
		expect(fetched.mock.calls[1]?.[0]).toMatch(
			new RegExp(`/film/${UID}\\?lang=ko$`),
		);
	});

	it("are tried again after a failure, while the film plays", async () => {
		const fetched = answers(
			new Error("cut off"),
			new Response("{}", { status: 500 }),
			ok(),
		);
		const asked = askFilmWords(UID);
		await vi.advanceTimersByTimeAsync(4_100);
		await asked;
		expect(fetched).toHaveBeenCalledTimes(3);
	});

	it("are given up on after four tries, and asked for afresh by the next card", async () => {
		const fetched = answers();
		const asked = askFilmWords(UID);
		await vi.advanceTimersByTimeAsync(60_000);
		await asked;
		expect(fetched).toHaveBeenCalledTimes(4);
		const later = answers(ok());
		await askFilmWords(UID);
		expect(later).toHaveBeenCalledTimes(1);
	});

	it("are not asked for twice of a film that is gone", async () => {
		const fetched = answers(new Response("{}", { status: 404 }));
		await askFilmWords(UID);
		expect(fetched).toHaveBeenCalledTimes(1);
	});
});
