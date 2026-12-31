import type { BuyerThread } from "@percho/shared/messages";
/**
 * The buyer's conversations with agents (phase1137), kept on the phone like
 * the Community Picks sent to them (`state/buyer-picks.ts`): the Messages tab
 * draws them at once and the bar's count is there before the tab is opened.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { listThreads } from "../lib/messages/api";
import { LISTS_FRESH_MS, oneAsk, readsAreOld } from "../lib/one-ask";

interface MessagesState {
	/** Whose answer `threads` is. */
	userId: string | null;
	threads: BuyerThread[];
	/**
	 * Read them. Asked again before it has answered, it is the same read; asked
	 * again within half a minute of an answer, nothing is read (`oneAsk`).
	 */
	load: (userId: string) => Promise<void>;
	/** Read them anew: after one was sent. True when the server answered. */
	reload: (userId: string) => Promise<boolean>;
	/** This conversation is open: nothing in it is unread. */
	read: (threadId: string) => void;
	clear: () => void;
}

export const useMessagesStore = create<MessagesState>()(
	persist(
		(set, get) => ({
			userId: null,
			threads: [],
			load: oneAsk((userId) => get().reload(userId), LISTS_FRESH_MS),
			reload: async (userId) => {
				// Another account's messages are never shown, even for a moment.
				if (get().userId !== userId) set({ userId, threads: [] });
				const r = await listThreads();
				// Offline or a server error keeps what was known.
				if (r.ok && get().userId === userId) set({ threads: r.data.threads });
				return r.ok;
			},
			read: (threadId) =>
				set((s) => ({
					threads: s.threads.map((t) =>
						t.id === threadId ? { ...t, unread: false } : t,
					),
				})),
			clear: () => {
				// Signed in again within the half minute, they are read anew.
				readsAreOld();
				set({ userId: null, threads: [] });
			},
		}),
		{
			name: "percho-v3:messages:v1",
			storage: createJSONStorage(() => AsyncStorage),
			partialize: (s) => ({ userId: s.userId, threads: s.threads }),
		},
	),
);
