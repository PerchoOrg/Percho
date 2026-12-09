/**
 * The feed's first page as the server last sent it, kept on the phone
 * (phase844).
 *
 * A cold open used to wait on the pool request — about three seconds at the
 * server, more on a phone's network — and the launch animation leaves at five
 * whatever has arrived, so the buyer often met the grey skeleton instead of a
 * film (owner, 2026-12-09: 「主feed渲染第一个视频延迟很久 甚至一直白屏」). Now the
 * deck is dealt from the last page at once and the request refreshes it.
 *
 * The raw body is kept, not the parsed pool, so it is read back through
 * `parsePoolResponse` like any answer: a build that changed the card shapes
 * reads an old body the way it reads the server's. A film re-cut since the
 * page was kept is put right on the cards when the fresh page lands
 * (`refreshDeckMedia`).
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { FeedPool } from "./generate-feed";
import { parsePoolResponse } from "./pool-dto";

const KEY = "percho-v3:feed-pool:v1";

/** Older than this, the page is not used: films may have been taken down since. */
export const POOL_CACHE_MAX_AGE_MS = 3 * 24 * 60 * 60 * 1000;

/** The kept page, or null when there is none, it is too old, or it is unreadable. */
export function poolFromStored(
	text: string | null,
	stage: number,
	now: number,
): FeedPool | null {
	if (!text) return null;
	try {
		const kept = JSON.parse(text) as {
			at?: unknown;
			stage?: unknown;
			body?: unknown;
		};
		if (typeof kept.at !== "number" || now - kept.at > POOL_CACHE_MAX_AGE_MS) {
			return null;
		}
		if (kept.stage !== stage) return null;
		const { pool } = parsePoolResponse(kept.body);
		const any =
			pool.geoUnits.length + pool.communities.length + pool.listings.length;
		return any > 0 ? pool : null;
	} catch {
		return null;
	}
}

let read: Promise<string | null> | null = null;

/**
 * Start reading the kept page. Called at import of the pool hook, so the read
 * runs while the stores hydrate rather than after.
 */
export function readStoredPool(): Promise<string | null> {
	read ??= AsyncStorage.getItem(KEY).catch(() => null);
	return read;
}

export async function storedPool(stage: number): Promise<FeedPool | null> {
	return poolFromStored(await readStoredPool(), stage, Date.now());
}

/** Keep a first page the server sent. Failures are dropped: it is a speed-up. */
export function storePool(stage: number, body: unknown): void {
	void AsyncStorage.setItem(
		KEY,
		JSON.stringify({ at: Date.now(), stage, body }),
	).catch(() => {});
}
