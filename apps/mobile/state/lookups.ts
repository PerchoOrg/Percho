/**
 * The homes an agent looked up last (phase977), so the client's next
 * question about the same one is a tap, not another paste. Kept per user, as
 * the agent's lists are (`state/agent.ts`).
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

export type RecentLookup = {
	/** The words or link as sent, to look up again. */
	q: string;
	/** "850 Lake Medlock Dr" */
	line: string;
	/** "Medlock Bridge · Alpharetta, GA 30022" */
	where: string;
	/** Where it landed has a film. */
	filmed: boolean;
	cover: string | null;
};

const KEEP = 5;

interface LookupsState {
	userId: string | null;
	recent: RecentLookup[];
	add: (userId: string, entry: RecentLookup) => void;
}

export const useLookupsStore = create<LookupsState>()(
	persist(
		(set, get) => ({
			userId: null,
			recent: [],
			add: (userId, entry) => {
				const mine = get().userId === userId ? get().recent : [];
				set({
					userId,
					recent: [entry, ...mine.filter((e) => e.line !== entry.line)].slice(
						0,
						KEEP,
					),
				});
			},
		}),
		{
			name: "percho-v3:lookups:v1",
			storage: createJSONStorage(() => AsyncStorage),
		},
	),
);
