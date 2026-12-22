/**
 * OfflineBar (§1.9) — a thin bar stating that cached cards are being shown.
 *
 * Wording matters here: §1.9 says "Offline — showing cached homes", i.e. it tells
 * the user what they ARE seeing rather than what failed. Swipes keep working and
 * queue locally (`state/event-queue.ts`), so this is informational, not an error
 * and not a blocker — it has no retry button and no dismiss.
 */
import { StyleSheet, View } from "react-native";
import { LISTINGS_IN_APP } from "../../lib/listings-in-app";
import { colors } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { Text } from "../Text";

export function OfflineBar() {
	return (
		<View style={styles.bar} accessibilityRole="alert">
			<Text style={styles.text}>
				Offline — showing cached {LISTINGS_IN_APP ? "homes" : "neighbourhoods"}
			</Text>
		</View>
	);
}

const styles = StyleSheet.create({
	bar: {
		/**
		 * Above the card stage's paper band (`SwipeStack`'s `stageClip`), which
		 * reaches 120pt up the page: the place block and the card's top inset
		 * take 95–107 of that, and the rest lands on this bar. The block rides
		 * 100 too; the bar comes first in the tree.
		 */
		zIndex: 100,
		paddingVertical: 6,
		paddingHorizontal: 16,
		backgroundColor: colors.surface2,
		borderBottomWidth: StyleSheet.hairlineWidth,
		borderBottomColor: colors.border,
		alignItems: "center",
	},
	text: { ...textStyles.caption, color: colors.ink2 },
});
