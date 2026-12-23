/**
 * Which tab bar the signed-in user gets, and what waits on it. The fourth tab
 * is where people are: Messages for a buyer (phase1148; owner 2026-12-22:
 * 「方案a比较好」 off `/demos/messages-tab-v1`), Agent for an agent (phase890).
 *
 *   · Messages counts the conversations with an unread message. The count
 *     was on You while the conversations were a section of that tab.
 *   · Agent counts the clients waiting for an answer (phase1137), the new
 *     homes to send that came since the tab was last shown (phase1168; every
 *     one not sent, looked at or not, from phase894 until then), and the
 *     agent's own unread conversations with other agents, which are on that
 *     tab too.
 *
 * A row marked unread by hand counts as well (phase1151): the mark is the
 * phone's own (`state/inbox-marks.ts`), and it is there to be reminded by. A
 * row archived or deleted does not, until it is back in the list (phase1168).
 *
 * All of it is what the stores keep (read at sign-in and when a tab is
 * shown), so the bar is drawn at once from what the phone last knew.
 */
import { useMemo } from "react";
import { AGENT_TABS, APP_TABS, type TabItem } from "../components/TabBar";
import { clientsWaiting } from "../lib/agent/inbox";
import { inboxRows, unreadRows } from "../lib/messages/inbox";
import type { BuyerPick } from "../lib/you/agent-picks";
import { useAgentStore } from "../state/agent";
import { useAuthStore } from "../state/auth";
import { useBuyerPicksStore } from "../state/buyer-picks";
import { useMarks } from "../state/inbox-marks";
import { useMessagesStore } from "../state/messages";

const NONE: Readonly<Record<string, number>> = {};
const NO_PICKS: readonly BuyerPick[] = [];

export function useBarTabs(): {
	tabs: readonly TabItem[];
	badges: Readonly<Record<string, number>>;
} {
	const userId = useAuthStore((s) => s.session?.user.id ?? null);
	const agentFor = useAgentStore((s) => s.userId);
	const agent = useAgentStore((s) => s.agent);
	const marks = useMarks(userId);
	const sent = useBuyerPicksStore((s) =>
		s.userId === userId ? s.picks : NO_PICKS,
	);
	const isAgent = agent !== null && userId !== null && agentFor === userId;
	const waiting = useAgentStore((s) =>
		clientsWaiting(s.clients, s.picks, marks),
	);
	const unread = useMessagesStore((s) =>
		userId !== null
			? unreadRows(inboxRows(s.userId === userId ? s.threads : [], sent), marks)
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
