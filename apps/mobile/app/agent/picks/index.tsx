/**
 * Every Community Picks list an agent has made (phase890) — the Agent tab's
 * See all. New homes waiting first, then the latest; closed lists last.
 */
import { router, useFocusEffect } from "expo-router";
import { useCallback } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { PickRow } from "../../../components/agent/PickRow";
import { picksInOrder } from "../../../lib/agent/picks";
import { PICKS } from "../../../lib/agent/words";
import { useAgentStore } from "../../../state/agent";
import { colors, radii } from "../../../theme/tokens";
import { textStyles } from "../../../theme/typography";

export default function AllPicksScreen() {
	const insets = useSafeAreaInsets();
	const picks = useAgentStore((s) => s.picks);
	const loadPicks = useAgentStore((s) => s.loadPicks);
	useFocusEffect(
		useCallback(() => {
			void loadPicks();
		}, [loadPicks]),
	);
	return (
		<View style={styles.screen}>
			<View style={[styles.top, { paddingTop: insets.top + 4 }]}>
				<Pressable
					onPress={() => router.back()}
					hitSlop={10}
					accessibilityRole="button"
				>
					<Text style={styles.side}>‹ Agent</Text>
				</Pressable>
				<Text style={styles.title}>{PICKS.one}</Text>
				<Pressable
					onPress={() => router.push("/agent/picks/new")}
					hitSlop={10}
					accessibilityRole="button"
					accessibilityLabel={PICKS.create}
				>
					<Text style={[styles.side, styles.right]}>＋</Text>
				</Pressable>
			</View>
			<ScrollView
				contentContainerStyle={[
					styles.body,
					{ paddingBottom: insets.bottom + 24 },
				]}
			>
				<View style={styles.card}>
					{picksInOrder(picks).map((p, i) => (
						<PickRow key={p.id} pick={p} first={i === 0} />
					))}
				</View>
			</ScrollView>
		</View>
	);
}

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: colors.bg },
	top: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "space-between",
		paddingHorizontal: 20,
		paddingBottom: 8,
	},
	side: { ...textStyles.headline, color: colors.accent, minWidth: 64 },
	right: { textAlign: "right", fontSize: 24 },
	title: { ...textStyles.headline, color: colors.ink },
	body: { paddingHorizontal: 20, paddingTop: 6 },
	card: {
		backgroundColor: colors.surface,
		borderRadius: radii.tile,
		borderWidth: StyleSheet.hairlineWidth,
		borderColor: colors.border,
		paddingHorizontal: 14,
		paddingVertical: 4,
	},
});
