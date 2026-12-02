/**
 * The home page's title bar (phase543): back, the community's name over the
 * city, save and "more" — the same row the feed draws over a home card
 * (`PlaceBlock`'s header), so the page opens under the title it was opened
 * from. Owner off `/demos/home-design-v5`: 「顶部title要怎么居中显示community名字
 * 以及左返回 右more」.
 *
 * It replaced four glass discs over the hero photo: the photos are shown
 * whole now, and nothing sits on them but their count.
 */
import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors, feedHeader, fonts } from "../../../theme/tokens";
import { SaveGlyph } from "../../SaveGlyph";

const ROW = 44;
const DISC = 32;

interface HomeTitleBarProps {
	title: string;
	subtitle?: string;
	saved: boolean;
	topInset: number;
	onBack: () => void;
	onToggleSave: () => void;
	onMore: () => void;
}

export function HomeTitleBar({
	title,
	subtitle,
	saved,
	topInset,
	onBack,
	onToggleSave,
	onMore,
}: HomeTitleBarProps) {
	return (
		<View style={[styles.wrap, { paddingTop: topInset }]}>
			<View style={styles.row}>
				<Pressable
					onPress={onBack}
					hitSlop={10}
					accessibilityRole="button"
					accessibilityLabel="Back"
					style={({ pressed }) => [styles.disc, pressed && styles.pressed]}
				>
					<View style={styles.backArm} />
				</Pressable>
				<View
					style={styles.title}
					pointerEvents="none"
					accessible
					accessibilityRole="header"
				>
					<Text
						style={styles.name}
						numberOfLines={1}
						adjustsFontSizeToFit
						minimumFontScale={0.8}
					>
						{title}
					</Text>
					{!!subtitle && (
						<Text style={styles.sub} numberOfLines={1}>
							{subtitle}
						</Text>
					)}
				</View>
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
	/** A chevron from two borders, pointing left; nudged to sit centred. */
	backArm: {
		width: 9,
		height: 9,
		marginLeft: 3,
		borderLeftWidth: 2,
		borderBottomWidth: 2,
		borderColor: feedHeader.backArm,
		transform: [{ rotate: "45deg" }],
	},
	/** Centred on the screen, clear of the two discs on the right. */
	title: {
		...StyleSheet.absoluteFill,
		paddingHorizontal: 16 + DISC * 2 + 8 * 2,
		alignItems: "center",
		justifyContent: "center",
	},
	name: {
		fontFamily: fonts.display,
		fontSize: 20,
		fontWeight: "600",
		color: feedHeader.title,
	},
	sub: {
		fontFamily: fonts.ui,
		fontSize: 13,
		color: feedHeader.context,
	},
	fill: { flex: 1 },
	more: { flexDirection: "row", gap: 3 },
	dot: {
		width: 4,
		height: 4,
		borderRadius: 2,
		backgroundColor: feedHeader.backArm,
	},
});
