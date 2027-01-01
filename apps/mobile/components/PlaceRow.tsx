/**
 * A place as a list row (phase958): a small square photograph, then the same
 * three lines as `PlaceTile` — name, where, figures with the price first and
 * bold — and a home's FMLS number under them. The Saved tab's List, a typed
 * search's answers and the cards under the Search map all draw this one.
 *
 * A square photograph is too small for the kind's tag, so where kinds are
 * mixed the word leads the second line: "Community · Suwanee, GA", and the
 * photograph has an edge in the kind's colour, as its mark on the map has. The
 * words are black and grey, the price too: with the kind's word in colour
 * beside a green price one card had three (owner, 2027-01-01: 「同一个卡片上的
 * 颜色太杂乱了」, then C of `/demos/card-colours-v1`: 「颜色放到照片边上」).
 * On Search the card's own outline has the colour instead (`KindOutline`).
 * The Saved list draws the grid's tile on its side instead (phase961, owner:
 * 「saved list 和grid保持文字一致格式」): a 4:3 photograph with the tag on it.
 */
import type { ReactNode } from "react";
import {
	Image,
	Pressable,
	type StyleProp,
	StyleSheet,
	View,
	type ViewStyle,
} from "react-native";
import { coverWideUrl } from "../lib/api/base";
import { type PlaceLines, figuresLine } from "../lib/place/lines";
import { type KindWord, colors, kindLine } from "../theme/tokens";
import { textStyles } from "../theme/typography";
import { Figures } from "./PlaceTile";
import { Text } from "./Text";

export function PlaceRow({
	imageUrl,
	lines,
	corner,
	kindWord,
	edge = true,
	foot,
	right,
	rule = false,
	dim = false,
	style,
	onPress,
	accessibilityRole = "button",
	accessibilityState,
}: {
	imageUrl?: string;
	lines: PlaceLines;
	/**
	 * Drawn over the photograph's top left — the kind's tag. The photograph is
	 * then the grid's 4:3, wide enough to hold it.
	 */
	corner?: ReactNode;
	/** "Community" / "City" / "Home" — only where kinds are mixed. */
	kindWord?: string;
	/** False where the card round the row has the kind's colour. */
	edge?: boolean;
	/** A home's FMLS number. */
	foot?: string;
	/** The selection tick, when selecting. */
	right?: ReactNode;
	/** A hairline above — every row but the first. */
	rule?: boolean;
	dim?: boolean;
	style?: StyleProp<ViewStyle>;
	onPress: () => void;
	accessibilityRole?: "button" | "checkbox";
	accessibilityState?: { checked: boolean };
}) {
	const kind = edge && kindWord && isKind(kindWord) ? kindWord : undefined;
	return (
		<Pressable
			style={[styles.row, rule && styles.rule, dim && styles.dim, style]}
			disabled={dim}
			onPress={onPress}
			accessibilityRole={accessibilityRole}
			{...(accessibilityState ? { accessibilityState } : {})}
			accessibilityLabel={[
				kindWord,
				lines.name,
				lines.where,
				figuresLine(lines),
			]
				.filter(Boolean)
				.join(", ")}
		>
			<View
				style={[
					styles.thumb,
					!!corner && styles.thumbWide,
					kind && [styles.edge, { borderColor: kindLine[kind] }],
				]}
			>
				{!!imageUrl && (
					<Image
						source={{ uri: coverWideUrl(imageUrl) }}
						style={StyleSheet.absoluteFill}
						// Android: decoded at the size drawn (`CardPhoto`).
						resizeMethod="resize"
					/>
				)}
				{!!corner && <View style={styles.corner}>{corner}</View>}
			</View>
			<View style={styles.body}>
				<Text style={styles.name} numberOfLines={1}>
					{lines.name}
				</Text>
				{(!!kindWord || !!lines.where) && (
					<Text style={styles.line} numberOfLines={1}>
						{!!kindWord && <Text style={styles.kind}>{kindWord}</Text>}
						{kindWord && lines.where ? " · " : null}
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
			{right}
		</Pressable>
	);
}

/** Not "1.2 mi away", which stands there too. */
const isKind = (word: string): word is KindWord => word in kindLine;

const styles = StyleSheet.create({
	row: {
		flexDirection: "row",
		alignItems: "flex-start",
		gap: 12,
		paddingVertical: 11,
	},
	rule: {
		borderTopWidth: StyleSheet.hairlineWidth,
		borderTopColor: colors.border,
	},
	dim: { opacity: 0.34 },
	thumb: {
		width: 60,
		height: 60,
		borderRadius: 10,
		overflow: "hidden",
		backgroundColor: colors.surface2,
	},
	thumbWide: { width: 100, height: 75 },
	edge: { borderWidth: 2.5 },
	corner: { position: "absolute", left: 5, top: 5 },
	body: { flex: 1, minWidth: 0 },
	name: { ...textStyles.headline, color: colors.ink },
	line: { ...textStyles.footnote, color: colors.ink2, marginTop: 1 },
	kind: { color: colors.ink, fontWeight: "600" },
	foot: { ...textStyles.note, color: colors.ink3, marginTop: 1 },
});
