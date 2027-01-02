import { describe, expect, it } from "vitest";
import { EMPTY_TALLY, type WatchTally, addTick } from "./events";

function run(positions: number[], duration = 60): WatchTally {
	return positions.reduce((t, p) => addTick(t, p, duration), EMPTY_TALLY);
}

describe("addTick", () => {
	it("counts film time between ticks", () => {
		const t = run([0, 0.25, 0.5, 0.75]);
		expect(t.playedS).toBeCloseTo(0.75);
		expect(t.loops).toBe(0);
	});

	it("counts nothing for the first tick, wherever it lands", () => {
		expect(run([12]).playedS).toBe(0);
	});

	it("does not count what a seek forward jumped over", () => {
		const t = run([0, 0.25, 30, 30.25]);
		expect(t.playedS).toBeCloseTo(0.5);
	});

	it("counts a loop when the film runs off the end and starts over", () => {
		const t = run([59.5, 59.75, 0.1, 0.35]);
		expect(t.loops).toBe(1);
		expect(t.playedS).toBeCloseTo(0.5);
	});

	it("takes a seek back for a seek, not a loop", () => {
		const t = run([30, 30.25, 5, 5.25]);
		expect(t.loops).toBe(0);
		expect(t.playedS).toBeCloseTo(0.5);
	});

	it("keeps the furthest place heard, by playing or by a seek", () => {
		expect(run([0, 0.25, 30, 30.25]).reachedS).toBe(30.25);
		expect(run([30, 30.25, 5, 5.25]).reachedS).toBe(30.25);
		expect(run([12]).reachedS).toBe(12);
	});

	it("never counts a loop before the duration is known", () => {
		expect(run([59.75, 0.1], 0).loops).toBe(0);
	});
});
