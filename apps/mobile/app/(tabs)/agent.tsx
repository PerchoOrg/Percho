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
 * "Look up a home" was the second of two buttons here (phase977); Search
 * reads an address and a pasted link (owner: 「拿掉」).
 *
 * Only an agent's bar names this tab (`hooks/use-bar-tabs.ts`); anyone else
 * who reaches it is sent to You. The lists are read again each time it is
 * shown.
 */
import { Redirect, router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AgentInbox } from "../../components/agent/AgentInbox";
import {
	AgentTutorial,
	type AgentTutorialBoxes,
} from "../../components/agent/AgentTutorial";
import { PLUS_TAB, PlusButton } from "../../components/agent/PlusButton";
import { PlusMenu } from "../../components/agent/PlusMenu";
import { closeSwiped } from "../../components/messages/SwipeRow";
import { agentInbox, homesWaiting } from "../../lib/agent/inbox";
import type { AgentTutorialTarget } from "../../lib/agent/tutorial";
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

/** How long the tab is let settle before its controls are measured for the walk-through. */
const GUIDE_SETTLE_MS = 400;
/** A lit window stops this far above the page's foot, so its words fit under the dots. */
const GUIDE_FOOT = 96;
/**
 * The tallest a lit window is: the clients are lit down to about their first
 * rows, so the words' panel has room beside the window (phase994).
 */
const GUIDE_WINDOW_MAX = 240;

export default function AgentScreen() {
	const insets = useSafeAreaInsets();
	const session = useAuthStore((s) => s.session);
	const agentFor = useAgentStore((s) => s.userId);
	const known = useAgentStore((s) => s.known);
	const agent = useAgentStore((s) => s.agent);
	const clients = useAgentStore((s) => s.clients);
	const picks = useAgentStore((s) => s.picks);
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

	// The first-visit walk-through (phase989): its controls, measured where
	// they are drawn once the tab has settled, in the page's coordinates.
	const rootRef = useRef<View>(null);
	const newRef = useRef<View>(null);
	const madeRef = useRef<View>(null);
	const clientsRef = useRef<View>(null);
	const guideHydrated = useTutorialStore((s) => s.hydrated);
	const guideDone = useTutorialStore((s) => s.agentStepsDone);
	const finishGuide = useTutorialStore((s) => s.finishAgent);
	const [guide, setGuide] = useState<AgentTutorialBoxes | null>(null);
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
	const ready = own && agent !== null;
	useEffect(() => {
		if (!focused || !guideHydrated || guideDone || !ready || guide) return;
		const t = setTimeout(() => {
			rootRef.current?.measureInWindow((rx, ry, _rw, rh) => {
				const refs: [AgentTutorialTarget, typeof newRef][] = [
					["new", newRef],
					["made", madeRef],
					["clients", clientsRef],
				];
				const out: AgentTutorialBoxes = {};
				let pending = refs.length;
				const settle = () => {
					pending -= 1;
					if (pending === 0) setGuide(out);
				};
				for (const [target, ref] of refs) {
					if (!ref.current) {
						settle();
						continue;
					}
					ref.current.measureInWindow((x, y, width, height) => {
						const top = y - ry;
						// On the page, and cut to it: a long list of clients is lit
						// down to where the words still fit below it.
						if (width > 0 && height > 0 && top >= 0 && top < rh - GUIDE_FOOT) {
							out[target] = {
								x: x - rx,
								y: top,
								width,
								height: Math.min(
									height,
									rh - GUIDE_FOOT - top,
									GUIDE_WINDOW_MAX,
								),
							};
						}
						settle();
					});
				}
			});
		}, GUIDE_SETTLE_MS);
		return () => clearTimeout(t);
	}, [focused, guideHydrated, guideDone, ready, guide]);
	if (!session || (own && known && !agent))
		return <Redirect href="/(tabs)/you" />;
	if (!agent || !own) return <View style={styles.screen} />;

	return (
		<View
			ref={rootRef}
			style={styles.screen}
			collapsable={false}
			onTouchStart={closeSwiped}
		>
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
					<View ref={newRef} collapsable={false}>
						<PlusButton
							size={PLUS_TAB}
							onPress={() => setMenu(true)}
							accessibilityLabel="New"
						/>
					</View>
				</View>

				<View ref={madeRef} style={styles.pair} collapsable={false}>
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

				{/* The list, as one box for the walk-through. */}
				<View ref={clientsRef} collapsable={false}>
					<Text style={styles.head}>Messages</Text>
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
				]}
			/>
			{guide && Object.keys(guide).length > 0 ? (
				<AgentTutorial
					boxes={guide}
					onDone={() => {
						finishGuide();
						setGuide(null);
					}}
				/>
			) : null}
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
