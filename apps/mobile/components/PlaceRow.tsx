/**
 * A place as a list row (phase958): a small square photograph, then the same
 * three lines as `PlaceTile` — name, where, figures with the price first in
 * green — and a home's FMLS number under them. The Saved tab's List, a typed
 * search's answers and the cards under the Search map all draw this one.
 *
 * A row's photograph is too small for the kind's tag, so where kinds are
 * mixed the word leads the second line: "Community · Suwanee, GA".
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
import { type PlaceLines, figuresLine } from "../lib/place/lines";
import { colors } from "../theme/tokens";
import { textStyles } from "../theme/typography";
import { Figures } from "./PlaceTile";

export function PlaceRow({
	imageUrl,
	lines,
	kindWord,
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
	/** "Community" / "City" / "Home" — only where kinds are mixed. */
	kindWord?: string;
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
			{imageUrl ? (
				<Image source={{ uri: imageUrl }} style={styles.thumb} />
			) : (
				<View style={styles.thumb} />
			)}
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
		backgroundColor: colors.surface2,
	},
	body: { flex: 1, minWidth: 0 },
	name: { ...textStyles.headline, color: colors.ink },
	line: { ...textStyles.footnote, color: colors.ink2, marginTop: 1 },
	kind: { color: colors.ink, fontWeight: "600" },
	foot: { ...textStyles.note, color: colors.ink3, marginTop: 1 },
});
