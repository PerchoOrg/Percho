/**
 * Which accounts have answered "agent or buyer?" on this phone (phase506).
 * Held in memory as well as on disk: the answer has to be known the instant
 * the question's screen leaves, or the gate would ask again behind it.
 */
import { create } from "zustand";
import { markAnswered, readAnswered } from "../lib/agent/role-ask";

interface RoleAskState {
	/** Null until the phone's list has been read. */
	answered: string[] | null;
	read: () => Promise<void>;
	mark: (userId: string) => void;
}

export const useRoleAsk = create<RoleAskState>()((set, get) => ({
	answered: null,
	read: async () => {
		if (get().answered === null) set({ answered: await readAnswered() });
	},
	mark: (userId) => {
		set({ answered: [...new Set([...(get().answered ?? []), userId])] });
		void markAnswered(userId);
	},
}));
