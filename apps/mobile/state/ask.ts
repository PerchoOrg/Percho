/**
 * Whom the sheet at `/ask` writes to, and about which place (phase1136): set
 * by `contactAgent` as it opens the sheet. Kept in memory only.
 */
import { create } from "zustand";
import type { SpotlightBy } from "../lib/feed/card-types";

/** The community the buyer asks from. */
export type AskPlace = {
	id: string;
	name: string;
	/** "Suwanee, GA" */
	where: string;
	cover: string | null;
};

export type AskAgent = SpotlightBy & { agentId: string };

interface AskState {
	agent: AskAgent | null;
	place: AskPlace | null;
	ask: (agent: AskAgent, place: AskPlace | null) => void;
}

export const useAskStore = create<AskState>()((set) => ({
	agent: null,
	place: null,
	ask: (agent, place) => set({ agent, place }),
}));
