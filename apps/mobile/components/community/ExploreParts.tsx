/**
 * What the community Explore page and the city page are both built from
 * (phase371): the tile — small, one figure, since phase1083 — the rows and
 * rings their sheets draw, and the Resources block. They were `ExploreBody`'s
 * own until the owner asked for the city page to be brought in line with it
 * (2026-11-22: "把city card explore也做对应的优化").
 */
import { Pressable, StyleSheet, View } from "react-native";
import { colors } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { Text } from "../Text";
import { ResourceGrid } from "./ResourceGrid";

/** The page's side padding and the gap between two tiles — a half tile's width follows from both. */
export const PAGE_PAD = 18;
export const GAP = 10;

/**
 * A tile as both pages draw it (phase1083): half the row, its head, ONE
 * figure and one line of words under it — and, for Potential, its small chart
 * as `children`. The whole of it opens its sheet.
 *
 * The owner's rule for these pages is a screen under the film: a tile is a
 * figure or a word, at most one line, the chart behind a tap (2026-11-16).
 * They had drifted to a full row each, 120–190 pt of rows, rings and a donut
 * that the sheet drew again; he took the small form on
 * `/demos/app-subtraction-v1` (2026-12-20: 「全部按照推荐的做」). What a tile
 * no longer draws is in its sheet.
 */
export function Tile({
	label,
	figure,
	line,
	width,
	onPress,
	children,
}: {
	label: string;
	figure: string;
	line?: string | undefined;
	width: number;
	onPress: () => void;
	children?: React.ReactNode;
}) {
	return (
		<Pressable
			style={({ pressed }) => [
				styles.tile,
				{ width },
				pressed && styles.pressed,
			]}
			onPress={onPress}
			accessibilityRole="button"
			accessibilityLabel={`${label} — more`}
		>
			<View style={styles.tileHead}>
				<Text style={parts.tileLabel}>{label}</Text>
				<Text style={styles.chevron}>›</Text>
			</View>
			{/* One line: a long figure ("2002 – 2025") shrinks before it wraps. */}
			<Text
				style={parts.figure}
				numberOfLines={1}
				adjustsFontSizeToFit
				minimumFontScale={0.6}
			>
				{figure}
			</Text>
			{!!line && (
				<Text style={parts.foot} numberOfLines={2}>
					{line}
				</Text>
			)}
			{children}
		</Pressable>
	);
}

/**
 * Resources: links under their headings, each as its site's own icon with
 * the word under it (`ResourceGrid`, phase686). It was a row of pills a
 * heading, scrolling sideways (owner 2026-11-22: "链接最好用logo和文字 更醒目").
 */
export function Resources({
	groups,
}: {
	groups: readonly {
		group: string;
		links: readonly { label: string; url: string }[];
	}[];
}) {
	if (groups.length === 0) return null;
	return (
		<View style={styles.resources}>
			<Text style={parts.tileLabel}>Tools</Text>
			<ResourceGrid groups={groups} rows={{ bleed: PAGE_PAD }} />
		</View>
	);
}

/** The type and layout a tile's content is set in, shared by both pages. */
export const parts = StyleSheet.create({
	grid: { flexDirection: "row", flexWrap: "wrap", gap: GAP, marginTop: 16 },
	/**
	 * A section's head: "Safety", in sentence case at 19 bold (phase492). It
	 * was `caption` at 10.5 in grey capitals — the smallest text on the page
	 * naming its largest parts. Ink, not the accent (phase367): the accent on
	 * this page is the finding itself — a rank, the community's line on a
	 * chart.
	 */
	tileLabel: { ...textStyles.sectionHead, color: colors.ink },
	/**
	 * A small tile's one figure: 26, the size a figure had in half a tile's
	 * width when tiles were a full row of cells (phase390).
	 */
	figure: {
		...textStyles.title2,
		fontSize: 26,
		fontWeight: "800",
		color: colors.ink,
		fontVariant: ["tabular-nums"],
		marginTop: 4,
	},
	foot: {
		...textStyles.footnote,
		fontSize: 13,
		color: colors.ink2,
		marginTop: 5,
	},
	/**
	 * A row, every one the same three voices (phase382 — owner 2026-11-23:
	 * "每一个section 字体 粗细 名字 类型 距离 排名 看不出重点"): a name in
	 * plain ink, a quieter grey word after it, and ONE semibold figure at the
	 * right edge — the row's finding. Names were semibold too, so a tile was
	 * bold from edge to edge, and which of the distance, the rank or the time
	 * was bold changed from tile to tile. The tiles hold no rows since
	 * phase1083; these are the city sheets'.
	 */
	rowName: {
		...textStyles.footnote,
		fontSize: 16,
		color: colors.ink,
		flex: 1,
		minWidth: 0,
	},
	/** The row's quieter second fact: a distance beside a rank, "a month". */
	rowAside: {
		...textStyles.footnote,
		color: colors.ink2,
		fontVariant: ["tabular-nums"],
	},
	/** The row's finding: a distance, a rank, a time, a price. */
	rowFigure: {
		...textStyles.footnote,
		fontSize: 16,
		fontWeight: "600",
		color: colors.ink,
		textAlign: "right",
		fontVariant: ["tabular-nums"],
	},
	/** A figure column wide enough for "Top 100%", so the distances before it line up. */
	rowShare: { width: 78 },

	/**
	 * Columns rather than rows (phase390): one cell a school — its ring, its
	 * name, its distance. The Schools tile's until phase1083, now the top of
	 * the sheet it opens.
	 */
	cells: { flexDirection: "row", gap: 10, marginTop: 8 },
	cell: { flex: 1, minWidth: 0, gap: 2 },
	cellCenter: { alignItems: "center", gap: 4 },
	cellLabel: { ...textStyles.footnote, fontSize: 13, color: colors.ink2 },
	cellName: { ...textStyles.footnote, fontSize: 14, color: colors.ink },
	cellNameCenter: { textAlign: "center", lineHeight: 18 },
	/** Inside a ring: a small word over the figure. */
	ringTop: {
		...textStyles.footnote,
		fontSize: 12,
		lineHeight: 14,
		color: colors.ink2,
	},
	ringValue: {
		...textStyles.footnote,
		fontSize: 16,
		fontWeight: "600",
		lineHeight: 19,
		color: colors.ink,
	},
});

const styles = StyleSheet.create({
	pressed: { opacity: 0.7 },
	/**
	 * A section of the page, not a card on it (phase492): a hairline under it
	 * and nothing round the sides. The white-card-on-paper tile had lost its
	 * ground when the page went white, and the card's own 12pt of padding is
	 * what the larger type needed back. The rule closes a section rather than
	 * opening it, so the first one starts clean under the page's band.
	 */
	tile: {
		borderBottomWidth: StyleSheet.hairlineWidth,
		borderBottomColor: colors.border,
		paddingTop: 6,
		paddingBottom: 18,
	},
	tileHead: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "space-between",
	},
	chevron: {
		...textStyles.footnote,
		fontSize: 20,
		lineHeight: 20,
		color: colors.ink3,
	},
	resources: { marginTop: 18, gap: 12 },
});
