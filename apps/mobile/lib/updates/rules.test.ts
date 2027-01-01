import { describe, expect, it } from "vitest";
import {
	AWAY_MS,
	LOOK_EVERY_MS,
	type Moment,
	mayTake,
	readTaken,
	tabPath,
} from "./rules";

const back: Moment = {
	ready: "u2",
	taken: null,
	awayMs: AWAY_MS,
	path: "/feed",
	busy: false,
};

describe("mayTake", () => {
	it("takes an update when a tab is come back to after a while", () => {
		expect(mayTake(back)).toBe(true);
		expect(mayTake({ ...back, path: "/messages", taken: "u1" })).toBe(true);
	});

	it("waits after a short look elsewhere", () => {
		expect(mayTake({ ...back, awayMs: AWAY_MS - 1 })).toBe(false);
	});

	it("takes one as the app starts, on the tab it opens on", () => {
		const start = { ...back, awayMs: Number.POSITIVE_INFINITY };
		expect(mayTake(start)).toBe(true);
		expect(mayTake({ ...start, path: "/search" })).toBe(true);
		expect(mayTake({ ...start, path: "/community/vickery" })).toBe(false);
		expect(mayTake({ ...start, taken: "u2" })).toBe(false);
	});

	it("waits while a page is over the tabs", () => {
		for (const path of [
			"/ask",
			"/auth",
			"/messages/t1",
			"/agent/picks/send",
			"/community/vickery",
			"/",
		])
			expect(mayTake({ ...back, path })).toBe(false);
	});

	it("waits for an upload or a video on its way", () => {
		expect(mayTake({ ...back, busy: true })).toBe(false);
	});

	it("does nothing with no update, and never starts over twice for one", () => {
		expect(mayTake({ ...back, ready: null })).toBe(false);
		expect(mayTake({ ...back, taken: "u2" })).toBe(false);
	});
});

it("looks for the next one at every return long enough to take one", () => {
	expect(LOOK_EVERY_MS).toBeLessThanOrEqual(AWAY_MS);
});

describe("readTaken", () => {
	it("reads what was kept", () => {
		expect(readTaken('{"id":"u2","tab":"/search"}')).toEqual({
			id: "u2",
			tab: "/search",
		});
	});

	it("is nothing for what is not one", () => {
		for (const raw of [
			null,
			"",
			"{",
			"null",
			'{"id":"u2"}',
			'{"id":"u2","tab":"/auth"}',
		])
			expect(readTaken(raw)).toBeNull();
	});
});

it("knows a tab from a page", () => {
	expect(tabPath("/you")).toBe("/you");
	expect(tabPath("/agent/new")).toBeNull();
});
