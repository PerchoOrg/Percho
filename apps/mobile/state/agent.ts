/**
 * The signed-in user as an agent, and their Spotlights (phase426).
 *
 * The server is the record; the You tab asks it again each time it is shown.
 * The last answer is kept on the phone (phase434) so MY SPOTLIGHTS is drawn
 * at once instead of a second later (owner, 2026-11-29: 「进入you new
 * spotlight 隔了一秒才出现」). It is kept per user: another account signed in
 * on the same phone never sees it, and signing out clears it.
 *
 * Their Community Picks (phase888) are read with the Spotlights and kept the
 * same way.
 *
 * `known` is false until there is an answer for this user, so the tab can tell
 * "not an agent" from "not asked yet" and draw neither row meanwhile.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import {
	type AgentCard,
	type FilmListItem,
	type PickListItem,
	getAgent,
	listFilms,
	listPicks,
} from "../lib/agent/api";

interface AgentState {
	/** Whose answer `agent` and `films` are. */
	userId: string | null;
	known: boolean;
	agent: AgentCard | null;
	films: FilmListItem[];
	picks: PickListItem[];
	load: (userId: string) => Promise<void>;
	/** Read the lists again — after one is made, changed or deleted. */
	loadPicks: () => Promise<void>;
	setAgent: (userId: string, a: AgentCard) => void;
	clear: () => void;
}

export const useAgentStore = create<AgentState>()(
	persist(
		(set, get) => ({
			userId: null,
			known: false,
			agent: null,
			films: [],
			picks: [],
			load: async (userId) => {
				// Another account's answer is never shown, even for a moment.
				if (get().userId !== userId) {
					set({ userId, known: false, agent: null, films: [], picks: [] });
				}
				const me = await getAgent();
				if (!me.ok) {
					// 403 is the answer "not an agent". Anything else (offline, a
					// server error) keeps what was known rather than hiding films.
					if (me.status === 403 || me.status === 401) {
						set({ userId, known: true, agent: null, films: [], picks: [] });
					}
					return;
				}
				const [films, picks] = await Promise.all([listFilms(), listPicks()]);
				set({
					userId,
					known: true,
					agent: me.data.agent,
					films: films.ok ? films.data.films : get().films,
					picks: picks.ok ? picks.data.picks : get().picks,
				});
			},
			loadPicks: async () => {
				const picks = await listPicks();
				if (picks.ok) set({ picks: picks.data.picks });
			},
			setAgent: (userId, agent) => {
				// The photo and voice routes answer with the card alone; what the
				// last full answer said about sharing video stands (phase592).
				const before = get().userId === userId ? get().agent : null;
				const canShareVideo = agent.canShareVideo ?? before?.canShareVideo;
				const canReviewPhotos =
					agent.canReviewPhotos ?? before?.canReviewPhotos;
				const shareCard = agent.shareCard ?? before?.shareCard;
				set({
					userId,
					known: true,
					agent: {
						...agent,
						...(canShareVideo === undefined ? {} : { canShareVideo }),
						...(canReviewPhotos === undefined ? {} : { canReviewPhotos }),
						...(shareCard === undefined ? {} : { shareCard }),
					},
				});
			},
			clear: () =>
				set({ userId: null, known: false, agent: null, films: [], picks: [] }),
		}),
		{
			name: "percho-v3:agent:v1",
			storage: createJSONStorage(() => AsyncStorage),
			partialize: (s) => ({
				userId: s.userId,
				known: s.known,
				agent: s.agent,
				films: s.films,
				picks: s.picks,
			}),
		},
	),
);
