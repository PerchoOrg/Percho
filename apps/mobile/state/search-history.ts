/**
 * The buyer's past searches (phase744) — kept on the device, newest first.
 * What is remembered and when is `lib/search/history.ts`.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { withSearch } from "../lib/search/history";

interface SearchHistoryState {
	queries: string[];
	remember: (query: string) => void;
	clear: () => void;
}

export const useSearchHistory = create<SearchHistoryState>()(
	persist(
		(set) => ({
			queries: [],
			remember: (query) =>
				set((s) => ({ queries: withSearch(s.queries, query) })),
			clear: () => set({ queries: [] }),
		}),
		{
			name: "percho-v3:search-history:v1",
			storage: createJSONStorage(() => AsyncStorage),
			partialize: (s) => ({ queries: s.queries }),
			merge: (kept, current) => {
				const raw = (kept as { queries?: unknown } | undefined)?.queries;
				return {
					...current,
					queries: Array.isArray(raw)
						? raw.filter((q): q is string => typeof q === "string")
						: [],
				};
			},
		},
	),
);
