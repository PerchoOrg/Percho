/**
 * Where this phone is in an agent's way in (phase876) — see
 * `lib/agent/role-ask.ts`. Held in memory as well as on disk: the stage has
 * to be known the instant a step's screen leaves, or the gate would put the
 * step back behind it.
 */
import { create } from "zustand";
import { type RoleStage, readRole, writeRole } from "../lib/agent/role-ask";
import { trackUsage } from "../lib/usage/track";

interface RoleAskState {
	/** Null until the phone's answer has been read. */
	stage: RoleStage | null;
	read: () => Promise<void>;
	set: (stage: RoleStage) => void;
}

export const useRoleAsk = create<RoleAskState>()((set, get) => ({
	stage: null,
	read: async () => {
		if (get().stage === null) set({ stage: await readRole() });
	},
	set: (stage) => {
		set({ stage });
		void writeRole(stage);
	},
}));

/**
 * "I'm a real estate agent", tapped on one of its three rows (phase1514).
 * The phone owes the agent's steps from here, and `RoleGate` puts the first
 * over wherever the row was; sign-in, which the gate never covers, turns
 * into that step itself (`app/auth.tsx`).
 */
export function startAgent(from: "question" | "you" | "sign-in"): void {
	trackUsage({ type: "role_pick", role: "agent", from });
	useRoleAsk.getState().set("agent");
}
