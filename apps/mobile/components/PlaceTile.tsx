/**
 * A place in a two-across grid (phase772): its cover, and under it the three
 * lines every place is written in on Search and Saved (phase958,
 * `lib/place/lines.ts`) — its name, where it is, its figures with the price
 * first in green. This is the Search finder's tile (phase742); the Saved
 * tab's Grid and its city shelves draw the same one.
 *
 * On the cover: the kind as a word tag (`PlaceTag`), the tick while
 * selecting, the ring once picked.
 */
import type { ReactNode } from "react";
import {
	Image,
	Pressable,
	type StyleProp,
	StyleSheet,
	Text,
	type TextStyle,
	View,
	type ViewStyle,
} from "react-native";
import { type PlaceLines, figuresLine } from "../lib/place/lines";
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
	lines,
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
	/** Already cut to a tile's figures (`tileLines`). */
	lines: PlaceLines;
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
				{lines.name}
			</Text>
			{!!lines.where && (
				<Text style={styles.line} numberOfLines={1}>
					{lines.where}
				</Text>
			)}
			<Figures lines={lines} style={styles.line} numberOfLines={2} />
			{!!foot && (
				<Text style={styles.foot} numberOfLines={1}>
					{foot}
				</Text>
			)}
		</Pressable>
	);
}

/**
 * The figures line: the price in green, the rest after it in the line's own
 * grey. Each figure carries no-break spaces, so a wrap moves one whole.
 */
export function Figures({
	lines,
	style,
	numberOfLines,
}: {
	lines: PlaceLines;
	style: StyleProp<TextStyle>;
	numberOfLines: number;
}) {
	if (!figuresLine(lines)) return null;
	return (
		<Text style={style} numberOfLines={numberOfLines}>
			{!!lines.price && <Text style={styles.price}>{lines.price}</Text>}
			{lines.price && lines.figures.length > 0 ? " · " : null}
			{lines.figures.join(" · ")}
		</Text>
	);
}

/**
 * What a place is, in a word on its photograph — "Community", "City",
 * "Home". A tag since phase404.25 (owner: 「city和community可以变成tag之类的
 * 吗」); kept a word, not a drawn mark, in phase958 (「不要图标 还是文字tag」),
 * and sentence case on a light chip — it was an uppercase tracked pill.
 */
export function PlaceTag({ word }: { word: string }) {
	return (
		<View style={styles.tag}>
			<Text style={styles.tagTxt}>{word}</Text>
		</View>
	);
}

const RADIUS = 14;

const styles = StyleSheet.create({
	dim: { opacity: 0.34 },
	cover: {
		width: "100%",
		aspectRatio: 4 / 3,
		borderRadius: RADIUS,
		overflow: "hidden",
		backgroundColor: colors.surface2,
	},
	corner: { position: "absolute", left: 7, top: 7 },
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
		marginTop: 7,
	},
	line: { ...textStyles.footnote, fontSize: 14, color: colors.ink2 },
	price: { color: colors.accent, fontWeight: "600" },
	foot: { ...textStyles.note, color: colors.ink3, marginTop: 1 },
	tag: {
		paddingHorizontal: 7,
		paddingVertical: 3,
		borderRadius: 6,
		backgroundColor: colors.glass,
	},
	tagTxt: {
		...textStyles.caption,
		textTransform: "none",
		letterSpacing: 0,
		color: colors.ink,
	},
});
