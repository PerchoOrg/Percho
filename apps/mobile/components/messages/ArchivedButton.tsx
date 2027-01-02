/**
 * The way to the archived conversations (phase1660; owner 2027-01-01, 「A」 off
 * `/demos/archived-v1`): a box on the line of the list's heading, there only
 * when something is archived. It was a small grey "Archived ›" in the list's
 * last line until then, with the line to itself when there was no "Show more"
 * (「不太好看」).
 *
 * Bare on the Agent tab, under the ＋ and centred on it; a grey disc on a
 * buyer's Messages, where the ＋ is beside it.
 */
import { router } from "expo-router";
import { Pressable, StyleSheet } from "react-native";
import { haptics } from "../../lib/haptics";
import { colors } from "../../theme/tokens";
import { PLUS_TAB } from "../agent/PlusButton";
import { RedlineIcon } from "../cards/redline/RedlineChrome";

export function ArchivedButton({ disc = false }: { disc?: boolean }) {
	return (
		<Pressable
			style={({ pressed }) => [
				styles.box,
				disc && styles.disc,
				pressed && styles.down,
			]}
			onPress={() => router.push("/messages/archived")}
			onPressIn={() => haptics.press()}
			hitSlop={disc ? 4 : 8}
			accessibilityRole="button"
			accessibilityLabel="Archived"
		>
			<RedlineIcon
				name="archive"
				weight="outline"
				size={disc ? 22 : 24}
				color={disc ? colors.ink : colors.ink2}
			/>
		</Pressable>
	);
}

const styles = StyleSheet.create({
	box: {
		width: PLUS_TAB,
		height: PLUS_TAB,
		alignItems: "center",
		justifyContent: "center",
	},
	disc: { borderRadius: PLUS_TAB / 2, backgroundColor: colors.surface2 },
	down: { opacity: 0.6 },
});
