import { describe, expect, it } from "vitest";
import { androidFilmBuffer } from "./buffer";

describe("androidFilmBuffer", () => {
	it("gives a waiting film less than the film on show", () => {
		const top = androidFilmBuffer(true);
		const waiting = androidFilmBuffer(false);
		expect(waiting.maxBufferBytes ?? 0).toBeLessThan(top.maxBufferBytes ?? 0);
		expect(waiting.preferredForwardBufferDuration ?? 0).toBeLessThan(
			top.preferredForwardBufferDuration ?? 0,
		);
	});

	it("always sets a ceiling in bytes, so no player decides for itself", () => {
		for (const isTop of [true, false]) {
			expect(androidFilmBuffer(isTop).maxBufferBytes ?? 0).toBeGreaterThan(0);
		}
	});

	it("keeps five waiting films and one on show well under a 192 MB heap", () => {
		const total =
			(androidFilmBuffer(true).maxBufferBytes ?? 0) +
			5 * (androidFilmBuffer(false).maxBufferBytes ?? 0);
		expect(total).toBeLessThan(48 * 1024 * 1024);
	});
});
