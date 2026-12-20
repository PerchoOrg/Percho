import { describe, expect, it, vi } from "vitest";
import {
	HOLD_WAIT_MS,
	type HoldClip,
	UNDER_WAY_S,
	createSessionHold,
} from "./session-hold";

/** A hold with a fake clip and a fake clock. */
function setup(opts: { clipThrows?: boolean } = {}) {
	const clip = { play: vi.fn(), pause: vi.fn(), release: vi.fn() };
	let playing: (() => void) | null = null;
	const timers: { fn: () => void; ms: number; cancelled: boolean }[] = [];
	const makeClip = vi.fn((onPlaying: () => void): HoldClip => {
		if (opts.clipThrows) throw new Error("no clip");
		playing = onPlaying;
		return clip;
	});
	const hold = createSessionHold({
		makeClip,
		after: (fn, ms) => {
			const t = { fn, ms, cancelled: false };
			timers.push(t);
			return () => {
				t.cancelled = true;
			};
		},
	});
	const listener = vi.fn();
	hold.subscribe(listener);
	return {
		hold,
		clip,
		makeClip,
		listener,
		clipPlays: () => playing?.(),
		waitRunsOut: () => {
			for (const t of timers) if (!t.cancelled) t.fn();
		},
		timers,
	};
}

describe("the first film waits for the session to be held", () => {
	it("is not ready before any film asks", () => {
		const { hold, makeClip } = setup();
		expect(hold.ready()).toBe(false);
		expect(makeClip).not.toHaveBeenCalled();
	});

	it("starts one clip, however many films ask", () => {
		const { hold, makeClip, clip } = setup();
		hold.request();
		hold.request();
		expect(makeClip).toHaveBeenCalledTimes(1);
		expect(clip.play).toHaveBeenCalledTimes(1);
		expect(hold.ready()).toBe(false);
	});

	it("is ready once the clip plays, and says so once", () => {
		const { hold, clipPlays, listener } = setup();
		hold.request();
		clipPlays();
		clipPlays();
		expect(hold.ready()).toBe(true);
		expect(listener).toHaveBeenCalledTimes(1);
	});

	it("does not keep films waiting on a clip that never plays", () => {
		const { hold, waitRunsOut, timers, listener } = setup();
		hold.request();
		expect(timers[0]?.ms).toBe(HOLD_WAIT_MS);
		waitRunsOut();
		expect(hold.ready()).toBe(true);
		expect(listener).toHaveBeenCalledTimes(1);
	});

	it("is ready at once when the clip cannot be made", () => {
		const { hold, listener } = setup({ clipThrows: true });
		hold.request();
		expect(hold.ready()).toBe(true);
		expect(listener).toHaveBeenCalledTimes(1);
	});
});

describe("the clip goes once a film is under way", () => {
	it("keeps playing while the film is only starting", () => {
		const { hold, clip, clipPlays } = setup();
		hold.request();
		clipPlays();
		hold.playedTo(0);
		hold.playedTo(UNDER_WAY_S - 0.25);
		expect(clip.pause).not.toHaveBeenCalled();
		expect(clip.release).not.toHaveBeenCalled();
	});

	it("is stopped and released when the film is under way, and stays ready", () => {
		const { hold, clip, clipPlays, listener } = setup();
		hold.request();
		clipPlays();
		hold.playedTo(UNDER_WAY_S);
		hold.playedTo(UNDER_WAY_S + 10);
		expect(clip.pause).toHaveBeenCalledTimes(1);
		expect(clip.release).toHaveBeenCalledTimes(1);
		expect(hold.ready()).toBe(true);
		// ready did not change when it went: no second word to the films
		expect(listener).toHaveBeenCalledTimes(1);
	});

	it("is never started after a film has been under way", () => {
		const { hold, makeClip } = setup();
		hold.playedTo(UNDER_WAY_S);
		hold.request();
		expect(makeClip).not.toHaveBeenCalled();
		expect(hold.ready()).toBe(true);
	});

	it("cancels the wait when the film gets under way first", () => {
		const { hold, timers } = setup();
		hold.request();
		hold.playedTo(UNDER_WAY_S);
		expect(timers[0]?.cancelled).toBe(true);
		expect(hold.ready()).toBe(true);
	});

	it("tells listeners nothing after they leave", () => {
		const { hold, clipPlays } = setup();
		const late = vi.fn();
		const leave = hold.subscribe(late);
		leave();
		hold.request();
		clipPlays();
		expect(late).not.toHaveBeenCalled();
	});
});
