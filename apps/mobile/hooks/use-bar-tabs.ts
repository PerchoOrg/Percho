/**
 * Which tab bar the signed-in user gets (phase890): an agent's five, with a
 * count on Agent of the new homes waiting to be sent across their open
 * Community Picks lists (phase894; owner: N1 off `/demos/client-picks-v3`);
 * else the buyer's four. The agent's card and lists are the ones the agent
 * store keeps (read at sign-in and on the Agent and You tabs), so the bar is
 * drawn at once from what the phone last knew.
 */
import { useMemo } from "react";
import { AGENT_TABS, APP_TABS, type TabItem } from "../components/TabBar";
import { useAgentStore } from "../state/agent";
import { useAuthStore } from "../state/auth";

const NONE: Readonly<Record<string, number>> = {};

export function useBarTabs(): {
	tabs: readonly TabItem[];
	badges: Readonly<Record<string, number>>;
} {
	const userId = useAuthStore((s) => s.session?.user.id ?? null);
	const agentFor = useAgentStore((s) => s.userId);
	const agent = useAgentStore((s) => s.agent);
	const waiting = useAgentStore((s) =>
		s.picks.reduce((n, p) => n + (p.closed ? 0 : p.newHomes), 0),
	);
	const isAgent = agent !== null && userId !== null && agentFor === userId;
	return useMemo(
		() =>
			isAgent
				? { tabs: AGENT_TABS, badges: waiting > 0 ? { agent: waiting } : NONE }
				: { tabs: APP_TABS, badges: NONE },
		[isAgent, waiting],
	);
}
