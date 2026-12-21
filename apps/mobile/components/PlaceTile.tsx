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
 *
 * `PhotoTile` (phase1095) writes the words ON the photograph instead: owner,
 * 2026-12-21, 「搜索展示页面能不能更沉浸一点 文字占的有点多 或者说文字能放到
 * 卡片里吗」, then of the two drawn on `/demos/search-saved-v1`… `v3`:
 * 「就全部小图 然后给个大图选项」 — small, two across and upright, unless the
 * buyer asks for large ones, one across. Search draws it, and Saved's grid
 * for every place but a home, whose FMLS number keeps the tile above.
 */
import { LinearGradient } from "expo-linear-gradient";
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
 * A place with its words on its photograph (phase1095): the name, and under
 * it the price in white bold then one more fact — its city, or the minutes
 * to work once a place of work is chosen. `small` is upright and half a row
 * wide; `big` is the row's width, the price at the right.
 */
export function PhotoTile({
	imageUrl,
	name,
	price,
	small,
	big,
	size,
	corner,
	picked,
	heart,
	dim = false,
	style,
	onPress,
	accessibilityLabel,
}: {
	imageUrl?: string;
	name: string;
	price?: string;
	/** After the price on a small tile: "Suwanee", or "45 min". */
	small: string;
	/** Under the name on a big tile: "Suwanee, GA · 45 min at rush hour". */
	big: string;
	size: "small" | "big";
	corner?: ReactNode;
	/** Selecting: whether it is picked. Undefined when not selecting. */
	picked?: boolean;
	heart?: { saved: boolean; onPress: () => void };
	dim?: boolean;
	style?: StyleProp<ViewStyle>;
	onPress: () => void;
	accessibilityLabel: string;
}) {
	const wide = size === "big";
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
			<View
				style={[
					styles.photo,
					wide ? styles.photoBig : styles.photoSmall,
					heart && !heart.saved && styles.dim,
				]}
			>
				{!!imageUrl && (
					<Image source={{ uri: imageUrl }} style={StyleSheet.absoluteFill} />
				)}
				<LinearGradient
					colors={[colors.cardGradFrom, colors.cardGradTo]}
					style={[styles.shade, wide && styles.shadeBig]}
					pointerEvents="none"
				/>
				{!!corner && <View style={styles.corner}>{corner}</View>}
				{wide ? (
					<View style={styles.wordsBig}>
						<View style={styles.wordsBigLeft}>
							<Text style={styles.nameBig} numberOfLines={1}>
								{name}
							</Text>
							<Text style={styles.lineBig} numberOfLines={1}>
								{big}
							</Text>
						</View>
						{!!price && <Text style={styles.priceBig}>{price}</Text>}
					</View>
				) : (
					<View style={styles.wordsSmall}>
						<Text style={styles.nameSmall} numberOfLines={1}>
							{name}
						</Text>
						<Text style={styles.lineSmall} numberOfLines={1}>
							{!!price && <Text style={styles.priceSmall}>{price}</Text>}
							{price && small ? " · " : null}
							{small}
						</Text>
					</View>
				)}
				{selecting && (
					<View style={[styles.tick, picked && styles.tickOn]}>
						{picked && <Text style={styles.tickMark}>✓</Text>}
					</View>
				)}
				{picked && <View style={styles.ring} pointerEvents="none" />}
			</View>
			{heart && (
				<Pressable
					style={({ pressed }) => [styles.heart, pressed && styles.pressed]}
					hitSlop={HEART_SLOP}
					onPress={heart.onPress}
					accessibilityRole="button"
					accessibilityLabel={
						heart.saved ? `Remove ${name} from Saved` : `Save ${name} again`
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

	photo: {
		width: "100%",
		borderRadius: RADIUS,
		overflow: "hidden",
		backgroundColor: colors.surface2,
	},
	photoSmall: { aspectRatio: 3 / 4 },
	photoBig: { aspectRatio: 16 / 10, borderRadius: 16 },
	shade: { position: "absolute", left: 0, right: 0, bottom: 0, height: "45%" },
	shadeBig: { height: "50%" },
	wordsSmall: { position: "absolute", left: 10, right: 10, bottom: 9 },
	nameSmall: { ...textStyles.headline, fontSize: 16, color: colors.onCard },
	lineSmall: { ...textStyles.footnote, fontSize: 13, color: colors.onCardDim },
	priceSmall: { fontWeight: "600", color: colors.onCard },
	wordsBig: {
		position: "absolute",
		left: 14,
		right: 14,
		bottom: 12,
		flexDirection: "row",
		alignItems: "flex-end",
		gap: 10,
	},
	wordsBigLeft: { flex: 1, minWidth: 0 },
	nameBig: {
		...textStyles.headline,
		fontSize: 19,
		fontWeight: "700",
		color: colors.onCard,
	},
	lineBig: { ...textStyles.footnote, fontSize: 14, color: colors.onCardDim },
	priceBig: { ...textStyles.headline, fontSize: 16, color: colors.onCard },
});
