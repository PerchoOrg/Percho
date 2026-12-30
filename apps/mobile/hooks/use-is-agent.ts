/**
 * Whether the person holding the phone is an agent: signed in, with an agent's
 * card of their own.
 *
 * The card is kept on the phone (`state/agent.ts`), the session is read a
 * moment after launch (`state/auth.ts`). Until it is, the kept card is taken at
 * its word (phase1500) — signing out clears it — so an agent's first screen and
 * bar are not drawn as a buyer's and then changed.
 */
import { useAgentStore } from "../state/agent";
import { useAuthStore } from "../state/auth";

export function useIsAgent(): boolean {
	const agent = useAgentStore((s) => s.agent !== null);
	const agentFor = useAgentStore((s) => s.userId);
	const authKnown = useAuthStore((s) => s.hydrated);
	const userId = useAuthStore((s) => s.session?.user.id ?? null);
	return agent && (!authKnown || (userId !== null && agentFor === userId));
}
