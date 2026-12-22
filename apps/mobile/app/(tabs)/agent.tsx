/**
 * The Agent tab (phase890; laid out again in phase900 — owner: 「Can you
 * resign this page?」, then 「a 可以」 off the v4 design) — an agent's two
 * tools on one page, top to bottom:
 *
 *   · "Send picks to a client", first and largest.
 *   · Clients (phase1137; owner 2026-12-21: 「做」 on
 *     `/demos/agent-messages-v2`): a draft of Send picks, when one is waiting,
 *     to continue or discard, then one row a person — who is waiting for an
 *     answer first, then who has new homes to send. It took the places of the
 *     green new-homes line and of the Community Picks cards; the lists and
 *     their filter by state (phase902) are behind "N more".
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
import { ClientList } from "../../components/agent/ClientList";
import { DraftRow } from "../../components/agent/DraftRow";
import {
	SpotlightTile,
	TILE_WIDTH,
} from "../../components/agent/SpotlightTile";
import type { AgentTutorialTarget } from "../../lib/agent/tutorial";
import { CLIENTS, LOOKUP, PICKS, SPOTLIGHT } from "../../lib/agent/words";
import { haptics } from "../../lib/haptics";
import { nameInitials } from "../../lib/you/initial";
import { useAgentStore } from "../../state/agent";
import { useAuthStore } from "../../state/auth";
import { draftInProgress, usePicksDraft } from "../../state/picks-draft";
import { useTutorialStore } from "../../state/tutorial";
import { colors, radii } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";

/** Clients shown before "N more". */
const FIRST = 3;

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
	const films = useAgentStore((s) => s.films);
	const clients = useAgentStore((s) => s.clients);
	const picks = useAgentStore((s) => s.picks);
	const load = useAgentStore((s) => s.load);
	const draft = usePicksDraft((s) => s.draft);
	const resetDraft = usePicksDraft((s) => s.reset);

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

	const userId = session.user.id;
	const hasDraft = draftInProgress(draft, userId);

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

				{/* The clients, as one box for the walk-through. */}
				<View ref={picksRef} collapsable={false}>
					<View style={styles.headRow}>
						<Text style={styles.head}>{CLIENTS}</Text>
					</View>
					{hasDraft ? (
						<DraftRow draft={draft} onDiscard={() => resetDraft(userId)} />
					) : null}
					{clients.length > 0 ? (
						<ClientList clients={clients} picks={picks} limit={FIRST} />
					) : hasDraft || picks.length > 0 ? null : (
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
	headRow: {
		flexDirection: "row",
		alignItems: "baseline",
		justifyContent: "space-between",
		marginTop: 26,
		marginBottom: 10,
	},
	head: { ...textStyles.sectionHead, color: colors.ink },
	empty: { ...textStyles.footnote, color: colors.ink2 },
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
