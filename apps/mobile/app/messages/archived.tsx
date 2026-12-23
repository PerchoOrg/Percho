/**
 * `/messages/archived` — the rows pulled out of the list (phase1151): a
 * buyer's from the Messages tab, an agent's from the Agent tab. A row opens
 * as it does there; pulled left it goes back. One that moves again — a new
 * message, a new list — has left this page by itself (`lib/messages/marks.ts`).
 * An agent's is in English, as the tab it is opened from.
 */
import { router, useFocusEffect } from "expo-router";
import { useCallback, useMemo } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { InLanguage, Text } from "../../components/Text";
import { AgentInbox } from "../../components/agent/AgentInbox";
import { Inbox } from "../../components/messages/Inbox";
import { PageBar, PageTitle } from "../../components/page-bar/PageBar";
import {
	COLLAPSE_SCROLL_THROTTLE,
	usePageCollapse,
} from "../../hooks/use-page-collapse";
import { agentInbox } from "../../lib/agent/inbox";
import { inboxRows } from "../../lib/messages/inbox";
import { setRowArchived, setRowUnread } from "../../lib/messages/mark-actions";
import { byArchive } from "../../lib/messages/marks";
import { useAgentStore } from "../../state/agent";
import { useAuthStore } from "../../state/auth";
import { useBuyerPicksStore } from "../../state/buyer-picks";
import { useMarks } from "../../state/inbox-marks";
import { useMessagesStore } from "../../state/messages";
import { colors } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";

const TITLE = "Archived";

export default function ArchivedScreen() {
	const insets = useSafeAreaInsets();
	const { collapsed, onScroll, onTitleLayout } = usePageCollapse();
	const userId = useAuthStore((s) => s.session?.user.id ?? null);
	const agentFor = useAgentStore((s) => s.userId);
	const isAgent = useAgentStore((s) => s.agent !== null) && agentFor === userId;
	const clients = useAgentStore((s) => s.clients);
	const lists = useAgentStore((s) => s.picks);
	const loadAgent = useAgentStore((s) => s.load);
	const threads = useMessagesStore((s) => s.threads);
	const threadsFor = useMessagesStore((s) => s.userId);
	const loadThreads = useMessagesStore((s) => s.load);
	const picks = useBuyerPicksStore((s) => s.picks);
	const picksFor = useBuyerPicksStore((s) => s.userId);
	const loadPicks = useBuyerPicksStore((s) => s.load);
	const marks = useMarks(userId);

	useFocusEffect(
		useCallback(() => {
			if (!userId) return;
			if (isAgent) void loadAgent(userId);
			void loadThreads(userId);
			void loadPicks(userId);
		}, [userId, isAgent, loadAgent, loadThreads, loadPicks]),
	);

	const theirs = useMemo(
		() =>
			inboxRows(
				userId && threadsFor === userId ? threads : [],
				userId && picksFor === userId ? picks : [],
			),
		[userId, threads, threadsFor, picks, picksFor],
	);
	const buyers = useMemo(
		() => byArchive(theirs, marks.archived).archived,
		[theirs, marks.archived],
	);
	const agents = useMemo(
		() =>
			isAgent
				? byArchive(
						agentInbox(clients, lists, theirs, marks.unread, new Date()),
						marks.archived,
					).archived
				: [],
		[isAgent, clients, lists, theirs, marks.unread, marks.archived],
	);
	const none = isAgent ? agents.length === 0 : buyers.length === 0;

	const page = (
		<View style={styles.screen}>
			<PageBar
				onBack={() => router.back()}
				title={TITLE}
				collapsed={collapsed}
			/>
			<ScrollView
				contentContainerStyle={[
					styles.body,
					{ paddingBottom: insets.bottom + 24 },
				]}
				onScroll={onScroll}
				scrollEventThrottle={COLLAPSE_SCROLL_THROTTLE}
			>
				<PageTitle flush onLayout={onTitleLayout}>
					{TITLE}
				</PageTitle>
				<View style={styles.gap} />
				{!userId || none ? (
					<Text style={styles.empty}>Nothing archived.</Text>
				) : isAgent ? (
					<AgentInbox
						rows={agents}
						archived
						onArchive={(r, on) => setRowArchived(userId, r.mark, on)}
						onUnread={(r, on) =>
							setRowUnread(userId, r.mark, on, r.unreadThere ? r.read : null)
						}
					/>
				) : (
					<Inbox
						rows={buyers}
						unread={marks.unread}
						archived
						onArchive={(r, on) => setRowArchived(userId, r.mark, on)}
						onUnread={(r, on) =>
							setRowUnread(
								userId,
								r.mark,
								on,
								r.thread?.unread ? { thread: r.thread.id } : null,
							)
						}
					/>
				)}
			</ScrollView>
		</View>
	);
	return isAgent ? <InLanguage lang="en">{page}</InLanguage> : page;
}

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: colors.bg },
	body: { paddingHorizontal: 20 },
	/** Under the large title. */
	gap: { height: 14 },
	empty: { ...textStyles.footnote, color: colors.ink2 },
});
