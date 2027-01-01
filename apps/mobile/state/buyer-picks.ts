/**
 * The Community Picks agents sent this buyer (phase912), kept on the phone
 * (phase944; owner: 「you tab 第一次点击后community picks load有很大的延迟」).
 *
 * Until then the You tab asked the server each time it was shown and drew
 * nothing until the answer came, so the section appeared seconds after the
 * tab. Now the last answer is drawn at once, and the tab shell asks again as
 * soon as a session is known — before the tab is opened (the Messages tab's
 * since phase1148; an agent's own are on the Agent tab). Kept per user,
 * like the agent's own lists (`state/agent.ts`): another account signed in
 * on the same phone never sees it.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { type BuyerPick, listMyPicks } from "../lib/you/agent-picks";

interface BuyerPicksState {
	/** Whose answer `picks` is. */
	userId: string | null;
	picks: BuyerPick[];
	load: (userId: string) => Promise<void>;
	clear: () => void;
}

export const useBuyerPicksStore = create<BuyerPicksState>()(
	persist(
		(set, get) => ({
			userId: null,
			picks: [],
			load: async (userId) => {
				// Another account's lists are never shown, even for a moment.
				if (get().userId !== userId) set({ userId, picks: [] });
				const r = await listMyPicks();
				// Offline or a server error keeps what was known.
				if (r.ok && get().userId === userId) set({ picks: r.data.picks });
			},
			clear: () => set({ userId: null, picks: [] }),
		}),
		{
			name: "percho-v3:buyer-picks:v1",
			storage: createJSONStorage(() => AsyncStorage),
			partialize: (s) => ({ userId: s.userId, picks: s.picks }),
		},
	),
);
