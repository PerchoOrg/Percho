/**
 * What the community Explore page and the city page are both built from
 * (phase371): the type of a row and of a ring, and the Resources block. They
 * were `ExploreBody`'s own until the owner asked for the city page to be
 * brought in line with it (2026-11-22: "把city card explore也做对应的优化").
 * The small tile both pages drew (phase1083) went when their sections became
 * cards (phase1540, phase1551).
 */
import { StyleSheet, View } from "react-native";
import type { KindRow } from "../../lib/community/sections";
import { colors } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { Text } from "../Text";
import { ResourceGrid } from "./ResourceGrid";
import { SectionGlyph } from "./SectionGlyph";

/** The page's side padding and the gap between two of its tiles. */
export const PAGE_PAD = 18;
export const GAP = 10;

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

/** Convenience without photographs: an everyday kind a row, and the places of it. */
export function KindRows({ rows }: { rows: readonly KindRow[] }) {
	return rows.map((r) => (
		<View key={r.kind} style={styles.kind}>
			<View style={styles.kindMark}>
				<SectionGlyph name={r.icon} size={15} />
			</View>
			<View style={styles.kindWords}>
				<Text style={styles.kindName}>{r.kind}</Text>
				<Text style={styles.kindPlaces}>{r.names}</Text>
			</View>
		</View>
	));
}

/** The type a page's rows and rings are set in, shared by both pages. */
export const parts = StyleSheet.create({
	/**
	 * A section's head: "Safety", in sentence case at 19 bold (phase492). It
	 * was `caption` at 10.5 in grey capitals — the smallest text on the page
	 * naming its largest parts. Ink, not the accent (phase367): the accent on
	 * this page is the finding itself — a rank, the community's line on a
	 * chart.
	 */
	tileLabel: { ...textStyles.sectionHead, color: colors.ink },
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
	kind: {
		flexDirection: "row",
		alignItems: "center",
		gap: 10,
		paddingVertical: 6,
	},
	kindMark: {
		width: 30,
		height: 30,
		borderRadius: 15,
		backgroundColor: colors.surface2,
		alignItems: "center",
		justifyContent: "center",
	},
	kindWords: { flex: 1, minWidth: 0 },
	kindName: {
		...textStyles.note,
		fontSize: 11.5,
		fontWeight: "700",
		letterSpacing: 0.5,
		textTransform: "uppercase",
		color: colors.ink3,
	},
	kindPlaces: {
		...textStyles.footnote,
		fontSize: 13.5,
		lineHeight: 18,
		color: colors.ink,
	},
	resources: { marginTop: 18, gap: 12 },
});
