/**
 * Which tab bar the signed-in user gets (phase890): an agent's five, with a
 * red dot on Agent while a Community Picks list has new homes to send; else
 * the buyer's four. The agent's card and lists are the ones the agent store
 * keeps (read at sign-in and on the Agent and You tabs), so the bar is drawn
 * at once from what the phone last knew.
 */
import { useMemo } from "react";
import { AGENT_TABS, APP_TABS, type TabItem } from "../components/TabBar";
import { useAgentStore } from "../state/agent";
import { useAuthStore } from "../state/auth";

const NONE: readonly string[] = [];
const WAITING: readonly string[] = ["agent"];

export function useBarTabs(): {
	tabs: readonly TabItem[];
	dots: readonly string[];
} {
	const userId = useAuthStore((s) => s.session?.user.id ?? null);
	const agentFor = useAgentStore((s) => s.userId);
	const agent = useAgentStore((s) => s.agent);
	const waiting = useAgentStore((s) =>
		s.picks.some((p) => !p.closed && p.newHomes > 0),
	);
	const isAgent = agent !== null && userId !== null && agentFor === userId;
	return useMemo(
		() =>
			isAgent
				? { tabs: AGENT_TABS, dots: waiting ? WAITING : NONE }
				: { tabs: APP_TABS, dots: NONE },
		[isAgent, waiting],
	);
}
