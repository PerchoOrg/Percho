/**
 * The homes for sale and under contract that Filters read, in Search and in
 * the agent's Community Picks (phase1653): price, beds and the rest of every
 * one, by the community it is in (`/api/mobile/finder/homes`).
 *
 * The phone holds them all — five thousand in 86 KB — so a condition tapped is
 * answered at once, and both tabs by one rule (`@percho/shared/finder-homes`).
 * They come into our database every five minutes; the phone asks again when its
 * copy is two minutes old and one of those screens is up. The last copy is kept
 * on the phone: Search opens on it, and is put right as the new one lands.
 */
import { type LiveHomes, parseLiveHomes } from "@percho/shared/finder-homes";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { liveHomesUrl } from "../lib/api/base";

const KEY = "percho-v3:live-homes:v1";
/** A copy this old is asked for again. */
const FRESH_MS = 2 * 60_000;
/** A kept one older than this is not shown: half of it has sold or changed. */
const KEPT_MAX_MS = 3 * 24 * 60 * 60_000;
const TIMEOUT_MS = 12_000;

export interface LiveHomesState {
	/** By community; null until the first copy is in. */
	homes: LiveHomes | null;
	/** When the server read them. */
	at: number;
	/** The last ask was not answered. */
	failed: boolean;
}

export const useLiveHomesStore = create<LiveHomesState>()(() => ({
	homes: null,
	at: 0,
	failed: false,
}));

/** The body kept on the phone, or null when there is none, it is too old, or it is unreadable. */
export function keptHomes(text: string | null, now: number) {
	if (!text) return null;
	try {
		const kept = parseLiveHomes(JSON.parse(text));
		return kept && now - kept.at <= KEPT_MAX_MS ? kept : null;
	} catch {
		return null;
	}
}

async function readKept(): Promise<void> {
	const kept = keptHomes(
		await AsyncStorage.getItem(KEY).catch(() => null),
		Date.now(),
	);
	if (kept && !useLiveHomesStore.getState().homes)
		useLiveHomesStore.setState({ homes: kept.places, at: kept.at });
}

/** The server's answer, or a throw; `ids`, with which listing each home is (the agent's Homes for sale). */
export async function askHomes(ids = false) {
	const abort = new AbortController();
	const timer = setTimeout(() => abort.abort(), TIMEOUT_MS);
	try {
		const res = await fetch(liveHomesUrl(ids), { signal: abort.signal });
		if (!res.ok) throw new Error(`live homes ${res.status}`);
		const text = await res.text();
		const read = parseLiveHomes(JSON.parse(text));
		if (!read) throw new Error("live homes unreadable");
		return { text, read };
	} finally {
		clearTimeout(timer);
	}
}

async function ask(): Promise<void> {
	useLiveHomesStore.setState({ failed: false });
	try {
		const { text, read } = await askHomes();
		asked = Date.now();
		// The same answer again, off the edge: nothing is drawn again.
		if (read.at === useLiveHomesStore.getState().at) return;
		useLiveHomesStore.setState({ homes: read.places, at: read.at });
		void AsyncStorage.setItem(KEY, text).catch(() => {});
	} catch (err) {
		console.warn("[live homes] read failed", err);
		useLiveHomesStore.setState({ failed: true });
	}
}

/** When the server last answered. */
let asked = 0;
let asking: Promise<void> | null = null;

/** The homes as they are now, unless they were read a moment ago. */
export function loadLiveHomes(): Promise<void> {
	if (Date.now() - asked < FRESH_MS) return Promise.resolve();
	asking ??= Promise.all([readKept(), ask()])
		.then(() => {})
		.finally(() => {
			asking = null;
		});
	return asking;
}
