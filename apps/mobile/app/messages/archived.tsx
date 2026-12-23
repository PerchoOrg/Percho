/**
 * `/messages/archived` — the rows pulled out of the list (phase1151): a
 * buyer's from the Messages tab, an agent's from the Agent tab. A row opens
 * as it does there; pulled left it shows Unarchive and Delete. One that moves
 * again — a new message, a new list — has left this page by itself
 * (`lib/messages/marks.ts`).
 *
 * Delete (phase1154; owner 2026-12-23: 「进去之后滑动应该可以删除」) is asked
 * about first and takes the row off this phone's lists. It deletes nothing
 * on the server: the other person keeps the conversation, and if they write
 * again it is back, whole.
 * An agent's is in English, as the tab it is opened from.
 */
import { router, useFocusEffect } from "expo-router";
import { useCallback, useMemo } from "react";
import {
	Alert as NativeAlert,
	ScrollView,
	StyleSheet,
	View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { InLanguage, Text } from "../../components/Text";
import { AgentInbox } from "../../components/agent/AgentInbox";
import { Inbox } from "../../components/messages/Inbox";
import { closeSwiped } from "../../components/messages/SwipeRow";
import { PageBar, PageTitle } from "../../components/page-bar/PageBar";
import {
	COLLAPSE_SCROLL_THROTTLE,
	usePageCollapse,
} from "../../hooks/use-page-collapse";
import { agentInbox } from "../../lib/agent/inbox";
import { Alert } from "../../lib/lang/alert";
import { inboxRows } from "../../lib/messages/inbox";
import {
	deleteRow,
	setRowArchived,
	setRowUnread,
} from "../../lib/messages/mark-actions";
import { byArchive } from "../../lib/messages/marks";
import { firstName } from "../../lib/messages/thread";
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
		() => byArchive(theirs, marks).archived,
		[theirs, marks],
	);
	const agents = useMemo(
		() =>
			isAgent
				? byArchive(
						agentInbox(clients, lists, theirs, marks.unread, new Date()),
						marks,
					).archived
				: [],
		[isAgent, clients, lists, theirs, marks],
	);
	const none = isAgent ? agents.length === 0 : buyers.length === 0;

	/** Asked first; an agent's box is in English, as their screens are. */
	const confirmDelete = (name: string, mark: string) => {
		if (!userId) return;
		(isAgent ? NativeAlert : Alert).alert(
			"Delete this conversation?",
			`It is removed from your messages. ${firstName(name)} still has it.`,
			[
				{ text: "Cancel", style: "cancel" },
				{
					text: "Delete",
					style: "destructive",
					onPress: () => deleteRow(userId, mark),
				},
			],
		);
	};

	const page = (
		<View style={styles.screen} onTouchStart={closeSwiped}>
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
						onDelete={(r) => confirmDelete(r.name, r.mark)}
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
						onDelete={(r) => confirmDelete(r.name, r.mark)}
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
