import { describe, expect, it, vi } from "vitest";
import { frontFilm } from "./front-film";

describe("the film in front loads alone", () => {
	const first = {};
	const second = {};

	it("is not starting until a film says so", () => {
		expect(frontFilm.starting()).toBe(false);
	});

	it("is starting from a cold film's start until it settles", () => {
		frontFilm.start(first);
		expect(frontFilm.starting()).toBe(true);
		frontFilm.settle(first);
		expect(frontFilm.starting()).toBe(false);
	});

	it("is not settled by a film that is not the one starting", () => {
		frontFilm.start(first);
		frontFilm.start(second);
		frontFilm.settle(first);
		expect(frontFilm.starting()).toBe(true);
		frontFilm.settle(second);
		expect(frontFilm.starting()).toBe(false);
	});

	it("tells listeners once per change, and not after they leave", () => {
		const listener = vi.fn();
		const leave = frontFilm.subscribe(listener);
		frontFilm.start(first);
		frontFilm.start(first);
		expect(listener).toHaveBeenCalledTimes(1);
		frontFilm.settle(first);
		frontFilm.settle(first);
		expect(listener).toHaveBeenCalledTimes(2);
		leave();
		frontFilm.start(first);
		expect(listener).toHaveBeenCalledTimes(2);
		frontFilm.settle(first);
	});
});
