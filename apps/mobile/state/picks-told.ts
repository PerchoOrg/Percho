/**
 * New homes the app has already told the agent about (phase894; owner: N2
 * off `/demos/client-picks-v3` — a banner on opening the app, each home once).
 * Kept on the phone; the email and the count on the Agent tab do not read it.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

/** Enough for months of new homes; the oldest fall off first. */
const KEEP = 500;

interface ToldState {
	told: string[];
	tell: (homeIds: readonly string[]) => void;
}

export const usePicksTold = create<ToldState>()(
	persist(
		(set, get) => ({
			told: [],
			tell: (homeIds) => {
				const before = get().told;
				const add = homeIds.filter((id) => !before.includes(id));
				if (add.length > 0) set({ told: [...before, ...add].slice(-KEEP) });
			},
		}),
		{
			name: "percho-v3:picks-told:v1",
			storage: createJSONStorage(() => AsyncStorage),
		},
	),
);
