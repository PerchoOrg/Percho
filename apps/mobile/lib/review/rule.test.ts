import { describe, expect, it } from "vitest";
import {
	ASK_AGAIN_MS,
	NEVER_ASKED,
	type ReviewAsk,
	afterFilm,
	watchedThrough,
} from "./rule";

const START = Date.parse("2026-12-23T15:00:00Z");

/** Films watched through at these times, one after another. */
function watch(times: number[], from: ReviewAsk = NEVER_ASKED) {
	let state = from;
	const asked: number[] = [];
	for (const at of times) {
		const { next, ask } = afterFilm(state, at);
		if (ask) asked.push(at);
		state = next;
	}
	return { state, asked };
}

describe("afterFilm", () => {
	it("does not ask at the first two films", () => {
		expect(watch([START, START + 1]).asked).toEqual([]);
	});

	it("asks once, at the third film, the same day or not", () => {
		const { asked, state } = watch([START, START + 1, START + 2, START + 3]);
		expect(asked).toEqual([START + 2]);
		expect(state).toEqual({ films: 4, askedAt: START + 2 });
	});

	it("asks again only after four months", () => {
		const asked: ReviewAsk = { films: 9, askedAt: START };
		expect(afterFilm(asked, START + ASK_AGAIN_MS - 1).ask).toBe(false);
		expect(afterFilm(asked, START + ASK_AGAIN_MS).ask).toBe(true);
	});
});

describe("watchedThrough", () => {
	it("is nine tenths of the film, or once round", () => {
		expect(watchedThrough(44, 50, 0)).toBe(false);
		expect(watchedThrough(45, 50, 0)).toBe(true);
		expect(watchedThrough(3, 50, 1)).toBe(true);
		// A length that was never read says nothing.
		expect(watchedThrough(30, 0, 0)).toBe(false);
	});
});
