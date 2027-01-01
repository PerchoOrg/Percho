/**
 * The green NEW in a community card's top right corner (phase951–952; owner:
 * 「社区的右上角都加new」): new homes there — for the buyer, ones their agent
 * just sent; for the agent, ones not sent yet. Taps pass through it.
 */
import { StyleSheet, View } from "react-native";
import { colors } from "../../../theme/tokens";
import { Text } from "../../Text";

export function NewBadge({ inset = 12 }: { inset?: number }) {
	return (
		<View
			style={[styles.badge, { top: inset, right: inset }]}
			pointerEvents="none"
		>
			<Text style={styles.txt}>NEW</Text>
		</View>
	);
}

const styles = StyleSheet.create({
	badge: {
		position: "absolute",
		backgroundColor: colors.accent,
		borderRadius: 6,
		paddingHorizontal: 8,
		paddingVertical: 3,
	},
	txt: {
		fontSize: 13,
		fontWeight: "800",
		letterSpacing: 0.6,
		color: colors.onCard,
	},
});
