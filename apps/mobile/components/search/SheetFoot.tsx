/** The foot of Filters and of the place page (phase1653): what takes it back, and the way on with how many it leaves. */
import { Pressable, StyleSheet, View } from "react-native";
import { colors } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { Text } from "../Text";

export function SheetFoot({
	clear,
	onClear,
	canClear,
	show,
	onShow,
	bottom = 30,
}: {
	clear: string;
	onClear: () => void;
	canClear: boolean;
	show: string;
	onShow: () => void;
	/** Clear of what is under it: the home bar, or nothing over a tab bar. */
	bottom?: number;
}) {
	return (
		<View style={[styles.foot, { paddingBottom: bottom }]}>
			<Pressable
				onPress={onClear}
				disabled={!canClear}
				hitSlop={12}
				accessibilityRole="button"
				accessibilityState={{ disabled: !canClear }}
			>
				<Text style={[styles.clear, !canClear && styles.off]}>{clear}</Text>
			</Pressable>
			<Pressable
				style={({ pressed }) => [styles.show, pressed && styles.pressed]}
				onPress={onShow}
				accessibilityRole="button"
			>
				<Text style={styles.showTxt} numberOfLines={1}>
					{show}
				</Text>
			</Pressable>
		</View>
	);
}

const styles = StyleSheet.create({
	foot: {
		flexDirection: "row",
		alignItems: "center",
		gap: 16,
		paddingHorizontal: 20,
		paddingTop: 10,
		borderTopWidth: StyleSheet.hairlineWidth,
		borderTopColor: colors.border,
		backgroundColor: colors.surface,
	},
	clear: { ...textStyles.headline, fontSize: 16, color: colors.ink },
	off: { color: colors.seriesMuted },
	show: {
		flex: 1,
		height: 50,
		borderRadius: 25,
		backgroundColor: colors.accent,
		alignItems: "center",
		justifyContent: "center",
		paddingHorizontal: 12,
	},
	pressed: { backgroundColor: colors.accentDeep },
	showTxt: { ...textStyles.headline, fontSize: 16, color: colors.surface },
});
