/**
 * What the players did through a launch's first films, sent home (phase1077).
 *
 * The first film played after a launch drops a quarter of its sound in short
 * gaps and later films do not (DEVLOG phase1074, phase1076): measured from a
 * recording, and two causes inferred from reading code were both wrong. So
 * the players are asked: every feed player's playing / status / muted /
 * track changes, and the film in front's position and buffer once a second,
 * each with its time, for the first minute of film — the film that drops
 * sound and the ones after it that do not, to set side by side.
 *
 * Temporary: remove with the hook (`use-film-trace.ts`) once the cause is found.
 *
 * Pure: no react, no react-native.
 */

/** [ms since the trace began, which player, what, value]. */
export type TraceRow = [number, string, string, string | number | boolean];

/**
 * The most one `film_trace` event's rows may weigh as JSON. The server
 * refuses a whole batch of events when one is over 4096 bytes
 * (`apps/web/lib/zod/mobile-events.ts`), so this stays well under.
 */
export const TRACE_EVENT_BYTES = 3000;
/** Events per launch: the trace stops after this many. */
export const TRACE_EVENTS = 16;
/** Rows wait no longer than this to be sent. */
export const TRACE_FLUSH_MS = 15_000;

export interface FilmTrace {
	note(who: string, what: string, value: string | number | boolean): void;
	/** Send what is held now (a card left the front, the app is put away). */
	flush(): void;
}

export function createFilmTrace(deps: {
	now(): number;
	send(rows: TraceRow[], batch: number): void;
	after(fn: () => void, ms: number): () => void;
}): FilmTrace {
	let began: number | null = null;
	let rows: TraceRow[] = [];
	let bytes = 0;
	let sent = 0;
	let cancel: (() => void) | null = null;

	const flush = () => {
		cancel?.();
		cancel = null;
		if (rows.length === 0 || sent >= TRACE_EVENTS) return;
		sent += 1;
		deps.send(rows, sent);
		rows = [];
		bytes = 0;
	};

	return {
		note(who, what, value) {
			if (sent >= TRACE_EVENTS) return;
			const now = deps.now();
			if (began === null) began = now;
			// An error's message can be long; the event has a size to keep.
			const kept = typeof value === "string" ? value.slice(0, 120) : value;
			const row: TraceRow = [now - began, who, what, kept];
			const size = JSON.stringify(row).length + 1;
			if (bytes + size > TRACE_EVENT_BYTES) flush();
			if (sent >= TRACE_EVENTS) return;
			rows.push(row);
			bytes += size;
			if (!cancel) cancel = deps.after(flush, TRACE_FLUSH_MS);
		},
		flush,
	};
}
