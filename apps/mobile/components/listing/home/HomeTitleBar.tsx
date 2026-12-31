/**
 * The home page's bar (phase543): back, save and "more".
 *
 * The community's name over its city stood in the middle until phase1609
 * (owner, 2026-12-31: 「我们需要把 home address 顶端再写小区吗？本身返回就已经是
 * 在小区了」). It is a line under the address now, and opens the community.
 *
 * It replaced four glass discs over the hero photo: the photos are shown
 * whole now, and nothing sits on them but their count.
 *
 * Back is the shared page bar's disc since phase915 (`components/page-bar`):
 * every pushed screen now has this one way back.
 */
import { Pressable, StyleSheet, View } from "react-native";
import { colors, feedHeader } from "../../../theme/tokens";
import { SaveGlyph } from "../../SaveGlyph";
import { BackDisc } from "../../page-bar/PageBar";

const ROW = 44;
const DISC = 32;

interface HomeTitleBarProps {
	saved: boolean;
	topInset: number;
	onBack: () => void;
	onToggleSave: () => void;
	onMore: () => void;
}

export function HomeTitleBar({
	saved,
	topInset,
	onBack,
	onToggleSave,
	onMore,
}: HomeTitleBarProps) {
	return (
		<View style={[styles.wrap, { paddingTop: topInset }]}>
			<View style={styles.row}>
				<BackDisc onPress={onBack} />
				<View style={styles.fill} />
				<Pressable
					onPress={onToggleSave}
					hitSlop={6}
					accessibilityRole="button"
					accessibilityLabel={saved ? "Remove from saved" : "Save"}
					style={({ pressed }) => [styles.disc, pressed && styles.pressed]}
				>
					<SaveGlyph saved={saved} size={17} color={colors.ink} />
				</Pressable>
				<Pressable
					onPress={onMore}
					hitSlop={6}
					accessibilityRole="button"
					accessibilityLabel="More"
					style={({ pressed }) => [
						styles.disc,
						styles.more,
						pressed && styles.pressed,
					]}
				>
					<View style={styles.dot} />
					<View style={styles.dot} />
					<View style={styles.dot} />
				</Pressable>
			</View>
		</View>
	);
}

const styles = StyleSheet.create({
	wrap: { backgroundColor: colors.bg, zIndex: 5 },
	row: {
		height: ROW,
		flexDirection: "row",
		alignItems: "center",
		gap: 8,
		paddingHorizontal: 16,
	},
	disc: {
		width: DISC,
		height: DISC,
		borderRadius: DISC / 2,
		alignItems: "center",
		justifyContent: "center",
		backgroundColor: feedHeader.backFill,
	},
	pressed: { backgroundColor: feedHeader.backPressed },
	fill: { flex: 1 },
	more: { flexDirection: "row", gap: 3 },
	dot: {
		width: 4,
		height: 4,
		borderRadius: 2,
		backgroundColor: feedHeader.backArm,
	},
});
