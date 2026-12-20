/**
 * The Agent tab (phase890; laid out again in phase900 — owner: 「Can you
 * resign this page?」, then 「a 可以」 off the v4 design) — an agent's two
 * tools on one page, top to bottom:
 *
 *   · "Send picks to a client", first and largest.
 *   · When a list has new homes to send, one green line that says so and
 *     opens the screen that sends them — no hunting for which client.
 *   · A draft of Send picks, when one is waiting, to continue or discard.
 *   · Community Picks: every list, closed ones too, as cards (`PickRow`), new
 *     homes waiting first, then the latest; a filter by state above them
 *     (phase902; owner: 「closed也放到community picks部分 加一个filter by
 *     state」); See all past three.
 *   · My Spotlights: a row of tall covers led by "New spotlight" — every
 *     one of them, so the row is the whole list (phase1083; owner 2026-12-20:
 *     「全部按照推荐的做」 on `/demos/app-subtraction-v1` — its See all and the
 *     page behind it held the same films in a column).
 *
 * The header is the You tab's (title and the account's picture, nothing under
 * them). Only an agent's bar names this tab (`hooks/use-bar-tabs.ts`); anyone
 * else who reaches it is sent to You. The lists are read again each time it
 * is shown.
 */
import { Redirect, router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
	Image,
	Pressable,
	ScrollView,
	StyleSheet,
	Text,
	View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
	AgentTutorial,
	type AgentTutorialBoxes,
} from "../../components/agent/AgentTutorial";
import { DraftRow } from "../../components/agent/DraftRow";
import { PickRow } from "../../components/agent/PickRow";
import {
	type ListFilter,
	PicksFilter,
} from "../../components/agent/PicksFilter";
import {
	SpotlightTile,
	TILE_WIDTH,
} from "../../components/agent/SpotlightTile";
import { pickName, picksIn, picksInOrder } from "../../lib/agent/picks";
import type { AgentTutorialTarget } from "../../lib/agent/tutorial";
import { LOOKUP, PICKS, SPOTLIGHT } from "../../lib/agent/words";
import { haptics } from "../../lib/haptics";
import { nameInitials } from "../../lib/you/initial";
import { useAgentStore } from "../../state/agent";
import { useAuthStore } from "../../state/auth";
import { draftInProgress, usePicksDraft } from "../../state/picks-draft";
import { useTutorialStore } from "../../state/tutorial";
import { colors, explore, radii } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";

/** Lists shown in each group before See all. */
const FIRST = 3;

/** How long the tab is let settle before its controls are measured for the walk-through. */
const GUIDE_SETTLE_MS = 400;
/** A lit window stops this far above the page's foot, so its words fit under the dots. */
const GUIDE_FOOT = 96;
/**
 * The tallest a lit window is: the lists are lit down to about their first
 * card, so the words' panel has room beside the window (phase994).
 */
const GUIDE_WINDOW_MAX = 240;

export default function AgentScreen() {
	const insets = useSafeAreaInsets();
	const session = useAuthStore((s) => s.session);
	const agentFor = useAgentStore((s) => s.userId);
	const known = useAgentStore((s) => s.known);
	const agent = useAgentStore((s) => s.agent);
	const films = useAgentStore((s) => s.films);
	const picks = useAgentStore((s) => s.picks);
	const load = useAgentStore((s) => s.load);
	const draft = usePicksDraft((s) => s.draft);
	const resetDraft = usePicksDraft((s) => s.reset);
	const [filter, setFilter] = useState<ListFilter>("all");

	useFocusEffect(
		useCallback(() => {
			if (session) void load(session.user.id);
		}, [session, load]),
	);

	const own = agentFor !== null && agentFor === session?.user.id;

	// The first-visit walk-through (phase989): its controls, measured where
	// they are drawn once the tab has settled, in the page's coordinates.
	const rootRef = useRef<View>(null);
	const sendRef = useRef<View>(null);
	const lookRef = useRef<View>(null);
	const waitingRef = useRef<View>(null);
	const picksRef = useRef<View>(null);
	const spotRef = useRef<View>(null);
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
	const ready = own && agent !== null;
	useEffect(() => {
		if (!focused || !guideHydrated || guideDone || !ready || guide) return;
		const t = setTimeout(() => {
			rootRef.current?.measureInWindow((rx, ry, _rw, rh) => {
				const refs: [AgentTutorialTarget, typeof sendRef][] = [
					["send", sendRef],
					["look", lookRef],
					["waiting", waitingRef],
					["picks", picksRef],
					["spot", spotRef],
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
						// On the page, and cut to it: a long list of lists is lit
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

	const ordered = picksInOrder(picks);
	const open = ordered.filter((p) => !p.closed);
	const shown = picksIn(ordered, filter);
	const waiting = open.filter((p) => p.newHomes > 0);
	const userId = session.user.id;
	const hasDraft = draftInProgress(draft, userId);
	const homesWaiting = waiting.reduce((n, p) => n + p.newHomes, 0);
	const firstWaiting = waiting[0];

	return (
		<View ref={rootRef} style={styles.screen} collapsable={false}>
			<ScrollView
				style={styles.screen}
				contentContainerStyle={{
					paddingTop: insets.top + 12,
					paddingBottom: insets.bottom + 32,
					paddingHorizontal: 20,
				}}
			>
				{/* The You tab's header: the title and the account's picture. */}
				<View style={styles.top}>
					<Text style={styles.title}>Agent</Text>
					<Pressable
						onPress={() => router.push("/account")}
						hitSlop={8}
						accessibilityRole="button"
						accessibilityLabel="Your account"
					>
						{agent.photoUrl ? (
							<Image source={{ uri: agent.photoUrl }} style={styles.me} />
						) : (
							<View style={styles.me}>
								<Text style={styles.meTxt}>{nameInitials(agent.name)}</Text>
							</View>
						)}
					</Pressable>
				</View>

				{/* Two tools side by side (phase977; owner off
			    `/demos/address-lookup-v2`: 「1a不要那个小图标」). */}
				<View style={styles.pair}>
					<Pressable
						ref={sendRef}
						style={({ pressed }) => [styles.big, pressed && styles.down]}
						onPress={() => router.push("/agent/picks/new")}
						onPressIn={() => haptics.press()}
						accessibilityRole="button"
						accessibilityLabel={PICKS.create}
					>
						<Text style={styles.bigTxt}>＋ {PICKS.short}</Text>
					</Pressable>
					<Pressable
						ref={lookRef}
						style={({ pressed }) => [
							styles.big,
							styles.bigOutline,
							pressed && styles.down,
						]}
						onPress={() => router.push("/lookup")}
						onPressIn={() => haptics.press()}
						accessibilityRole="button"
					>
						<Text style={[styles.bigTxt, styles.bigOutlineTxt]}>
							{LOOKUP.open}
						</Text>
					</Pressable>
				</View>

				{firstWaiting ? (
					<Pressable
						ref={waitingRef}
						style={({ pressed }) => [styles.waiting, pressed && styles.down]}
						onPress={() =>
							router.push({
								pathname: "/agent/picks/send",
								params: { id: firstWaiting.id },
							})
						}
						accessibilityRole="button"
					>
						<View style={styles.waitingIcon}>
							<Text style={styles.waitingIconTxt}>⌂</Text>
						</View>
						<View style={styles.waitingText}>
							<Text style={styles.waitingTitle}>
								{homesWaiting} new {homesWaiting === 1 ? "home" : "homes"} to
								send
							</Text>
							<Text style={styles.waitingLine} numberOfLines={1}>
								{waiting.length === 1
									? `${firstWaiting.clientName} · ${pickName(firstWaiting)}`
									: `${firstWaiting.clientName} and ${waiting.length - 1} more`}
							</Text>
						</View>
						<Text style={styles.waitingGo}>Review ›</Text>
					</Pressable>
				) : null}

				{/* The lists, as one box for the walk-through. */}
				<View ref={picksRef} collapsable={false}>
					<View style={styles.headRow}>
						<Text style={styles.head}>{PICKS.one}</Text>
						{shown.length > FIRST ? (
							<Pressable
								onPress={() => router.push("/agent/picks")}
								hitSlop={10}
							>
								<Text style={styles.seeAll}>See all ›</Text>
							</Pressable>
						) : null}
					</View>
					<PicksFilter
						picks={ordered}
						hasDraft={hasDraft}
						value={filter}
						onChange={setFilter}
					/>
					{/* The draft is a state of its own among the lists (phase904). */}
					{hasDraft && (filter === "all" || filter === "draft") ? (
						<DraftRow draft={draft} onDiscard={() => resetDraft(userId)} />
					) : null}
					{shown.length > 0 ? (
						<>
							{shown.slice(0, FIRST).map((p) => (
								<PickRow key={p.id} pick={p} />
							))}
							{/* The rest, under the last card where the eye is (phase924; owner:
					    「community picks没有显示完需要下面一个标注 more或者翻页之类的」). */}
							{shown.length > FIRST ? (
								<Pressable
									style={({ pressed }) => [styles.more, pressed && styles.down]}
									onPress={() =>
										router.push({
											pathname: "/agent/picks",
											params: { filter },
										})
									}
									accessibilityRole="button"
								>
									<Text style={styles.moreTxt}>
										{shown.length - FIRST} more ›
									</Text>
								</Pressable>
							) : null}
						</>
					) : hasDraft ? null : (
						<Text style={styles.empty}>
							Pick communities for a client and send them one link. You’ll see
							which ones they like.
						</Text>
					)}
				</View>

				<View style={styles.headRow}>
					<Text style={styles.head}>My Spotlights</Text>
				</View>
				<ScrollView
					horizontal
					showsHorizontalScrollIndicator={false}
					style={styles.strip}
					contentContainerStyle={styles.stripRow}
				>
					<Pressable
						ref={spotRef}
						style={styles.newTile}
						onPress={() => router.push("/agent/new")}
						accessibilityRole="button"
					>
						<View style={styles.newCover}>
							<Text style={styles.plus}>＋</Text>
						</View>
						<Text style={styles.newName}>{SPOTLIGHT.create}</Text>
					</Pressable>
					{films.map((f) => (
						<SpotlightTile key={f.id} film={f} />
					))}
				</ScrollView>
			</ScrollView>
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
	me: {
		width: 38,
		height: 38,
		borderRadius: 19,
		backgroundColor: colors.surface2,
		borderWidth: StyleSheet.hairlineWidth,
		borderColor: colors.border,
		alignItems: "center",
		justifyContent: "center",
	},
	meTxt: { ...textStyles.headline, color: colors.ink },
	pair: { flexDirection: "row", gap: 10 },
	big: {
		flex: 1,
		backgroundColor: colors.cta,
		borderRadius: radii.btn,
		minHeight: 52,
		alignItems: "center",
		justifyContent: "center",
	},
	bigTxt: { ...textStyles.headline, color: colors.onCard },
	bigOutline: {
		backgroundColor: colors.bg,
		borderWidth: 1.5,
		borderColor: colors.cta,
	},
	bigOutlineTxt: { color: colors.cta },
	down: { opacity: 0.8 },
	waiting: {
		flexDirection: "row",
		alignItems: "center",
		gap: 10,
		backgroundColor: explore.posBg,
		borderRadius: radii.tile + 2,
		paddingVertical: 11,
		paddingHorizontal: 12,
		marginTop: 12,
	},
	waitingIcon: {
		width: 32,
		height: 32,
		borderRadius: 9,
		backgroundColor: colors.accent,
		alignItems: "center",
		justifyContent: "center",
	},
	waitingIconTxt: {
		color: colors.onCard,
		fontSize: 17,
		lineHeight: 20,
		fontWeight: "700",
	},
	waitingText: { flex: 1, minWidth: 0 },
	waitingTitle: { ...textStyles.headline, color: colors.accent },
	waitingLine: { ...textStyles.footnote, color: colors.ink2 },
	waitingGo: {
		...textStyles.footnote,
		fontWeight: "700",
		color: colors.accent,
	},
	headRow: {
		flexDirection: "row",
		alignItems: "baseline",
		justifyContent: "space-between",
		marginTop: 26,
		marginBottom: 10,
	},
	head: { ...textStyles.sectionHead, color: colors.ink },
	seeAll: { ...textStyles.footnote, fontWeight: "600", color: colors.accent },
	empty: { ...textStyles.footnote, color: colors.ink2 },
	more: {
		alignItems: "center",
		justifyContent: "center",
		minHeight: 44,
		borderRadius: radii.btn,
		backgroundColor: colors.surface2,
		marginTop: 2,
	},
	moreTxt: { ...textStyles.footnote, fontWeight: "600", color: colors.accent },
	strip: { marginHorizontal: -20 },
	stripRow: { paddingHorizontal: 20, gap: 10 },
	newTile: { width: TILE_WIDTH },
	newCover: {
		width: TILE_WIDTH,
		height: Math.round(TILE_WIDTH * 1.36),
		borderRadius: 12,
		borderWidth: 1.5,
		borderStyle: "dashed",
		borderColor: colors.seriesMuted,
		backgroundColor: colors.surface2,
		alignItems: "center",
		justifyContent: "center",
	},
	plus: { fontSize: 30, color: colors.accent },
	newName: {
		...textStyles.footnote,
		fontWeight: "600",
		color: colors.accent,
		marginTop: 5,
	},
});
