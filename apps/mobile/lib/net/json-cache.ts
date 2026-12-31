/**
 * A short-lived cache of JSON reads, so a page can be read before it is opened
 * (phase778). Owner 2026-12-07, on the Explore page taking a second or two
 * each time: 「没缓存的时候 可以preload！ 滑倒一张卡 可以提前下载下一张卡 以及本卡的
 * explore页面！」 — the deck reads the front card's and the next card's pages
 * while the film plays, and the page draws from what is already here.
 *
 * Kept as long as the server's own cache (`s-maxage=60`), so a re-cut film
 * reaches a page no later than it did. A failed read is forgotten, so the page
 * that opens next asks again.
 *
 * An answer's lines in the buyer's language are taken as it arrives, before
 * whoever asked is given it (`keepWords`).
 */
import { keepWords } from "../lang/served";

const TTL_MS = 60_000;

interface Entry {
	at: number;
	promise: Promise<unknown>;
	data?: unknown;
}

const entries = new Map<string, Entry>();

/** The answer for `url`, read once per `TTL_MS`; concurrent callers share one request. */
export function loadJson<T>(
	url: string,
	now: () => number = Date.now,
	read: (url: string) => Promise<Response> = fetch,
): Promise<T> {
	const held = entries.get(url);
	if (held && now() - held.at < TTL_MS) return held.promise as Promise<T>;
	const entry: Entry = { at: now(), promise: Promise.resolve() };
	entry.promise = read(url)
		.then((res) => {
			if (!res.ok) throw new Error(`HTTP ${res.status}`);
			return res.json();
		})
		.then((data: unknown) => {
			keepWords(data);
			entry.data = data;
			return data;
		})
		.catch((err: unknown) => {
			if (entries.get(url) === entry) entries.delete(url);
			throw err;
		});
	entries.set(url, entry);
	return entry.promise as Promise<T>;
}

/** The answer for `url` if it has already arrived and is fresh — for a page's first draw. */
export function peekJson<T>(
	url: string,
	now: () => number = Date.now,
): T | undefined {
	const held = entries.get(url);
	if (!held || now() - held.at >= TTL_MS) return undefined;
	return held.data as T | undefined;
}

/** Read `url` ahead of need; a failure is left for the page itself to report. */
export function prefetchJson(url: string): void {
	loadJson(url).catch(() => {});
}

/** For tests. */
export function clearJsonCache(): void {
	entries.clear();
}
