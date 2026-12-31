/**
 * The signed-in user as an agent, and their Spotlights (phase426).
 *
 * The server is the record; the You tab asks it again each time it is shown,
 * unless it was read in the last half minute and nothing has changed since
 * (`oneAsk`, phase1601).
 * The last answer is kept on the phone (phase434) so MY SPOTLIGHTS is drawn
 * at once instead of a second later (owner, 2026-11-29: 「进入you new
 * spotlight 隔了一秒才出现」). It is kept per user: another account signed in
 * on the same phone never sees it, and signing out clears it.
 *
 * Their clients (phase1137) and the Community Picks made for them (phase888)
 * are read with the Spotlights and kept the same way.
 *
 * `known` is false until there is an answer for this user, so the tab can tell
 * "not an agent" from "not asked yet" and draw neither row meanwhile.
 */
import type { Client } from "@percho/shared/messages";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import {
	type AgentCard,
	type FilmListItem,
	type PickListItem,
	getAgent,
	listClients,
	listFilms,
} from "../lib/agent/api";
import { LISTS_FRESH_MS, oneAsk, readsAreOld } from "../lib/one-ask";

interface AgentState {
	/** Whose answer `agent` and `films` are. */
	userId: string | null;
	known: boolean;
	agent: AgentCard | null;
	films: FilmListItem[];
	/** Who waits first (phase1137). */
	clients: Client[];
	picks: PickListItem[];
	/**
	 * Read it all. Asked again before it has answered, it is the same read;
	 * asked again within half a minute of an answer, nothing is read (`oneAsk`).
	 */
	load: (userId: string) => Promise<void>;
	/** Read it all anew: after something was changed. True when the server answered. */
	reload: (userId: string) => Promise<boolean>;
	/** Read the clients and their lists again — after one is made, changed or deleted. */
	loadPicks: () => Promise<void>;
	/** This client's page is open: nothing of theirs is unread. */
	readClient: (key: string) => void;
	setAgent: (userId: string, a: AgentCard) => void;
	clear: () => void;
}

const NOTHING = {
	userId: null,
	known: false,
	agent: null,
	films: [],
	clients: [],
	picks: [],
};

export const useAgentStore = create<AgentState>()(
	persist(
		(set, get) => ({
			...NOTHING,
			load: oneAsk((userId) => get().reload(userId), LISTS_FRESH_MS),
			reload: async (userId) => {
				// Another account's answer is never shown, even for a moment.
				if (get().userId !== userId) {
					set({ ...NOTHING, userId });
				}
				const me = await getAgent();
				if (!me.ok) {
					// 403 is the answer "not an agent". Anything else (offline, a
					// server error) keeps what was known rather than hiding films.
					if (me.status === 403 || me.status === 401) {
						set({ ...NOTHING, userId, known: true });
					}
					// "Not an agent" is an answer; a session that ran out is not.
					return me.status === 403;
				}
				const [films, own] = await Promise.all([listFilms(), listClients()]);
				set({
					userId,
					known: true,
					agent: me.data.agent,
					films: films.ok ? films.data.films : get().films,
					clients: own.ok ? own.data.clients : get().clients,
					picks: own.ok ? own.data.picks : get().picks,
				});
				return films.ok && own.ok;
			},
			loadPicks: async () => {
				const own = await listClients();
				if (own.ok) set(own.data);
			},
			readClient: (key) =>
				set((s) => ({
					clients: s.clients.map((c) =>
						c.key === key ? { ...c, unread: false } : c,
					),
				})),
			setAgent: (userId, agent) => {
				// The photo and voice routes answer with the card alone; what the
				// last full answer said about sharing video stands (phase592).
				const before = get().userId === userId ? get().agent : null;
				const canShareVideo = agent.canShareVideo ?? before?.canShareVideo;
				const shareCard = agent.shareCard ?? before?.shareCard;
				set({
					userId,
					known: true,
					agent: {
						...agent,
						...(canShareVideo === undefined ? {} : { canShareVideo }),
						...(shareCard === undefined ? {} : { shareCard }),
					},
				});
			},
			clear: () => {
				// Signed in again within the half minute, it is all read anew.
				readsAreOld();
				set(NOTHING);
			},
		}),
		{
			name: "percho-v3:agent:v1",
			storage: createJSONStorage(() => AsyncStorage),
			partialize: (s) => ({
				userId: s.userId,
				known: s.known,
				agent: s.agent,
				films: s.films,
				clients: s.clients,
				picks: s.picks,
			}),
		},
	),
);
