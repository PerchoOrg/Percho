/**
 * The Messages tab (phase1148; owner 2026-12-22: 「方案a比较好」 off
 * `/demos/messages-tab-v1`) — a buyer's conversations with agents and the
 * Community Picks agents sent them, one row an agent, whichever moved last
 * first (`components/messages/Inbox.tsx`). Both were sections at the top of
 * the You tab until then (phase912, phase1137), where the bar did not say the
 * app has messages; the unread count is on this tab's icon.
 *
 * With nothing yet, the tab says what it is for and has one way to an agent:
 * "Find an agent", which opens `/agents` — a search box over the agents with
 * a Spotlight on show (phase1151; owner: 「message是空的时候有没有办法搜索agent
 * 然后说话？」). The list was on this tab itself for a day; a page of its own
 * since phase1152 (「有点突兀 把它做到子页面 在message 里有个入口就行」). Once
 * there are rows the way in is the ＋ beside the title. Signing in is asked
 * at Send, as everywhere.
 *
 * A row pulled left is archived, and found again behind "Archived" under the
 * list (`lib/messages/marks.ts`).
 *
 * With no account, the agents' lists this phone opened are here all the same
 * (phase1643, `state/phone-picks.ts`), with the way to keep them under them.
 *
 * An agent's bar has the Agent tab in this place (`hooks/use-bar-tabs.ts`):
 * their clients are there, and so are the rows this tab would draw for them.
 */
import { router, useFocusEffect } from "expo-router";
import { useCallback, useMemo } from "react";
import {
	Text as NativeText,
	Pressable,
	ScrollView,
	StyleSheet,
	View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text } from "../../components/Text";
import { PLUS_TAB, PlusButton } from "../../components/agent/PlusButton";
import { Inbox } from "../../components/messages/Inbox";
import { NoticesOff } from "../../components/messages/NoticesOff";
import { closeSwiped } from "../../components/messages/SwipeRow";
import { OnThisPhone } from "../../components/picks/KeepList";
import { haptics } from "../../lib/haptics";
import { inboxRows } from "../../lib/messages/inbox";
import { setRowArchived, setRowUnread } from "../../lib/messages/mark-actions";
import { byArchive } from "../../lib/messages/marks";
import { useAuthStore } from "../../state/auth";
import { useBuyerPicksStore } from "../../state/buyer-picks";
import { useMarks } from "../../state/inbox-marks";
import { useMessagesStore } from "../../state/messages";
import { asBuyerPick, usePhonePicks } from "../../state/phone-picks";
import { colors, radii } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";

export default function MessagesTab() {
	const insets = useSafeAreaInsets();
	const userId = useAuthStore((s) => s.session?.user.id ?? null);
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
			void loadThreads(userId);
			void loadPicks(userId);
		}, [userId, loadThreads, loadPicks]),
	);

	const { shown, archived } = useMemo(
		() =>
			byArchive(
				inboxRows(
					userId && threadsFor === userId ? threads : [],
					userId && picksFor === userId ? picks : [],
				),
				marks,
			),
		[userId, threads, threadsFor, picks, picksFor, marks],
	);

	// On this phone alone; signed in, only until the account has them.
	const phone = usePhonePicks((s) => s.lists);
	const phoneRows = useMemo(
		() => inboxRows([], phone.map(asBuyerPick)),
		[phone],
	);
	const onPhone = shown.length === 0 && phoneRows.length > 0;

	return (
		<ScrollView
			style={styles.screen}
			onTouchStart={closeSwiped}
			contentContainerStyle={{
				paddingTop: insets.top + 12,
				paddingBottom: insets.bottom + 32,
				paddingHorizontal: 20,
			}}
		>
			<View style={styles.top}>
				<Text style={styles.title}>Messages</Text>
				{shown.length > 0 || onPhone ? (
					<PlusButton
						size={PLUS_TAB}
						onPress={() => router.push("/agents")}
						accessibilityLabel="Agents on Percho"
					/>
				) : null}
			</View>
			{shown.length > 0 && userId ? (
				<>
					<NoticesOff
						line="Notifications are off. You won't hear when an agent writes."
						inList
					/>
					<Inbox
						rows={shown}
						unread={marks.unread}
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
				</>
			) : onPhone ? (
				<Inbox
					rows={phoneRows}
					unread={{}}
					foot={userId ? null : <OnThisPhone lists={phone} />}
				/>
			) : (
				<View style={styles.none}>
					<Text style={styles.noneHead}>No messages yet</Text>
					<Text style={styles.noneLine}>
						Ask an agent what the video doesn’t show.
					</Text>
					<Pressable
						style={({ pressed }) => [styles.find, pressed && styles.down]}
						onPress={() => router.push("/agents")}
						onPressIn={() => haptics.press()}
						accessibilityRole="button"
					>
						<Text style={styles.findTxt}>Find an agent</Text>
					</Pressable>
				</View>
			)}
			{archived.length > 0 ? (
				<Pressable
					style={({ pressed }) => [styles.archived, pressed && styles.down]}
					onPress={() => router.push("/messages/archived")}
					accessibilityRole="button"
				>
					<Text style={styles.archivedTxt}>Archived</Text>
					<NativeText style={styles.archivedTxt}>›</NativeText>
				</Pressable>
			) : null}
		</ScrollView>
	);
}

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: colors.bg },
	/** As the You tab's: the same row, the same gap under it. */
	top: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "space-between",
		minHeight: PLUS_TAB,
		marginBottom: 12,
	},
	title: { ...textStyles.title1, color: colors.ink },
	none: { alignItems: "center", paddingTop: 54, paddingBottom: 4 },
	noneHead: { ...textStyles.sectionHead, color: colors.ink },
	noneLine: {
		...textStyles.body,
		color: colors.ink2,
		textAlign: "center",
		marginTop: 8,
	},
	/** A way in, as the Agent tab's two are: grey, the page's own ink. */
	find: {
		marginTop: 22,
		backgroundColor: colors.surface2,
		borderRadius: radii.btn,
		minHeight: 52,
		paddingHorizontal: 28,
		alignItems: "center",
		justifyContent: "center",
	},
	findTxt: { ...textStyles.headline, color: colors.ink },
	archived: {
		flexDirection: "row",
		justifyContent: "space-between",
		alignItems: "center",
		minHeight: 44,
		marginTop: 14,
		paddingHorizontal: 4,
	},
	archivedTxt: { ...textStyles.footnote, color: colors.ink2 },
	down: { opacity: 0.7 },
});
