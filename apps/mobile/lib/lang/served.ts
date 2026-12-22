import type { Lang } from "@percho/shared/lang";
import { parseServed } from "@percho/shared/lang-served";
/**
 * What the server adds for a language (phase1123): the films' subtitles in it,
 * and the lines this build does not know — a city's history, an event's name
 * (`GET /api/mobile/lang/<lang>`).
 *
 * One file a language, asked for once a launch and kept on the phone, so the
 * next open has the words before the first film. English asks for nothing.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useLangStore } from "../../state/lang";
import { langUrl } from "../api/base";
import { useTranslatedFilms } from "./films";

const keyFor = (lang: Lang) => `percho-v3:lang:${lang}:v1`;

function use(lang: Lang, body: unknown): boolean {
	const served = parseServed(body);
	// The buyer changed the language while this one was on its way.
	if (!served || useLangStore.getState().lang !== lang) return false;
	useLangStore.setState({ served: served.words });
	useTranslatedFilms.setState({ films: served.films });
	return true;
}

export async function loadServed(lang: Lang): Promise<void> {
	useTranslatedFilms.setState({ films: {} });
	if (lang === "en") return;
	const kept = await AsyncStorage.getItem(keyFor(lang)).catch(() => null);
	if (kept) {
		try {
			use(lang, JSON.parse(kept));
		} catch {
			// Unreadable: the answer below takes its place.
		}
	}
	try {
		const res = await fetch(langUrl(lang));
		if (!res.ok) return;
		const text = await res.text();
		if (text === kept) return;
		if (use(lang, JSON.parse(text))) {
			await AsyncStorage.setItem(keyFor(lang), text);
		}
	} catch {
		// Offline: what was kept, or English, until the next launch.
	}
}
