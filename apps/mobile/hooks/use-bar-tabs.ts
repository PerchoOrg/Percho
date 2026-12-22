/**
 * Which tab bar the signed-in user gets, and what waits on it. The fourth tab
 * is where people are: Messages for a buyer (phase1148; owner 2026-12-22:
 * 「方案a比较好」 off `/demos/messages-tab-v1`), Agent for an agent (phase890).
 *
 *   · Messages counts the conversations with an unread message. The count
 *     was on You while the conversations were a section of that tab.
 *   · Agent counts the clients waiting for an answer (phase1137), the new
 *     homes waiting to be sent across their open Community Picks lists
 *     (phase894; owner: N1 off `/demos/client-picks-v3`), and the agent's own
 *     unread conversations with other agents, which are on that tab too.
 *
 * A row marked unread by hand counts as well (phase1151): the mark is the
 * phone's own (`state/inbox-marks.ts`), and it is there to be reminded by.
 *
 * All of it is what the stores keep (read at sign-in and when a tab is
 * shown), so the bar is drawn at once from what the phone last knew.
 */
import { useMemo } from "react";
import { AGENT_TABS, APP_TABS, type TabItem } from "../components/TabBar";
import { agentMark, clientMark } from "../lib/messages/marks";
import { useAgentStore } from "../state/agent";
import { useAuthStore } from "../state/auth";
import { useMarks } from "../state/inbox-marks";
import { useMessagesStore } from "../state/messages";

const NONE: Readonly<Record<string, number>> = {};

export function useBarTabs(): {
	tabs: readonly TabItem[];
	badges: Readonly<Record<string, number>>;
} {
	const userId = useAuthStore((s) => s.session?.user.id ?? null);
	const agentFor = useAgentStore((s) => s.userId);
	const agent = useAgentStore((s) => s.agent);
	const marked = useMarks(userId).unread;
	const isAgent = agent !== null && userId !== null && agentFor === userId;
	const waiting = useAgentStore(
		(s) =>
			s.clients.filter((c) => c.unread || marked[clientMark(c.key)]).length +
			s.picks.reduce((n, p) => n + (p.closed ? 0 : p.newHomes), 0),
	);
	const unread = useMessagesStore((s) =>
		userId !== null && s.userId === userId
			? s.threads.filter((t) => t.unread || marked[agentMark(t.agent.id)])
					.length
			: 0,
	);
	return useMemo(() => {
		const count = isAgent ? waiting + unread : unread;
		return {
			tabs: isAgent ? AGENT_TABS : APP_TABS,
			badges:
				count > 0 ? (isAgent ? { agent: count } : { messages: count }) : NONE,
		};
	}, [isAgent, waiting, unread]);
}
