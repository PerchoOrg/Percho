/**
 * A place in a grid with its words on its photograph (`PhotoTile`) — the
 * Search finder's tile and Saved's — and the pieces it and the rows share:
 * the kind's word tag (`PlaceTag`) and the figures line (`Figures`).
 *
 * Owner, 2026-12-21, 「搜索展示页面能不能更沉浸一点 文字占的有点多 或者说文字能
 * 放到卡片里吗」, then of the two drawn on `/demos/search-saved-v1`… `v3`:
 * 「就全部小图 然后给个大图选项」 — small, two across and upright, unless the
 * buyer asks for large ones, one across. Saved draws every save on it — a
 * home too, its FMLS number the last line on the photo (「homes也得是同样的
 * 卡片格式」). Until phase1095 the words stood under the photograph (phase772,
 * the three lines of `lib/place/lines.ts`, phase958).
 *
 * On the photograph: the kind as a word tag, the tick while selecting, the
 * ring once picked; where an agent chooses, the tick is a button and the tile
 * opens the place (phase1676); on Saved, a heart in the top right (phase1083; owner,
 * 2026-12-20: 「全部按照推荐的做」) — a button of its own inside the tile. A
 * tile whose heart came off stays, faded, the heart an outline that puts the
 * save back; the tab decides when it goes (`lib/saved/lifted.ts`).
 */
import { LinearGradient } from "expo-linear-gradient";
import type { ReactNode } from "react";
import {
	Pressable,
	type StyleProp,
	StyleSheet,
	type TextStyle,
	View,
	type ViewStyle,
} from "react-native";
import { type PlaceLines, figuresLine } from "../lib/place/lines";
import { type KindWord, colors, kindFill, redline } from "../theme/tokens";
import { textStyles } from "../theme/typography";
import { SaveGlyph } from "./SaveGlyph";
import { Text } from "./Text";
import { TimedImage } from "./TimedImage";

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
	foot,
	size,
	corner,
	picked,
	pick,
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
	/** A last small line — a home's FMLS number. */
	foot?: string;
	size: "small" | "big";
	corner?: ReactNode;
	/** Selecting: whether it is picked. Undefined when not selecting. */
	picked?: boolean;
	/**
	 * Selecting where a tap on the tile opens the place: the tick is a button
	 * of its own (phase1676). `blocked`: no more can be picked.
	 */
	pick?: { blocked: boolean; onPress: () => void };
	heart?: { saved: boolean; onPress: () => void };
	dim?: boolean;
	style?: StyleProp<ViewStyle>;
	onPress: () => void;
	accessibilityLabel: string;
}) {
	const wide = size === "big";
	const selecting = picked !== undefined && !pick;
	const mark = picked && <Text style={styles.tickMark}>✓</Text>;
	return (
		<Pressable
			style={[style, dim && styles.dim]}
			disabled={dim}
			onPress={onPress}
			accessibilityRole={selecting ? "checkbox" : "button"}
			accessibilityState={
				selecting ? { checked: picked } : pick && { selected: picked ?? false }
			}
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
					<TimedImage
						source={{ uri: imageUrl }}
						style={StyleSheet.absoluteFill}
						// Android: decoded at the size drawn (`CardPhoto`).
						resizeMethod="resize"
					/>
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
							{!!foot && (
								<Text style={styles.footSmall} numberOfLines={1}>
									{foot}
								</Text>
							)}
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
						{!!foot && (
							<Text style={styles.footSmall} numberOfLines={1}>
								{foot}
							</Text>
						)}
					</View>
				)}
				{selecting && (
					<View style={[styles.tick, picked && styles.tickOn]}>{mark}</View>
				)}
				{picked && <View style={styles.ring} pointerEvents="none" />}
			</View>
			{pick && (
				<Pressable
					style={styles.pick}
					onPress={pick.onPress}
					disabled={pick.blocked}
					accessibilityRole="checkbox"
					accessibilityState={{
						checked: picked ?? false,
						disabled: pick.blocked,
					}}
					accessibilityLabel={`Select ${name}`}
				>
					<View
						style={[
							styles.tick,
							styles.tickBig,
							picked && styles.tickOn,
							pick.blocked && styles.dim,
						]}
					>
						{mark}
					</View>
				</Pressable>
			)}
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
 * The figures line: the price in bold black, the rest after it in the line's
 * own grey (the price was green until phase1652.6, see `PlaceRow`). Each figure
 * carries no-break spaces, so a wrap moves one whole.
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
 * and sentence case — it was an uppercase tracked pill. On its kind's colour
 * since phase1652, as on the card; it was a white chip.
 */
export function PlaceTag({ word }: { word: KindWord }) {
	return (
		<View style={[styles.tag, { backgroundColor: kindFill[word] }]}>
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
	/** The corner, for a thumb. */
	pick: { position: "absolute", right: 0, top: 0, width: 60, height: 60 },
	tickBig: { width: 28, height: 28, borderRadius: 14 },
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
	price: { color: colors.ink, fontWeight: "600" },
	tag: {
		paddingHorizontal: 7,
		paddingVertical: 3,
		borderRadius: 6,
	},
	tagTxt: {
		...textStyles.caption,
		textTransform: "none",
		letterSpacing: 0,
		color: colors.onCard,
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
	footSmall: { ...textStyles.note, color: colors.onCardDim },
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
