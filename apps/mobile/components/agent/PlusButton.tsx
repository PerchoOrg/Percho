/**
 * The ＋ of an agent's pages (phase1148; owner 2026-12-22: 「右上角有个加号
 * （子页面也要加号）」, then 「3」 off `/demos/messages-tab-v5`): a green
 * disc at the right of the title, the one green button on the page. On the
 * Agent tab it opens what can be made (`PlusMenu`); on Community Picks and
 * My Spotlights it starts a new one of that page's.
 *
 * The mark is two bars: the app bundles no SVG renderer, and a "＋" set in
 * type does not sit on the disc's centre.
 */
import { Pressable, StyleSheet, View } from "react-native";
import { haptics } from "../../lib/haptics";
import { colors } from "../../theme/tokens";

/** The Agent tab's, the size of the account's picture on You. */
export const PLUS_TAB = 38;
/** A pushed page's, the size of its Back disc (`PAGE_DISC`). */
export const PLUS_PAGE = 32;

const STROKE = 2;

export function PlusButton({
	size,
	onPress,
	accessibilityLabel,
}: {
	size: number;
	onPress: () => void;
	accessibilityLabel: string;
}) {
	const arm = Math.round(size * 0.42);
	return (
		<Pressable
			style={({ pressed }) => [
				styles.disc,
				{ width: size, height: size, borderRadius: size / 2 },
				pressed && styles.down,
			]}
			onPress={onPress}
			onPressIn={() => haptics.press()}
			hitSlop={8}
			accessibilityRole="button"
			accessibilityLabel={accessibilityLabel}
		>
			<View style={[styles.bar, { width: arm, height: STROKE }]} />
			<View style={[styles.bar, { width: STROKE, height: arm }]} />
		</Pressable>
	);
}

const styles = StyleSheet.create({
	disc: {
		backgroundColor: colors.cta,
		alignItems: "center",
		justifyContent: "center",
	},
	bar: {
		position: "absolute",
		borderRadius: STROKE / 2,
		backgroundColor: colors.onCard,
	},
	down: { opacity: 0.8 },
});
