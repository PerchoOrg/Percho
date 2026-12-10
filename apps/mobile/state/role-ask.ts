/**
 * Where this phone is in "agent or buyer?" (phase876) — see
 * `lib/agent/role-ask.ts`. Held in memory as well as on disk: the answer has
 * to be known the instant a step's screen leaves, or the gate would put the
 * step back behind it.
 */
import { create } from "zustand";
import { type RoleStage, readRole, writeRole } from "../lib/agent/role-ask";

interface RoleAskState {
	/** Null until the phone's answer has been read. */
	stage: RoleStage | null;
	legacy: string[];
	read: () => Promise<void>;
	set: (stage: RoleStage) => void;
}

export const useRoleAsk = create<RoleAskState>()((set, get) => ({
	stage: null,
	legacy: [],
	read: async () => {
		if (get().stage === null) set(await readRole());
	},
	set: (stage) => {
		set({ stage });
		void writeRole(stage);
	},
}));
