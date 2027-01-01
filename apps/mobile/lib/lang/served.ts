/**
 * What the server adds for the buyer's language (phase1123): the lines this
 * build does not know — a city's history, an event's name — which come with
 * the page that draws them (`inLang` in its answer, phase1593). Until then
 * every page's were asked for at each launch: 47,000 lines, 8 to 10 MB.
 *
 * Held in place and not in a store: a page's lines are here before its data is
 * handed to it, and a new object for each page read ahead would draw every
 * line of the app again.
 */
import { isLang } from "@percho/shared/lang";
import type { Lang } from "@percho/shared/lang";
import type { InLang } from "@percho/shared/lang-served";
import { type Served, forgetLines } from "@percho/shared/lang-tx";
import AsyncStorage from "@react-native-async-storage/async-storage";

const held: Partial<Record<Lang, Record<string, string>>> = {};

/** The lines the server has sent in `lang` so far. */
export function servedIn(lang: Lang): Served | null {
	return held[lang] ?? null;
}

/** Take what an answer says in the buyer's language, before its page is drawn. */
export function keepWords(answer: unknown): void {
	const said = (answer as { inLang?: Partial<InLang> } | null)?.inLang;
	if (!said || !isLang(said.lang) || typeof said.words !== "object") return;
	held[said.lang] ??= {};
	const words = held[said.lang] as Record<string, string>;
	let added = false;
	for (const [line, text] of Object.entries(said.words ?? {})) {
		if (typeof text !== "string" || words[line] === text) continue;
		words[line] = text;
		added = true;
	}
	if (added) forgetLines();
}

/** The whole language as builds before phase1593 kept it on the phone: up to 10 MB, read by nothing now. */
export function dropKeptLanguages(): void {
	void AsyncStorage.multiRemove(
		["zh", "ko", "es", "vi"].map((lang) => `percho-v3:lang:${lang}:v1`),
	).catch(() => {});
}
