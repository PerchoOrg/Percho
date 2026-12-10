/**
 * The Agent tab (phase890) — an agent's two tools on one screen, out of a
 * You tab that ran four screens. Owner: 「you页面太长了 community picks和new
 * spotlight两个feature是agent专属的 很重要」, then 「a」 off
 * `/demos/agent-tab-v1`.
 *
 *   · "New picks for a client" first and largest — the one they reach for.
 *   · COMMUNITY PICKS: the three lists to look at first (new homes waiting,
 *     then the latest), See all for the rest.
 *   · MY SPOTLIGHTS: a row of tall covers led by "New spotlight", See all for
 *     the list.
 *
 * Only an agent's bar names this tab (`hooks/use-bar-tabs.ts`); anyone else
 * who reaches it is sent to You. The lists are read again each time it is
 * shown, as the You tab did.
 */
import { Redirect, router, useFocusEffect } from "expo-router";
import { useCallback } from "react";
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
import { SpotlightTile, TILE_WIDTH } from "../../components/agent/SpotlightRow";
import { picksInOrder } from "../../lib/agent/picks";
import { PICKS, SPOTLIGHT } from "../../lib/agent/words";
import { haptics } from "../../lib/haptics";
import { nameInitials } from "../../lib/you/initial";
import { useAgentStore } from "../../state/agent";
import { useAuthStore } from "../../state/auth";
import { colors, radii } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";

/** Lists shown before See all. */
const FIRST_PICKS = 3;

export default function AgentScreen() {
	const insets = useSafeAreaInsets();
	const session = useAuthStore((s) => s.session);
	const agentFor = useAgentStore((s) => s.userId);
	const known = useAgentStore((s) => s.known);
	const agent = useAgentStore((s) => s.agent);
	const films = useAgentStore((s) => s.films);
	const picks = useAgentStore((s) => s.picks);
	const load = useAgentStore((s) => s.load);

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
	const first = ordered.slice(0, FIRST_PICKS);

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
				<View style={styles.topText}>
					<Text style={styles.title}>Agent</Text>
					<Text style={styles.who} numberOfLines={1}>
						{[agent.name, agent.brokerage].filter(Boolean).join(" · ")}
					</Text>
				</View>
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

			<View style={styles.headRow}>
				<Text style={styles.sectionHead}>{PICKS.section}</Text>
				{picks.length > FIRST_PICKS ? (
					<Pressable onPress={() => router.push("/agent/picks")} hitSlop={10}>
						<Text style={styles.seeAll}>See all ›</Text>
					</Pressable>
				) : null}
			</View>
			{first.length > 0 ? (
				<View style={styles.card}>
					{first.map((p, i) => (
						<PickRow key={p.id} pick={p} first={i === 0} />
					))}
				</View>
			) : (
				<Text style={styles.empty}>
					Pick communities for a client and send them one link. You’ll see what
					they like.
				</Text>
			)}

			<View style={styles.headRow}>
				<Text style={styles.sectionHead}>{SPOTLIGHT.section}</Text>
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
	top: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "space-between",
		gap: 12,
		marginBottom: 16,
	},
	topText: { flex: 1, minWidth: 0 },
	title: { ...textStyles.title1, color: colors.ink },
	who: { ...textStyles.footnote, color: colors.ink2, marginTop: 2 },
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
	headRow: {
		flexDirection: "row",
		alignItems: "baseline",
		justifyContent: "space-between",
		marginTop: 24,
		marginBottom: 8,
	},
	sectionHead: { ...textStyles.caption, color: colors.ink2 },
	seeAll: { ...textStyles.footnote, fontWeight: "600", color: colors.accent },
	card: {
		backgroundColor: colors.surface,
		borderRadius: radii.tile,
		borderWidth: StyleSheet.hairlineWidth,
		borderColor: colors.border,
		paddingHorizontal: 14,
		paddingVertical: 4,
	},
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
