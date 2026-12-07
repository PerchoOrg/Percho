/**
 * List ↔ Map, as one button floating at the foot of the Search tab (phase745).
 *
 * It was two words in the search box's right end. Shown four ways on
 * `/demos/search-switch-v1`, the owner took "B" (2026-12-07) — the button
 * Airbnb and Zillow float over their lists: under the thumb, the search box
 * left to searching, and it says where a tap goes, not where you are — "Map"
 * over the list, "List" over the map.
 *
 * The glyphs are Views: the app bundles no SVG renderer and the icon font has
 * neither. The pin is the feed's Map button's (`PlaceBlock.tsx`): one box,
 * three corners round, turned so the sharp one points down.
 */
import { useRef } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";

/** The button's height — what a list under it must leave clear. */
export const VIEW_SWITCH_HEIGHT = 44;

const HEAD = 11;
const STROKE = 1.5;

export function ViewSwitch({
	to,
	bottom,
	onPress,
	onButtonLayout,
}: {
	/** Where a tap goes. */
	to: "list" | "map";
	/** How far up from the foot of the screen it floats. */
	bottom: number;
	onPress: () => void;
	/** The button's box in the parent's coordinates (the Search tutorial). */
	onButtonLayout?: (box: {
		x: number;
		y: number;
		width: number;
		height: number;
	}) => void;
}) {
	// The button is laid out inside the full-width row: its box on the page is
	// the row's top plus its own place in the row.
	const rowY = useRef<number | null>(null);
	const own = useRef<{ x: number; width: number; height: number } | null>(null);
	const report = () => {
		if (rowY.current === null || own.current === null) return;
		onButtonLayout?.({ ...own.current, y: rowY.current });
	};
	return (
		<View
			style={[styles.wrap, { bottom }]}
			pointerEvents="box-none"
			onLayout={(e) => {
				rowY.current = e.nativeEvent.layout.y;
				report();
			}}
		>
			<Pressable
				onLayout={(e) => {
					const { x, width, height } = e.nativeEvent.layout;
					own.current = { x, width, height };
					report();
				}}
				style={({ pressed }) => [styles.button, pressed && styles.pressed]}
				onPress={onPress}
				accessibilityRole="button"
				accessibilityLabel={to === "map" ? "Show the map" : "Show the list"}
			>
				{to === "map" ? (
					<View style={styles.pinBox}>
						<View style={styles.pinDrop} />
						<View style={styles.pinDot} />
					</View>
				) : (
					<View style={styles.lines}>
						<View style={styles.line} />
						<View style={styles.line} />
						<View style={styles.line} />
					</View>
				)}
				<Text style={styles.word}>{to === "map" ? "Map" : "List"}</Text>
			</Pressable>
		</View>
	);
}

const styles = StyleSheet.create({
	wrap: { position: "absolute", left: 0, right: 0, alignItems: "center" },
	button: {
		flexDirection: "row",
		alignItems: "center",
		gap: 8,
		height: VIEW_SWITCH_HEIGHT,
		paddingHorizontal: 22,
		borderRadius: VIEW_SWITCH_HEIGHT / 2,
		backgroundColor: colors.accent,
		shadowColor: "#000",
		shadowOpacity: 0.28,
		shadowRadius: 8,
		shadowOffset: { width: 0, height: 3 },
		elevation: 6,
	},
	pressed: { backgroundColor: colors.accentDeep },
	word: { ...textStyles.headline, fontSize: 16, color: colors.surface },
	pinBox: { width: HEAD, height: HEAD * 1.207 },
	pinDrop: {
		position: "absolute",
		left: 0,
		top: 0,
		width: HEAD,
		height: HEAD,
		borderWidth: STROKE,
		borderColor: colors.surface,
		borderTopLeftRadius: HEAD / 2,
		borderTopRightRadius: HEAD / 2,
		borderBottomLeftRadius: HEAD / 2,
		transform: [{ rotate: "45deg" }],
	},
	pinDot: {
		position: "absolute",
		left: (HEAD - 3) / 2,
		top: (HEAD - 3) / 2,
		width: 3,
		height: 3,
		borderRadius: 1.5,
		backgroundColor: colors.surface,
	},
	lines: { width: 14, gap: 3 },
	line: { height: STROKE, borderRadius: 1, backgroundColor: colors.surface },
});
