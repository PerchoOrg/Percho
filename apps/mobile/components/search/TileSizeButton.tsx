/**
 * The button at the right of the search box that turns Search's tiles from
 * small, two across, to large, one across, and back (phase1095; owner,
 * 2026-12-21: 「就全部小图 然后给个大图选项」).
 *
 * Drawn as what a tap gives: one large square over the small tiles, four
 * small ones over the large — as the Map button says where it goes. A drawing
 * rather than a word because the box has room for one disc, not two words;
 * its spoken label says it in words.
 *
 * Saved has it too (phase1624), drawn as the buttons it stands beside. The
 * choice is one: large in Search is large in Saved.
 */
import {
	Pressable,
	type StyleProp,
	StyleSheet,
	View,
	type ViewStyle,
} from "react-native";
import type { TileSize } from "../../state/finder";
import { colors } from "../../theme/tokens";

const DISC = 34;
const STROKE = 1.6;

export function TileSizeButton({
	tiles,
	onPress,
	style,
}: {
	tiles: TileSize;
	onPress: () => void;
	style?: StyleProp<ViewStyle>;
}) {
	return (
		<Pressable
			style={({ pressed }) => [styles.disc, style, pressed && styles.pressed]}
			onPress={onPress}
			hitSlop={6}
			accessibilityRole="button"
			accessibilityLabel={
				tiles === "small" ? "Large pictures" : "Small pictures"
			}
		>
			{tiles === "small" ? (
				<View style={styles.one} />
			) : (
				<View style={styles.four}>
					{[0, 1, 2, 3].map((i) => (
						<View key={i} style={styles.quarter} />
					))}
				</View>
			)}
		</Pressable>
	);
}

const styles = StyleSheet.create({
	disc: {
		width: DISC,
		height: DISC,
		borderRadius: DISC / 2,
		marginRight: -8,
		backgroundColor: colors.surface,
		alignItems: "center",
		justifyContent: "center",
	},
	pressed: { opacity: 0.6 },
	one: {
		width: 15,
		height: 13,
		borderRadius: 3,
		borderWidth: STROKE,
		borderColor: colors.ink,
	},
	four: {
		width: 15,
		height: 15,
		flexDirection: "row",
		flexWrap: "wrap",
		gap: 2.5,
	},
	quarter: {
		width: 6.25,
		height: 6.25,
		borderRadius: 1.5,
		borderWidth: STROKE,
		borderColor: colors.ink,
	},
});
