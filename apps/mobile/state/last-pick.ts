/**
 * The agent's list this phone opened last (phase1614), so that a tour asked
 * for without signing in still reaches the agent who sent the buyer here
 * (`POST /api/leads`, `pick_code`). Signed in, the account knows its agents
 * and this is not needed.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

interface LastPickState {
	code: string | null;
	opened: (code: string) => void;
}

export const useLastPick = create<LastPickState>()(
	persist(
		(set) => ({
			code: null,
			opened: (code) => set({ code }),
		}),
		{
			name: "percho-v3:last-pick:v1",
			storage: createJSONStorage(() => AsyncStorage),
			partialize: (s) => ({ code: s.code }),
		},
	),
);
