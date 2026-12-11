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
 *   · My Spotlights: a row of tall covers led by "New spotlight".
 *
 * The header is the You tab's (title and the account's picture, nothing under
 * them). Only an agent's bar names this tab (`hooks/use-bar-tabs.ts`); anyone
 * else who reaches it is sent to You. The lists are read again each time it
 * is shown.
 */
import { picksName } from "@percho/shared/picks";
import { Redirect, router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import {
	Image,
	Pressable,
	ScrollView,
	StyleSheet,
	Text,
	View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { PickRow } from "../../components/agent/PickRow";
import { PicksFilter } from "../../components/agent/PicksFilter";
import { SpotlightTile, TILE_WIDTH } from "../../components/agent/SpotlightRow";
import {
	type PickFilter,
	pickName,
	picksIn,
	picksInOrder,
} from "../../lib/agent/picks";
import { PICKS, SPOTLIGHT } from "../../lib/agent/words";
import { haptics } from "../../lib/haptics";
import { nameInitials } from "../../lib/you/initial";
import { useAgentStore } from "../../state/agent";
import { useAuthStore } from "../../state/auth";
import { draftInProgress, usePicksDraft } from "../../state/picks-draft";
import { colors, explore, radii } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";

/** Lists shown in each group before See all. */
const FIRST = 3;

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
	const [filter, setFilter] = useState<PickFilter>("all");

	useFocusEffect(
		useCallback(() => {
			if (session) void load(session.user.id);
		}, [session, load]),
	);

	const own = agentFor !== null && agentFor === session?.user.id;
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

			<Pressable
				style={({ pressed }) => [styles.big, pressed && styles.down]}
				onPress={() => router.push("/agent/picks/new")}
				onPressIn={() => haptics.press()}
				accessibilityRole="button"
			>
				<Text style={styles.bigTxt}>＋ {PICKS.create}</Text>
			</Pressable>

			{firstWaiting ? (
				<Pressable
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
							{homesWaiting} new {homesWaiting === 1 ? "home" : "homes"} to send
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

			{hasDraft ? (
				<View style={styles.draft}>
					<Pressable
						style={styles.draftMain}
						onPress={() => router.push("/agent/picks/new")}
						accessibilityRole="button"
					>
						<Text style={styles.draftTitle}>Continue your draft</Text>
						<Text style={styles.draftLine} numberOfLines={1}>
							{[
								draft.nameEdited
									? draft.name
									: picksName(draft.clients, draft.filters),
								draft.ticked.length > 0
									? `${draft.ticked.length} ${draft.ticked.length === 1 ? "community" : "communities"}`
									: null,
							]
								.filter(Boolean)
								.join(" · ") || "Started"}
						</Text>
					</Pressable>
					<Pressable
						onPress={() => resetDraft(userId)}
						hitSlop={10}
						accessibilityRole="button"
						accessibilityLabel="Discard the draft"
					>
						<Text style={styles.draftDiscard}>Discard</Text>
					</Pressable>
				</View>
			) : null}

			<View style={styles.headRow}>
				<Text style={styles.head}>{PICKS.one}</Text>
				{shown.length > FIRST ? (
					<Pressable onPress={() => router.push("/agent/picks")} hitSlop={10}>
						<Text style={styles.seeAll}>See all ›</Text>
					</Pressable>
				) : null}
			</View>
			<PicksFilter picks={ordered} value={filter} onChange={setFilter} />
			{shown.length > 0 ? (
				shown.slice(0, FIRST).map((p) => <PickRow key={p.id} pick={p} />)
			) : (
				<Text style={styles.empty}>
					Pick communities for a client and send them one link. You’ll see which
					ones they like.
				</Text>
			)}

			<View style={styles.headRow}>
				<Text style={styles.head}>My Spotlights</Text>
				{films.length > 0 ? (
					<Pressable
						onPress={() => router.push("/agent/spotlights")}
						hitSlop={10}
					>
						<Text style={styles.seeAll}>See all ›</Text>
					</Pressable>
				) : null}
			</View>
			<ScrollView
				horizontal
				showsHorizontalScrollIndicator={false}
				style={styles.strip}
				contentContainerStyle={styles.stripRow}
			>
				<Pressable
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
	big: {
		backgroundColor: colors.cta,
		borderRadius: radii.btn,
		minHeight: 52,
		alignItems: "center",
		justifyContent: "center",
	},
	bigTxt: { ...textStyles.headline, color: colors.onCard },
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
	head: { ...textStyles.headline, fontSize: 18, color: colors.ink },
	seeAll: { ...textStyles.footnote, fontWeight: "600", color: colors.accent },
	empty: { ...textStyles.footnote, color: colors.ink2 },
	draft: {
		flexDirection: "row",
		alignItems: "center",
		gap: 12,
		borderWidth: 1.5,
		borderStyle: "dashed",
		borderColor: colors.seriesMuted,
		borderRadius: radii.tile + 2,
		paddingVertical: 11,
		paddingHorizontal: 14,
		marginTop: 12,
	},
	draftMain: { flex: 1, minWidth: 0 },
	draftTitle: { ...textStyles.headline, color: colors.accent },
	draftLine: { ...textStyles.footnote, color: colors.ink2 },
	draftDiscard: {
		...textStyles.footnote,
		fontWeight: "600",
		color: colors.ink3,
	},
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
