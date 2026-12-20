/**
 * A place in a two-across grid (phase772): its cover, and under it the three
 * lines every place is written in on Search and Saved (phase958,
 * `lib/place/lines.ts`) — its name, where it is, its figures with the price
 * first in green. This is the Search finder's tile (phase742); the Saved
 * tab's Grid and its city shelves draw the same one.
 *
 * On the cover: the kind as a word tag (`PlaceTag`), the tick while
 * selecting, the ring once picked.
 *
 * And, on Saved, a heart in the cover's top right (phase1083; owner,
 * 2026-12-20: 「全部按照推荐的做」, on `/demos/app-subtraction-v1`): the way a
 * save is taken off, which until then was Compare → pick → Remove. It is a
 * button of its own inside the tile — its tap is not the tile's. A tile whose
 * heart came off stays, faded, the heart an outline that puts the save back;
 * the tab decides when it goes (`lib/saved/lifted.ts`).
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
import { colors, redline } from "../theme/tokens";
import { textStyles } from "../theme/typography";
import { SaveGlyph } from "./SaveGlyph";

export function PlaceTile({
	imageUrl,
	lines,
	foot,
	corner,
	picked,
	heart,
	dim = false,
	style,
	onPress,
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
	/**
	 * Saved's heart over the cover's top right: lit while the place is saved.
	 * Left out while selecting — the tick has that corner.
	 */
	heart?: { saved: boolean; onPress: () => void };
	dim?: boolean;
	style?: StyleProp<ViewStyle>;
	onPress: () => void;
	accessibilityLabel: string;
}) {
	const selecting = picked !== undefined;
	return (
		<Pressable
			style={[style, dim && styles.dim]}
			disabled={dim}
			onPress={onPress}
			accessibilityRole={selecting ? "checkbox" : "button"}
			accessibilityState={selecting ? { checked: picked } : undefined}
			accessibilityLabel={accessibilityLabel}
		>
			{/* Fades without the heart, which is the way back. */}
			<View style={heart && !heart.saved && styles.dim}>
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
			</View>
			{/* A button inside the tile's own: the press is the heart's alone. */}
			{heart && (
				<Pressable
					style={({ pressed }) => [styles.heart, pressed && styles.pressed]}
					hitSlop={HEART_SLOP}
					onPress={heart.onPress}
					accessibilityRole="button"
					accessibilityLabel={
						heart.saved
							? `Remove ${lines.name} from Saved`
							: `Save ${lines.name} again`
					}
				>
					<SaveGlyph
						saved={heart.saved}
						size={HEART_GLYPH}
						color={redline.onPhoto}
					/>
				</Pressable>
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
/** The heart's disc: the feed card's corner disc (`CardCorner`), a tile's size. */
const HEART_DISC = 30;
const HEART_GLYPH = 16;
/** With the disc, Apple's 44pt. */
const HEART_SLOP = 7;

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
	heart: {
		position: "absolute",
		right: 7,
		top: 7,
		width: HEART_DISC,
		height: HEART_DISC,
		borderRadius: HEART_DISC / 2,
		alignItems: "center",
		justifyContent: "center",
		backgroundColor: redline.photoPill,
	},
	pressed: { opacity: 0.7 },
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
