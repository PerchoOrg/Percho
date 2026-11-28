/**
 * The signed-in user as an agent, and their Spotlights (phase426).
 *
 * Not persisted: the server is the record, and the You tab reloads it each
 * time it is shown. `known` is false until the first answer, so the tab can
 * tell "not an agent" from "not asked yet" and draw neither row meanwhile.
 */
import { create } from "zustand";
import {
	type AgentCard,
	type FilmListItem,
	getAgent,
	listFilms,
} from "../lib/agent/api";

interface AgentState {
	known: boolean;
	agent: AgentCard | null;
	films: FilmListItem[];
	load: () => Promise<void>;
	setAgent: (a: AgentCard) => void;
	clear: () => void;
}

export const useAgentStore = create<AgentState>((set) => ({
	known: false,
	agent: null,
	films: [],
	load: async () => {
		const me = await getAgent();
		if (!me.ok) {
			// 403 is the answer "not an agent". Anything else (offline, a server
			// error) keeps what was known rather than hiding an agent's films.
			if (me.status === 403 || me.status === 401)
				set({ known: true, agent: null, films: [] });
			return;
		}
		const films = await listFilms();
		set({
			known: true,
			agent: me.data.agent,
			films: films.ok ? films.data.films : [],
		});
	},
	setAgent: (agent) => set({ known: true, agent }),
	clear: () => set({ known: false, agent: null, films: [] }),
}));
