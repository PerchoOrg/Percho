/**
 * Every Spotlight an agent has made (phase890) — the Agent tab's
 * See all, in the order the server lists them.
 */
import { router, useFocusEffect } from "expo-router";
import { useCallback } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { SpotlightRow } from "../../components/agent/SpotlightRow";
import { SPOTLIGHT } from "../../lib/agent/words";
import { useAgentStore } from "../../state/agent";
import { colors, radii } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";

export default function AllSpotlightsScreen() {
	const insets = useSafeAreaInsets();
	const films = useAgentStore((s) => s.films);
	const userId = useAgentStore((s) => s.userId);
	const load = useAgentStore((s) => s.load);
	useFocusEffect(
		useCallback(() => {
			if (userId) void load(userId);
		}, [userId, load]),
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
				<Text style={styles.title}>My Spotlights</Text>
				<Pressable
					onPress={() => router.push("/agent/new")}
					hitSlop={10}
					accessibilityRole="button"
					accessibilityLabel={SPOTLIGHT.create}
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
					{films.map((f, i) => (
						<SpotlightRow key={f.id} film={f} first={i === 0} />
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
