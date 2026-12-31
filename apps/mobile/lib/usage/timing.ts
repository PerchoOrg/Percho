/**
 * What a person waits for, timed on the phone (phase1054 — owner 2026-12-16:
 * 「要检测端到端 用户体验的延迟」). The server times its own handlers
 * (phase1053); the trip to the phone and the phone's own work are only seen
 * from here. Three waits, each a `timing` usage event:
 *
 *   request     every call to the API, from asked to fully received
 *   feed_ready  a cold start on the feed, from the app's code starting to the
 *               first card
 *   film_start  a card coming to the front, to its film's first frame
 */
import { apiBase } from "../api/base";
import { trackUsage } from "./track";

/** When this launch's code started running. Loaded first by the root layout. */
const APP_START = Date.now();

/** The server names the route it answered (`timed`, phase1054). */
export const ROUTE_HEADER = "x-percho-route";

/**
 * What to file a request under, or null for one that is not timed: another
 * host, or the usage events themselves (timing those would never end). The
 * server's own name for the route when it sent one — a path holds ids.
 */
export function timedRoute(
	url: string,
	base: string,
	named: string | null,
): string | null {
	if (!url.startsWith(`${base}/api/`)) return null;
	const path = url.slice(base.length).split(/[?#]/)[0] ?? "";
	if (path === "/api/mobile/events") return null;
	return named ?? path.replace(/\/[^/]*\d[^/]*(?=\/|$)/g, "/[id]");
}

function urlOf(input: RequestInfo | URL): string {
	if (typeof input === "string") return input;
	return input instanceof URL ? input.href : input.url;
}

let installed = false;

/** Call once, from the root layout: every `fetch` to the API is timed. */
export function installRequestTiming(): void {
	if (installed) return;
	installed = true;
	const plain = globalThis.fetch;
	const base = apiBase();
	globalThis.fetch = async (input, init) => {
		const url = urlOf(input);
		if (timedRoute(url, base, null) === null) return plain(input, init);
		const started = Date.now();
		const file = (status: number, named: string | null) => {
			const route = timedRoute(url, base, named);
			if (route) {
				trackUsage({
					type: "timing",
					what: "request",
					route,
					status,
					ms: Date.now() - started,
				});
			}
		};
		try {
			const res = await plain(input, init);
			file(res.status, res.headers.get(ROUTE_HEADER));
			return res;
		} catch (err) {
			// No answer at all: offline, timed out, cut off.
			file(0, null);
			throw err;
		}
	};
}

let firstScreen: string | null = null;

/** The screen a launch opens on: the first that is not "/", which only sends on. */
export function noteScreen(path: string): void {
	if (path !== "/") firstScreen ??= path;
}

let feedReady = false;

/**
 * The feed has its first card on screen; filed once a launch. Not for a launch
 * that opened elsewhere (an agent's opens on Search): the time to its first
 * card is then mostly the time until somebody went to the feed (phase1597).
 */
export function markFeedReady(): void {
	if (feedReady) return;
	feedReady = true;
	if (firstScreen !== null && firstScreen !== "/feed") return;
	trackUsage({
		type: "timing",
		what: "feed_ready",
		ms: Date.now() - APP_START,
	});
}

/** A film drew its first frame `ms` after its card came to the front. */
export function markFilmStart(ms: number): void {
	trackUsage({ type: "timing", what: "film_start", ms });
}
