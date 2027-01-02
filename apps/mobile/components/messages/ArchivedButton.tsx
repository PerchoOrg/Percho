/**
 * The way to the archived conversations (phase1660; owner 2027-01-01, 「A」 off
 * `/demos/archived-v1`): a box on the line of the list's heading, there only
 * when something is archived. It was a small grey "Archived ›" in the list's
 * last line until then, with the line to itself when there was no "Show more"
 * (「不太好看」).
 *
 * A grey disc on both pages, as large as the ＋ (owner the same day, 「灰色圆钮」
 * off `/demos/archived-v2`; phase1665): on the Agent tab the box stood bare
 * until then.
 */
import { router } from "expo-router";
import { Pressable, StyleSheet } from "react-native";
import { haptics } from "../../lib/haptics";
import { colors } from "../../theme/tokens";
import { PLUS_TAB } from "../agent/PlusButton";
import { RedlineIcon } from "../cards/redline/RedlineChrome";

export function ArchivedButton() {
	return (
		<Pressable
			style={({ pressed }) => [styles.disc, pressed && styles.down]}
			onPress={() => router.push("/messages/archived")}
			onPressIn={() => haptics.press()}
			hitSlop={4}
			accessibilityRole="button"
			accessibilityLabel="Archived"
		>
			<RedlineIcon
				name="archive"
				weight="outline"
				size={22}
				color={colors.ink}
			/>
		</Pressable>
	);
}

const styles = StyleSheet.create({
	disc: {
		width: PLUS_TAB,
		height: PLUS_TAB,
		borderRadius: PLUS_TAB / 2,
		backgroundColor: colors.surface2,
		alignItems: "center",
		justifyContent: "center",
	},
	down: { opacity: 0.6 },
});
