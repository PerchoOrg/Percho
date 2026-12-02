/**
 * Whether the buyer has taken a home card's photo strip in hand (phase537).
 *
 * Owner, 2026-12-02: 「要给个hint 碰一下就手动」. The strip drifts on its
 * own; until the buyer has once dragged one, each home card says so. After
 * that the line never comes back — the gesture has been learnt.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

interface StripHintState {
	learnt: boolean;
	learn: () => void;
}

export const useStripHintStore = create<StripHintState>()(
	persist(
		(set) => ({
			learnt: false,
			learn: () => set({ learnt: true }),
		}),
		{
			name: "percho-v3:strip-hint:v1",
			storage: createJSONStorage(() => AsyncStorage),
			partialize: (s) => ({ learnt: s.learnt }),
		},
	),
);
