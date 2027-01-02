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
 * phase1514: the feed's walk-through is one line over a playing film
 * (`components/feed/SwipeHint.tsx`), done with at the first swipe on from a
 * film. `stepsDone` is that too, so who went through the walk-through is not
 * shown the line.
 *
 * phase1526: `backDone` is the same for the way back — swiped back once, or
 * told how. A phone cannot say who read the walk-through's "Swipe right to go
 * back" and who skipped it, so everyone is told once. The Agent tab's
 * walk-through is a hint beside its ＋ (`agentStepsDone`: gone at the first
 * tap on it, and for who had been through the walk-through), and nothing dims
 * the tab bar any more.
 *
 * phase1639: `ownNextDone` — swiped on once from a place opened by itself, so
 * the line that says what follows it has been read (`lib/place/onward.ts`).
 *
 * phase1685: `turnDone` — a film's picture turned by a tap once, or told that
 * a tap does (`lib/feed/film-turn.ts`). Everyone is told once: it is new to
 * every phone.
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

interface TutorialState {
	done: boolean;
	/** The one-thing-a-step walk-through (phase989), finished or skipped. */
	stepsDone: boolean;
	/** True once the persisted state has been read back from AsyncStorage. */
	hydrated: boolean;
	/** Finished or skipped: it does not come back. */
	finish: () => void;
	/** Swiped back to a card once, or told how (phase1526). */
	backDone: boolean;
	finishBack: () => void;
	/** Swiped on from a place opened by itself (phase1639). */
	ownNextDone: boolean;
	finishOwnNext: () => void;
	/** A film's picture turned by a tap once, or told how (phase1685). */
	turnDone: boolean;
	finishTurn: () => void;
	/** The Agent tab's ＋ has been tapped, or its walk-through (phase989) ended. */
	agentStepsDone: boolean;
	finishAgent: () => void;
}

export const useTutorialStore = create<TutorialState>()(
	persist(
		(set) => ({
			done: false,
			stepsDone: false,
			hydrated: false,
			finish: () => set({ done: true, stepsDone: true }),
			backDone: false,
			finishBack: () => set({ backDone: true }),
			ownNextDone: false,
			finishOwnNext: () => set({ ownNextDone: true }),
			turnDone: false,
			finishTurn: () => set({ turnDone: true }),
			agentStepsDone: false,
			finishAgent: () => set({ agentStepsDone: true }),
		}),
		{
			name: "percho-v3:feed-tutorial:v4",
			storage: createJSONStorage(() => AsyncStorage),
			partialize: (s) => ({
				done: s.done,
				stepsDone: s.stepsDone,
				backDone: s.backDone,
				ownNextDone: s.ownNextDone,
				turnDone: s.turnDone,
				agentStepsDone: s.agentStepsDone,
			}),
			onRehydrateStorage: () => () => {
				useTutorialStore.setState({ hydrated: true });
			},
		},
	),
);
