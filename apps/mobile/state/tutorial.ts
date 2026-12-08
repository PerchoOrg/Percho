/**
 * Whether the buyer has been through the feed's tutorial (phase416).
 *
 * Owner, 2026-11-28: 「第一次使用应该给一套教程」. It replaces the single
 * "Swipe for the next place" line of phase414, and the store that rationed it
 * (`swipe-hint`): a walk-through is shown ONCE and never again — there is
 * nothing to ration.
 *
 * A new key, so a buyer who learned the old like/pass swipe is walked through
 * the new controls too. `v2` (phase756) for the same reason: the question
 * cards, the You tab's answers and Search's finder are new to everyone who
 * went through `v1`. `v3` (phase784): the tutorial is one page now, a single
 * tap for everyone, and the one-line tips (`tipsSeen`) start from none.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

interface TutorialState {
	done: boolean;
	/** True once the persisted state has been read back from AsyncStorage. */
	hydrated: boolean;
	/** Closed: it does not come back. */
	finish: () => void;
	/** The Search tab's own page (phase758), kept the same way. */
	searchDone: boolean;
	finishSearch: () => void;
	/**
	 * The one-line tips shown, or made needless by the buyer doing the thing
	 * (phase784) — each is shown once at most.
	 */
	tipsSeen: string[];
	seeTip: (tip: string) => void;
	/**
	 * What the tab bar shows while a tutorial page is up (phase756): `null`
	 * when none is, else the keys of the tabs left lit — none lit dims the
	 * whole bar. Not kept on the device.
	 */
	barSpot: readonly string[] | null;
	setBarSpot: (spot: readonly string[] | null) => void;
}

export const useTutorialStore = create<TutorialState>()(
	persist(
		(set) => ({
			done: false,
			hydrated: false,
			finish: () => set({ done: true }),
			searchDone: false,
			finishSearch: () => set({ searchDone: true }),
			tipsSeen: [],
			seeTip: (tip) =>
				set((s) =>
					s.tipsSeen.includes(tip) ? s : { tipsSeen: [...s.tipsSeen, tip] },
				),
			barSpot: null,
			setBarSpot: (spot) => set({ barSpot: spot }),
		}),
		{
			name: "percho-v3:feed-tutorial:v3",
			storage: createJSONStorage(() => AsyncStorage),
			partialize: (s) => ({
				done: s.done,
				searchDone: s.searchDone,
				tipsSeen: s.tipsSeen,
			}),
			onRehydrateStorage: () => () => {
				useTutorialStore.setState({ hydrated: true });
			},
		},
	),
);
