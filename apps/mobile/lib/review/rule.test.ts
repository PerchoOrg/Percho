import { describe, expect, it } from "vitest";
import {
	ASK_AGAIN_MS,
	NEVER_ASKED,
	type ReviewAsk,
	afterFilm,
	watchedThrough,
} from "./rule";

const DAY = 86_400_000;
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
	it("does not ask on the first day, however many films", () => {
		const { asked, state } = watch(
			Array.from({ length: 12 }, (_, i) => START + i),
		);
		expect(asked).toEqual([]);
		expect(state).toMatchObject({ days: ["2026-12-23"], films: 12 });
	});

	it("does not ask on the third day with fewer than five films", () => {
		expect(watch([START, START + DAY, START + 2 * DAY]).asked).toEqual([]);
	});

	it("asks once, at the film that makes it the third day and the fifth film", () => {
		const times = [
			START,
			START + 1,
			START + DAY,
			START + 2 * DAY,
			START + 2 * DAY + 1,
			START + 2 * DAY + 2,
		];
		const { asked, state } = watch(times);
		expect(asked).toEqual([START + 2 * DAY + 1]);
		expect(state.askedAt).toBe(START + 2 * DAY + 1);
	});

	it("asks again only after four months", () => {
		const asked: ReviewAsk = {
			days: ["2026-12-21", "2026-12-22", "2026-12-23"],
			films: 9,
			askedAt: START,
		};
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
