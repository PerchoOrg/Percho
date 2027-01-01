/**
 * `useFilmWords` — the places, subtitles and photographers of one film
 * (phase1593), asked for when a card that plays it is mounted. The deck mounts
 * the next card behind the one in front, so they are here when it comes up.
 * Held for the launch, by the film and the buyer's language.
 *
 * They used to come with the feed, every film's at once. A film plays without
 * them, so a failed read is tried again while it does, and says nothing.
 */
import type { Lang } from "@percho/shared/lang";
import { filmUid } from "@percho/shared/lang-served";
import { useEffect } from "react";
import { create } from "zustand";
import { filmUrl } from "../lib/api/base";
import { type FilmOver, parseFilmWords } from "../lib/feed/film-words";
import { useLangStore } from "../state/lang";

/** The waits before a second, a third and a fourth try. */
const AGAIN_AFTER_MS = [1_000, 3_000, 9_000];
/** The CDN answers in a tenth of a second, the server in one. */
const TIMEOUT_MS = 8_000;

const useHeld = create<{ films: Readonly<Record<string, FilmOver>> }>()(() => ({
	films: {},
}));
const asking = new Set<string>();
const keyOf = (uid: string, lang: Lang) => `${lang}:${uid}`;

/** One try. False when it is worth another. */
async function read(uid: string, key: string): Promise<boolean> {
	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
	try {
		const res = await fetch(filmUrl(uid), { signal: controller.signal });
		// No such film: a cut taken down since the card was kept.
		if (res.status === 404) return true;
		if (!res.ok) return false;
		const words = parseFilmWords(await res.json());
		if (!words) return false;
		useHeld.setState((s) => ({ films: { ...s.films, [key]: words } }));
		return true;
	} catch {
		return false;
	} finally {
		clearTimeout(timer);
	}
}

export async function askFilmWords(uid: string): Promise<void> {
	const { lang } = useLangStore.getState();
	const key = keyOf(uid, lang);
	if (useHeld.getState().films[key] || asking.has(key)) return;
	asking.add(key);
	try {
		for (const wait of [...AGAIN_AFTER_MS, null]) {
			if (await read(uid, key)) return;
			// The address is in the buyer's language as it is now.
			if (wait === null || useLangStore.getState().lang !== lang) return;
			await new Promise((r) => setTimeout(r, wait));
		}
	} finally {
		asking.delete(key);
	}
}

/** Undefined until they are here, and for a card with no film. */
export function useFilmWords(
	videoUrl: string | undefined,
): FilmOver | undefined {
	const uid = filmUid(videoUrl);
	const lang = useLangStore((s) => s.lang);
	// biome-ignore lint/correctness/useExhaustiveDependencies: a change of language asks again
	useEffect(() => {
		if (uid) void askFilmWords(uid);
	}, [uid, lang]);
	return useHeld((s) => (uid ? s.films[keyOf(uid, lang)] : undefined));
}

/** For tests. */
export function forgetFilmWords(): void {
	useHeld.setState({ films: {} });
	asking.clear();
}
