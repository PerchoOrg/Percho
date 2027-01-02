/**
 * The Agent tab (phase890) — where an agent's people are. Laid out again in
 * phase1148 (owner 2026-12-22, over `/demos/messages-tab-v2` … `v5`: 「对于
 * agent 能不能界面再简化一点？能一目了然所有的clients 接近messages 但是有一些
 * agent的功能」, 「要不说community picks /my spotlights 并且右上角有个加号」,
 * and 「3」 for the two buttons), top to bottom:
 *
 *   · The title, and a green ＋ at its right: "New Community Picks" or "New
 *     Spotlight" (`PlusMenu`). The one green button on the page. The
 *     account's picture stood here until then, as on You; it is on You.
 *   · Two ways in, light grey so they do not read as things to make:
 *     "Community Picks" — every list, by state (`/agent/picks`) — and "My
 *     Spotlights" (`/agent/spotlights`). The Spotlights were a row of covers
 *     at this tab's foot, the lists three cards and "N more".
 *   · Messages: a row a person, whoever waits for an answer first — the
 *     agent's clients (phase1137; owner 2026-12-21: 「做」 on
 *     `/demos/agent-messages-v2`) and, told by an "Agent" tag, the agents the
 *     agent wrote to as a buyer would (`lib/agent/inbox.ts`). One list, under
 *     this name, since phase1151 (owner 2026-12-22, on his phone: 「clients -
 *     用 messages 更好？ 现在显示全部很长有没有办法分页？ you agent是干啥的 和
 *     message 可以合并吗」, then 「做」 on `/demos/messages-tab-v6`): "Clients"
 *     and "Your agent" were two lists until then. Seven rows, then "Show
 *     more", ten at a time. A row pulled left shows Unread and Archive; an
 *     archived one is found again behind "Archived" (`lib/messages/marks.ts`),
 *     a word with no count (owner 2026-12-23: 「Archived 不要显示数字」).
 *
 * An agent who has made nothing yet is pointed at the ＋ ("Start here"), until
 * the first tap on it (phase1526; owner 2026-12-30, on `/demos/hints-v1`:
 * 「按照你建议的做」). Until then a dark walk-through of three steps stood over
 * the tab on a first visit (phase989); the two ways in have their names on
 * them, and an empty list says what it is for.
 *
 * "Look up a home" was the second of two buttons here (phase977); Search
 * reads an address and a pasted link (owner: 「拿掉」).
 *
 * Only an agent's bar names this tab (`hooks/use-bar-tabs.ts`); anyone else
 * who reaches it is sent to You. The lists are read again each time it is
 * shown.
 */
import { Redirect, router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Hint } from "../../components/Hint";
import { InLanguage } from "../../components/Text";
import { AgentInbox } from "../../components/agent/AgentInbox";
import { PLUS_TAB, PlusButton } from "../../components/agent/PlusButton";
import { PlusMenu } from "../../components/agent/PlusMenu";
import { NoticesOff } from "../../components/messages/NoticesOff";
import { closeSwiped } from "../../components/messages/SwipeRow";
import { agentInbox, homesWaiting } from "../../lib/agent/inbox";
import { PICKS, SPOTLIGHT } from "../../lib/agent/words";
import { haptics } from "../../lib/haptics";
import { inboxRows } from "../../lib/messages/inbox";
import { setRowArchived, setRowUnread } from "../../lib/messages/mark-actions";
import { byArchive } from "../../lib/messages/marks";
import { useAgentStore } from "../../state/agent";
import { useAuthStore } from "../../state/auth";
import { useBuyerPicksStore } from "../../state/buyer-picks";
import { useInboxMarks, useMarks } from "../../state/inbox-marks";
import { useMessagesStore } from "../../state/messages";
import { useTutorialStore } from "../../state/tutorial";
import { colors, radii } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";

/** The page's top padding under the status bar. */
const TOP = 12;
/** The ＋'s list opens this far under the button. */
const MENU_GAP = 8;
/** Rows before "Show more", and how many each tap adds. */
const FIRST = 7;
const MORE = 10;

export default function AgentScreen() {
	const insets = useSafeAreaInsets();
	const session = useAuthStore((s) => s.session);
	const agentFor = useAgentStore((s) => s.userId);
	const known = useAgentStore((s) => s.known);
	const agent = useAgentStore((s) => s.agent);
	const clients = useAgentStore((s) => s.clients);
	const picks = useAgentStore((s) => s.picks);
	const films = useAgentStore((s) => s.films);
	const load = useAgentStore((s) => s.load);
	// The agent as somebody's client: what a buyer's Messages tab holds.
	const threads = useMessagesStore((s) => s.threads);
	const threadsFor = useMessagesStore((s) => s.userId);
	const loadThreads = useMessagesStore((s) => s.load);
	const sent = useBuyerPicksStore((s) => s.picks);
	const sentFor = useBuyerPicksStore((s) => s.userId);
	const loadSent = useBuyerPicksStore((s) => s.load);
	const [menu, setMenu] = useState(false);
	const [limit, setLimit] = useState(FIRST);

	const userId = session?.user.id ?? null;
	useFocusEffect(
		useCallback(() => {
			if (!userId) return;
			void load(userId);
			void loadThreads(userId);
			void loadSent(userId);
		}, [userId, load, loadThreads, loadSent]),
	);

	const own = agentFor !== null && agentFor === userId;
	const marks = useMarks(userId);
	const { shown, archived } = useMemo(
		() =>
			byArchive(
				agentInbox(
					clients,
					picks,
					// The agent as somebody's client.
					inboxRows(
						userId && threadsFor === userId ? threads : [],
						userId && sentFor === userId ? sent : [],
					),
					marks.unread,
					new Date(),
				),
				marks,
			),
		[userId, clients, picks, threads, threadsFor, sent, sentFor, marks],
	);
	const more = shown.length - limit;
	const setSeenHomes = useInboxMarks((s) => s.setSeenHomes);

	// Where to begin, for who has made nothing and not been told.
	const guideHydrated = useTutorialStore((s) => s.hydrated);
	const guideDone = useTutorialStore((s) => s.agentStepsDone);
	const finishGuide = useTutorialStore((s) => s.finishAgent);
	const toStart =
		guideHydrated && !guideDone && picks.length === 0 && films.length === 0;
	const [focused, setFocused] = useState(false);
	useFocusEffect(
		useCallback(() => {
			setFocused(true);
			return () => setFocused(false);
		}, []),
	);
	// Shown: the new homes to send are off the tab's count (phase1168). Their
	// clients' rows still say so, until they are sent or passed over.
	useEffect(() => {
		if (focused && own && userId) setSeenHomes(userId, homesWaiting(picks));
	}, [focused, own, userId, picks, setSeenHomes]);
	if (!session || (own && known && !agent))
		return <Redirect href="/(tabs)/you" />;
	if (!agent || !own) return <View style={styles.screen} />;

	return (
		<View style={styles.screen} onTouchStart={closeSwiped}>
			<ScrollView
				style={styles.screen}
				contentContainerStyle={{
					paddingTop: insets.top + TOP,
					paddingBottom: insets.bottom + 32,
					paddingHorizontal: 20,
				}}
			>
				<View style={styles.top}>
					<Text style={styles.title}>Agent</Text>
					<View style={styles.start}>
						{toStart ? (
							<Animated.View
								entering={FadeIn.duration(300)}
								exiting={FadeOut.duration(300)}
								pointerEvents="none"
							>
								<Hint line="Start here" arrow="right" on="page" low />
							</Animated.View>
						) : null}
						<PlusButton
							size={PLUS_TAB}
							onPress={() => {
								finishGuide();
								setMenu(true);
							}}
							accessibilityLabel="New"
						/>
					</View>
				</View>

				<View style={styles.pair}>
					<Pressable
						style={({ pressed }) => [styles.way, pressed && styles.down]}
						onPress={() => router.push("/agent/picks")}
						onPressIn={() => haptics.press()}
						accessibilityRole="button"
					>
						<Text style={styles.wayTxt}>{PICKS.one}</Text>
					</Pressable>
					<Pressable
						style={({ pressed }) => [styles.way, pressed && styles.down]}
						onPress={() => router.push("/agent/spotlights")}
						onPressIn={() => haptics.press()}
						accessibilityRole="button"
					>
						<Text style={styles.wayTxt}>{SPOTLIGHT.mine}</Text>
					</Pressable>
				</View>

				<View>
					<Text style={styles.head}>Messages</Text>
					{shown.length > 0 ? (
						<InLanguage lang="en">
							<NoticesOff
								line="Notifications are off. You won't hear when clients write."
								inList
							/>
						</InLanguage>
					) : null}
					{shown.length + archived.length > 0 ? (
						<AgentInbox
							rows={shown.slice(0, limit)}
							onArchive={(r, on) => setRowArchived(session.user.id, r.mark, on)}
							onUnread={(r, on) =>
								setRowUnread(
									session.user.id,
									r.mark,
									on,
									r.unreadThere ? r.read : null,
								)
							}
							foot={
								more > 0 || archived.length > 0 ? (
									<View
										style={[styles.foot, shown.length > 0 && styles.footRule]}
									>
										{more > 0 ? (
											<Pressable
												onPress={() => setLimit(limit + MORE)}
												hitSlop={10}
												accessibilityRole="button"
											>
												<Text style={styles.showMore}>Show more</Text>
											</Pressable>
										) : (
											<View />
										)}
										{archived.length > 0 ? (
											<Pressable
												onPress={() => router.push("/messages/archived")}
												hitSlop={10}
												accessibilityRole="button"
											>
												<Text style={styles.archived}>Archived ›</Text>
											</Pressable>
										) : null}
									</View>
								) : null
							}
						/>
					) : (
						<Text style={styles.empty}>
							Pick communities for a client and send them one link. You’ll see
							which ones they like.
						</Text>
					)}
				</View>
			</ScrollView>
			<PlusMenu
				visible={menu}
				top={insets.top + TOP + PLUS_TAB + MENU_GAP}
				onClose={() => setMenu(false)}
				items={[
					{ label: PICKS.add, onPress: () => router.push("/agent/picks/new") },
					{ label: SPOTLIGHT.add, onPress: () => router.push("/agent/new") },
					// How a client is connected before any list is sent (phase1636).
					{ label: "My QR code", onPress: () => router.push("/agent/code") },
				]}
			/>
		</View>
	);
}

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: colors.bg },
	/** As the You tab's: same paddings, same row, same gap under it. */
	top: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "space-between",
		marginBottom: 12,
	},
	title: { ...textStyles.title1, color: colors.ink },
	/** The hint and the ＋ it points at. */
	start: { flexDirection: "row", alignItems: "center", gap: 9 },
	pair: { flexDirection: "row", gap: 10 },
	/** A way in, not a thing to make: grey, with the page's own ink. */
	way: {
		flex: 1,
		backgroundColor: colors.surface2,
		borderRadius: radii.btn,
		minHeight: 52,
		alignItems: "center",
		justifyContent: "center",
	},
	wayTxt: { ...textStyles.headline, color: colors.ink },
	down: { opacity: 0.8 },
	head: {
		...textStyles.sectionHead,
		color: colors.ink,
		marginTop: 26,
		marginBottom: 10,
	},
	empty: { ...textStyles.footnote, color: colors.ink2 },
	foot: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "space-between",
		minHeight: 46,
		paddingHorizontal: 14,
	},
	footRule: {
		borderTopWidth: StyleSheet.hairlineWidth,
		borderTopColor: colors.border,
	},
	showMore: { ...textStyles.footnote, fontWeight: "600", color: colors.accent },
	archived: { ...textStyles.footnote, color: colors.ink2 },
});
