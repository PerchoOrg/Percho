/**
 * Whether the buyer has been through the feed's tutorial (phase416).
 *
 * Owner, 2026-11-28: 「第一次使用应该给一套教程」. It replaces the single
 * "Swipe for the next place" line of phase414, and the store that rationed it
 * (`swipe-hint`): a walk-through is shown ONCE, to the end or to Skip, and
 * never again — there is nothing to ration.
 *
 * A new key, so a buyer who learned the old like/pass swipe is walked through
 * the new controls too. `v2` (phase756) for the same reason: the question
 * cards, the You tab's answers and Search's finder are new to everyone who
 * went through `v1`. `v4` (phase785): four steps where there were seven
 * (`v3` was phase784's one page, taken back the same night).
 *
 * `stepsDone` (phase989): the walk-through of one thing a step, which everyone
 * is shown once more — `done` is the four-step one they may have finished. A
 * field rather than a new key, so the Search tab's walk-through was not shown
 * again with it. `agentStepsDone`: the Agent tab's own walk-through. Both
 * renamed from `guideDone` / `agentDone` in phase994, so the owner, the one
 * person who had seen the first draw of them, sees the fixed one.
 *
 * `pullDone` (phase1326): the last step, the swipe up to the place's page, in
 * the same way — who had finished the walk-through before it was in is shown
 * that step alone. A walk-through finished while the in-card page is set
 * aside (`PAGE_IN_CARD`) had no such step and leaves it owed, for the day the
 * page is back.
 *
 * phase1514: the feed's walk-through is one line over a playing film
 * (`components/feed/SwipeHint.tsx`), done with at the first swipe on from a
 * film. `stepsDone` is that too, so who went through the walk-through is not
 * shown the line; `pullDone` is kept for the day the in-card page is back.
 *
 * phase1526: `backDone` is the same for the way back — swiped back once, or
 * told how. A phone cannot say who read the walk-through's "Swipe right to go
 * back" and who skipped it, so everyone is told once. The Agent tab's
 * walk-through is a hint beside its ＋ (`agentStepsDone`: gone at the first
 * tap on it, and for who had been through the walk-through), and nothing dims
 * the tab bar any more.
 *
 * The Search tab's walk-through (phase758) and its `searchDone` went in
 * phase1083 (owner, 2026-12-20: 「全部按照推荐的做」, on
 * `/demos/app-subtraction-v1`): its three steps said what the buttons already
 * say. A phone that kept `searchDone` reads it back as a field nothing asks
 * for, and it is not written again.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { PAGE_IN_CARD } from "../lib/feed/card-page";

interface TutorialState {
	done: boolean;
	/** The one-thing-a-step walk-through (phase989), finished or skipped. */
	stepsDone: boolean;
	/** Its last step, the swipe up (phase1326), done or skipped. */
	pullDone: boolean;
	/** True once the persisted state has been read back from AsyncStorage. */
	hydrated: boolean;
	/**
	 * Finished or skipped: it does not come back. `pull`: the walk-through
	 * had the swipe up in it.
	 */
	finish: (pull?: boolean) => void;
	/** Swiped back to a card once, or told how (phase1526). */
	backDone: boolean;
	finishBack: () => void;
	/** The Agent tab's ＋ has been tapped, or its walk-through (phase989) ended. */
	agentStepsDone: boolean;
	finishAgent: () => void;
}

export const useTutorialStore = create<TutorialState>()(
	persist(
		(set) => ({
			done: false,
			stepsDone: false,
			pullDone: false,
			hydrated: false,
			finish: (pull = PAGE_IN_CARD) =>
				set((s) => ({
					done: true,
					stepsDone: true,
					pullDone: s.pullDone || pull,
				})),
			backDone: false,
			finishBack: () => set({ backDone: true }),
			agentStepsDone: false,
			finishAgent: () => set({ agentStepsDone: true }),
		}),
		{
			name: "percho-v3:feed-tutorial:v4",
			storage: createJSONStorage(() => AsyncStorage),
			partialize: (s) => ({
				done: s.done,
				stepsDone: s.stepsDone,
				pullDone: s.pullDone,
				backDone: s.backDone,
				agentStepsDone: s.agentStepsDone,
			}),
			onRehydrateStorage: () => () => {
				useTutorialStore.setState({ hydrated: true });
			},
		},
	),
);
