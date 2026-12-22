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
	/** The phone's own language, or English when Percho does not have it. */
	phone: Lang;
	/** Chosen on the You tab; null follows the phone. */
	chosen: Lang | null;
	/** What is drawn. */
	lang: Lang;
	/** The lines the server adds for `lang` (`lib/lang/served.ts`). */
	served: Served | null;
	choose: (lang: Lang | null) => void;
}

export const useLangStore = create<LangState>()((set) => ({
	phone: "en",
	chosen: null,
	lang: "en",
	served: null,
	choose: (chosen) =>
		set((s) => {
			const lang = chosen ?? s.phone;
			return { chosen, lang, ...(lang === s.lang ? {} : { served: null }) };
		}),
}));
