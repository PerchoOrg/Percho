/**
 * The language the buyer's app is drawn in (phase1123).
 *
 * It follows the phone's own unless one was chosen on the You tab (owner off
 * `/demos/languages-v1`, 2026-12-21). `lib/lang/device.ts` reads the phone's
 * and what was chosen before anything is drawn; `components/Text.tsx` puts the
 * language on. Without either — the tests — it is English.
 */
import type { Lang } from "@percho/shared/lang";
import type { Served } from "@percho/shared/lang-tx";
import { create } from "zustand";

interface LangState {
	/** Chosen on the You tab; null until one is, and then the phone's is drawn. */
	chosen: Lang | null;
	/** What is drawn. */
	lang: Lang;
	/** The lines the server adds for `lang` (`lib/lang/served.ts`). */
	served: Served | null;
	choose: (lang: Lang) => void;
}

export const useLangStore = create<LangState>()((set) => ({
	chosen: null,
	lang: "en",
	served: null,
	choose: (lang) =>
		set((s) => ({
			chosen: lang,
			lang,
			...(lang === s.lang ? {} : { served: null }),
		})),
}));
