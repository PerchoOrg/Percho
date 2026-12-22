/**
 * The Messages tab (phase1148; owner 2026-12-22: 「方案a比较好」 off
 * `/demos/messages-tab-v1`) — a buyer's conversations with agents and the
 * Community Picks agents sent them, one row an agent, whichever moved last
 * first (`components/messages/Inbox.tsx`). Both were sections at the top of
 * the You tab until now (phase912, phase1137), where the bar did not say the
 * app has messages; the unread count is on this tab's icon.
 *
 * With nothing yet, the tab says what it is for and names the agents whose
 * films the buyer liked, each with a Message button that opens the sheet an
 * agent's button on a card does (`app/ask.tsx`). Signing in is asked there,
 * at Send, as everywhere.
 *
 * An agent's bar has the Agent tab in this place (`hooks/use-bar-tabs.ts`):
 * their clients are there, and so are the rows this tab would draw for them.
 */
import { useFocusEffect } from "expo-router";
import { useCallback, useMemo, useState } from "react";
import {
	Text as NativeText,
	Pressable,
	ScrollView,
	StyleSheet,
	View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Face } from "../../components/Face";
import { Text } from "../../components/Text";
import { Inbox } from "../../components/messages/Inbox";
import { wholePool } from "../../hooks/use-feed-pool";
import { askPlace, contactAgent } from "../../lib/agent/contact";
import type { CommunityCardV3 } from "../../lib/feed/card-types";
import { haptics } from "../../lib/haptics";
import { inboxRows, likedAgents } from "../../lib/messages/inbox";
import { firstName } from "../../lib/messages/thread";
import { useAuthStore } from "../../state/auth";
import { useBuyerPicksStore } from "../../state/buyer-picks";
import { useMessagesStore } from "../../state/messages";
import { useSavedStore } from "../../state/saved";
import { colors, radii } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";

const NO_CARDS: readonly CommunityCardV3[] = [];

export default function MessagesTab() {
	const insets = useSafeAreaInsets();
	const userId = useAuthStore((s) => s.session?.user.id ?? null);
	const threads = useMessagesStore((s) => s.threads);
	const threadsFor = useMessagesStore((s) => s.userId);
	const loadThreads = useMessagesStore((s) => s.load);
	const picks = useBuyerPicksStore((s) => s.picks);
	const picksFor = useBuyerPicksStore((s) => s.userId);
	const loadPicks = useBuyerPicksStore((s) => s.load);
	const saved = useSavedStore((s) => s.items);
	// The films the feed has read: nothing is asked for here.
	const [cards, setCards] = useState(NO_CARDS);

	useFocusEffect(
		useCallback(() => {
			setCards(wholePool()?.communities ?? NO_CARDS);
			if (!userId) return;
			void loadThreads(userId);
			void loadPicks(userId);
		}, [userId, loadThreads, loadPicks]),
	);

	const rows = useMemo(
		() =>
			inboxRows(
				userId && threadsFor === userId ? threads : [],
				userId && picksFor === userId ? picks : [],
			),
		[userId, threads, threadsFor, picks, picksFor],
	);
	const agents = useMemo(
		() =>
			rows.length > 0
				? []
				: likedAgents(
						cards,
						saved.map((s) => s.id),
					),
		[rows.length, cards, saved],
	);

	return (
		<ScrollView
			style={styles.screen}
			contentContainerStyle={{
				paddingTop: insets.top + 12,
				paddingBottom: insets.bottom + 32,
				paddingHorizontal: 20,
			}}
		>
			<View style={styles.top}>
				<Text style={styles.title}>Messages</Text>
			</View>
			{rows.length > 0 ? (
				<Inbox rows={rows} />
			) : (
				<>
					<View style={styles.none}>
						<Text style={styles.noneHead}>No messages yet</Text>
						<Text style={styles.noneLine}>
							Ask an agent what the video doesn’t show.
						</Text>
					</View>
					{agents.length > 0 ? (
						<>
							<Text style={styles.head}>Agents for places you liked</Text>
							<View style={styles.card}>
								{agents.map(({ agent, places }, i) => (
									<View
										key={agent.agentId}
										style={[styles.row, i === 0 && styles.rowFirst]}
									>
										<Face
											name={agent.name}
											photoUrl={agent.photoUrl}
											size={44}
										/>
										<View style={styles.text}>
											<NativeText style={styles.name} numberOfLines={1}>
												{firstName(agent.name)}
											</NativeText>
											<NativeText style={styles.places} numberOfLines={2}>
												{places.map((p) => p.name).join(" · ")}
											</NativeText>
										</View>
										<Pressable
											style={({ pressed }) => [
												styles.message,
												pressed && styles.down,
											]}
											onPress={() =>
												contactAgent(
													agent,
													places[0] ? askPlace(places[0]) : null,
												)
											}
											onPressIn={() => haptics.press()}
											accessibilityRole="button"
										>
											<Text style={styles.messageTxt}>Message</Text>
										</Pressable>
									</View>
								))}
							</View>
						</>
					) : null}
				</>
			)}
		</ScrollView>
	);
}

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: colors.bg },
	/** As the You tab's: the same row, the same gap under it. */
	top: {
		flexDirection: "row",
		alignItems: "center",
		minHeight: 38,
		marginBottom: 12,
	},
	title: { ...textStyles.title1, color: colors.ink },
	none: { alignItems: "center", paddingTop: 54, paddingBottom: 12 },
	noneHead: { ...textStyles.sectionHead, color: colors.ink },
	noneLine: {
		...textStyles.body,
		color: colors.ink2,
		textAlign: "center",
		marginTop: 8,
	},
	head: {
		...textStyles.sectionHead,
		color: colors.ink,
		marginTop: 22,
		marginBottom: 10,
	},
	card: {
		backgroundColor: colors.surface,
		borderRadius: radii.tile,
		borderWidth: StyleSheet.hairlineWidth,
		borderColor: colors.border,
		paddingHorizontal: 14,
		paddingVertical: 4,
	},
	row: {
		flexDirection: "row",
		alignItems: "center",
		gap: 12,
		paddingVertical: 10,
		borderTopWidth: StyleSheet.hairlineWidth,
		borderTopColor: colors.border,
	},
	rowFirst: { borderTopWidth: 0 },
	text: { flex: 1, minWidth: 0, gap: 2 },
	name: { ...textStyles.headline, color: colors.ink },
	places: { ...textStyles.footnote, color: colors.ink2 },
	message: {
		backgroundColor: colors.cta,
		borderRadius: 18,
		minHeight: 36,
		paddingHorizontal: 16,
		alignItems: "center",
		justifyContent: "center",
	},
	messageTxt: {
		...textStyles.footnote,
		fontWeight: "600",
		color: colors.onCard,
	},
	down: { opacity: 0.8 },
});
