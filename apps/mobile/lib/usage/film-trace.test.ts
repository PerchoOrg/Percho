import { describe, expect, it } from "vitest";
import {
	TRACE_EVENTS,
	TRACE_EVENT_BYTES,
	TRACE_FLUSH_MS,
	type TraceRow,
	createFilmTrace,
} from "./film-trace";

function setup() {
	let now = 1000;
	const sent: { rows: TraceRow[]; batch: number }[] = [];
	const timers: { fn: () => void; ms: number; cancelled: boolean }[] = [];
	const trace = createFilmTrace({
		now: () => now,
		send: (rows, batch) => sent.push({ rows, batch }),
		after: (fn, ms) => {
			const t = { fn, ms, cancelled: false };
			timers.push(t);
			return () => {
				t.cancelled = true;
			};
		},
	});
	return {
		trace,
		sent,
		timers,
		tick: (ms: number) => {
			now += ms;
		},
	};
}

describe("the first films' trace", () => {
	it("times each row from the first one", () => {
		const { trace, sent, tick } = setup();
		trace.note("a", "playing", true);
		tick(250);
		trace.note("a", "muted", false);
		trace.flush();
		expect(sent).toEqual([
			{
				rows: [
					[0, "a", "playing", true],
					[250, "a", "muted", false],
				],
				batch: 1,
			},
		]);
	});

	it("keeps every event under the server's size limit", () => {
		const { trace, sent } = setup();
		for (let i = 0; i < 400; i++)
			trace.note("12:abcdef", "at", "56.25 buf 64.0");
		trace.flush();
		expect(sent.length).toBeGreaterThan(1);
		for (const e of sent) {
			expect(JSON.stringify(e.rows).length).toBeLessThanOrEqual(
				TRACE_EVENT_BYTES + 2,
			);
		}
		expect(sent.flatMap((e) => e.rows)).toHaveLength(400);
	});

	it("sends a short batch after the wait", () => {
		const { trace, sent, timers } = setup();
		trace.note("a", "t", 1);
		const wait = timers.filter((t) => !t.cancelled).at(-1);
		expect(wait?.ms).toBe(TRACE_FLUSH_MS);
		wait?.fn();
		expect(sent).toHaveLength(1);
		expect(sent[0]?.batch).toBe(1);
	});

	it("sends nothing when nothing is held", () => {
		const { trace, sent } = setup();
		trace.flush();
		expect(sent).toHaveLength(0);
	});

	it("stops after its events for the launch", () => {
		const { trace, sent } = setup();
		for (let i = 0; i < 5000; i++)
			trace.note("12:abcdef", "at", "56.25 buf 64.0");
		trace.flush();
		expect(sent).toHaveLength(TRACE_EVENTS);
	});
});
