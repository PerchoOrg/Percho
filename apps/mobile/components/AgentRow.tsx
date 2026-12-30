/**
 * "I'm a real estate agent" — an agent's way in, as a row of its own
 * (phase1514): under the You tab's sign-in box and at the foot of sign-in.
 * The first question card draws its own, among its answers
 * (`components/cards/QuestionFace.tsx`).
 *
 * A whole row, not a line of small type (owner, 2026-12-29: 「字会不会有点小
 * 他们找不到」), and in the page's own colours — no tint of its own
 * (「不要用绿色的阴影」). What a tap does is `startAgent` (`state/role-ask.ts`).
 */
import { Pressable, StyleSheet, View } from "react-native";
import { haptics } from "../lib/haptics";
import { colors, fonts, radii } from "../theme/tokens";
import { textStyles } from "../theme/typography";
import { Text } from "./Text";
import { QuestionGlyph } from "./cards/QuestionGlyph";

export function AgentRow({
	support,
	onPress,
}: {
	/** The line under it; none where the page is short of room. */
	support?: string;
	onPress: () => void;
}) {
	return (
		<Pressable
			onPress={onPress}
			onPressIn={() => haptics.press()}
			accessibilityRole="button"
			style={({ pressed }) => [styles.row, pressed && styles.down]}
		>
			<View style={styles.symbol}>
				<QuestionGlyph
					name="briefcase"
					size={22}
					color={colors.ink}
					strokeWidth={1.65}
				/>
			</View>
			<View style={styles.words}>
				<Text style={styles.label}>I’m a real estate agent</Text>
				{support !== undefined && <Text style={styles.support}>{support}</Text>}
			</View>
			<Text style={styles.go}>›</Text>
		</Pressable>
	);
}

const styles = StyleSheet.create({
	row: {
		alignSelf: "stretch",
		flexDirection: "row",
		alignItems: "center",
		gap: 12,
		minHeight: 60,
		paddingVertical: 10,
		paddingHorizontal: 14,
		borderRadius: radii.tile,
		borderWidth: StyleSheet.hairlineWidth,
		borderColor: colors.border,
		backgroundColor: colors.surface,
	},
	down: { opacity: 0.7 },
	symbol: {
		width: 40,
		height: 40,
		borderRadius: 12,
		backgroundColor: colors.surface2,
		alignItems: "center",
		justifyContent: "center",
	},
	words: { flex: 1, minWidth: 0 },
	label: { ...textStyles.headline, color: colors.ink },
	support: { ...textStyles.footnote, color: colors.ink2, marginTop: 2 },
	go: {
		fontFamily: fonts.ui,
		fontSize: 24,
		lineHeight: 26,
		color: colors.ink3,
	},
});
