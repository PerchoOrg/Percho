/**
 * A place in a two-across grid (phase772): its cover, its name under it, then
 * where it is and what homes there ask. This is the Search finder's tile
 * (phase742); the Saved tab's Grid draws the same one, so the two grids read
 * as one. Until phase772 Saved drew its own — a taller photograph with the
 * name, the line above its card and every figure laid over the picture.
 *
 * What only Saved needs sits on the cover: the kind (Saved mixes cities,
 * communities and homes), the tick while selecting, the ring once picked.
 */
import type { ReactNode } from "react";
import {
	Image,
	Pressable,
	type StyleProp,
	StyleSheet,
	Text,
	View,
	type ViewStyle,
} from "react-native";
import { colors } from "../theme/tokens";
import { textStyles } from "../theme/typography";

interface Box {
	x: number;
	y: number;
	width: number;
	height: number;
}

export function PlaceTile({
	imageUrl,
	title,
	line,
	price,
	foot,
	corner,
	picked,
	dim = false,
	style,
	onPress,
	onLayout,
	accessibilityLabel,
}: {
	imageUrl?: string;
	title: string;
	/** Where it is — the city, the county, a home's rooms. */
	line?: string;
	/** What homes there ask, in green after the line. */
	price?: string;
	/** A last small line — a home's FMLS number. */
	foot?: string;
	/** Drawn over the cover's top left. */
	corner?: ReactNode;
	/** Selecting: whether it is picked. Undefined when not selecting. */
	picked?: boolean;
	dim?: boolean;
	style?: StyleProp<ViewStyle>;
	onPress: () => void;
	onLayout?: (box: Box) => void;
	accessibilityLabel: string;
}) {
	const selecting = picked !== undefined;
	return (
		<Pressable
			style={[style, dim && styles.dim]}
			disabled={dim}
			onLayout={onLayout ? (e) => onLayout(e.nativeEvent.layout) : undefined}
			onPress={onPress}
			accessibilityRole={selecting ? "checkbox" : "button"}
			accessibilityState={selecting ? { checked: picked } : undefined}
			accessibilityLabel={accessibilityLabel}
		>
			<View style={styles.cover}>
				{!!imageUrl && (
					<Image source={{ uri: imageUrl }} style={StyleSheet.absoluteFill} />
				)}
				{!!corner && <View style={styles.corner}>{corner}</View>}
				{selecting && (
					<View style={[styles.tick, picked && styles.tickOn]}>
						{picked && <Text style={styles.tickMark}>✓</Text>}
					</View>
				)}
				{picked && <View style={styles.ring} pointerEvents="none" />}
			</View>
			<Text style={styles.name} numberOfLines={1}>
				{title}
			</Text>
			{(!!line || !!price) && (
				<Text style={styles.line} numberOfLines={1}>
					{line}
					{line && price ? " · " : null}
					{price ? <Text style={styles.price}>{price}</Text> : null}
				</Text>
			)}
			{!!foot && (
				<Text style={styles.foot} numberOfLines={1}>
					{foot}
				</Text>
			)}
		</Pressable>
	);
}

const RADIUS = 12;

const styles = StyleSheet.create({
	dim: { opacity: 0.34 },
	cover: {
		width: "100%",
		aspectRatio: 4 / 3,
		borderRadius: RADIUS,
		overflow: "hidden",
		backgroundColor: colors.surface2,
	},
	corner: { position: "absolute", left: 8, top: 8 },
	tick: {
		position: "absolute",
		right: 8,
		top: 8,
		width: 24,
		height: 24,
		borderRadius: 12,
		borderWidth: 2,
		borderColor: colors.surface,
		backgroundColor: colors.scrim,
		alignItems: "center",
		justifyContent: "center",
	},
	tickOn: { backgroundColor: colors.accent, borderColor: colors.accent },
	tickMark: { ...textStyles.caption, color: colors.surface },
	ring: {
		...StyleSheet.absoluteFill,
		borderRadius: RADIUS,
		borderWidth: 3,
		borderColor: colors.accent,
	},
	name: {
		...textStyles.headline,
		fontSize: 16,
		color: colors.ink,
		marginTop: 6,
	},
	line: { ...textStyles.footnote, fontSize: 14, color: colors.ink2 },
	price: { color: colors.accent, fontWeight: "600" },
	foot: { ...textStyles.note, color: colors.ink3 },
});
