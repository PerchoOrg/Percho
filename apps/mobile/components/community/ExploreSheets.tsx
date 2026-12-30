/**
 * What a sheet on a city's page and a metro area's is set in, and the one
 * sheet a city borrows whole: what a month of owning costs.
 *
 * It held every sheet a tile on the community explore page opened (phase339).
 * That page has had no tiles and no sheets since phase1540 — its sections
 * show what they have (`ExploreSections.tsx`) — and what was only theirs went
 * with them.
 */
import type { CommunityProfile } from "@percho/shared/community-profile";
import { StyleSheet, View } from "react-native";
import { colors, radii } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { Text } from "../Text";

/**
 * What a month of owning costs before the mortgage (phase370). It was the
 * last block of the home value sheet; the page gives it its own tile, so it
 * has its own sheet.
 */
export function HoldingCost({
	holding,
}: {
	holding: NonNullable<NonNullable<CommunityProfile["homeValue"]>["holding"]>;
}) {
	const total = holding.rows.reduce((a, r) => a + r.usd, 0);
	return (
		<>
			<Text style={styles.title}>What it costs to hold</Text>
			<View style={styles.block}>
				<Text style={styles.big}>{holding.display}</Text>
				<Text style={styles.caption}>{holding.basis}</Text>
				<View style={styles.costBar}>
					{holding.rows.map((r, i) => (
						<View
							key={r.label}
							style={[
								styles.costPart,
								{ flex: r.usd / (total || 1) },
								i === 0 && styles.costLead,
							]}
						/>
					))}
				</View>
				{holding.rows.map((r, i) => (
					<View key={r.label} style={styles.costRow}>
						<View style={[styles.costSwatch, i === 0 && styles.costLead]} />
						<Text style={styles.costLabel}>
							{r.label}
							{!!r.note && <Text style={styles.rowNote}>{`  ${r.note}`}</Text>}
						</Text>
						<Text style={styles.costValue}>${r.usd}</Text>
					</View>
				))}
			</View>
		</>
	);
}

const styles = StyleSheet.create({
	body: { paddingHorizontal: 18, paddingTop: 6, paddingBottom: 36 },
	title: { ...textStyles.title2, color: colors.ink, marginBottom: 12 },
	// The sheet is white; its blocks are the page's paper, recessed.
	block: {
		backgroundColor: colors.bg,
		borderRadius: radii.btn,
		padding: 14,
		marginBottom: 10,
	},
	group: {
		...textStyles.caption,
		fontSize: 12,
		color: colors.ink2,
		marginTop: 6,
		marginBottom: 2,
	},
	caption: {
		...textStyles.footnote,
		fontSize: 14,
		lineHeight: 20,
		color: colors.ink2,
		marginTop: 8,
	},
	rowTitle: {
		...textStyles.footnote,
		fontSize: 16,
		fontWeight: "600",
		color: colors.ink,
	},
	rowNote: { ...textStyles.footnote, fontSize: 13, color: colors.ink2 },
	rankRow: {
		flexDirection: "row",
		alignItems: "center",
		gap: 10,
		paddingVertical: 7,
	},
	rankValue: {
		...textStyles.headline,
		color: colors.ink,
		fontVariant: ["tabular-nums"],
	},
	/** A "Homes here" figure: to the right of its label, wrapping under itself. */
	homesValue: { flex: 1, textAlign: "right" },
	big: { ...textStyles.display, fontSize: 34, color: colors.ink },
	costBar: {
		flexDirection: "row",
		gap: 2,
		height: 14,
		marginTop: 12,
		marginBottom: 8,
	},
	costPart: { backgroundColor: colors.seriesMuted, borderRadius: 3 },
	costLead: { backgroundColor: colors.accent },
	costRow: {
		flexDirection: "row",
		alignItems: "center",
		gap: 8,
		paddingVertical: 4,
	},
	costSwatch: {
		width: 10,
		height: 10,
		borderRadius: 3,
		backgroundColor: colors.seriesMuted,
	},
	costLabel: {
		...textStyles.footnote,
		fontSize: 16,
		color: colors.ink,
		flex: 1,
	},
	costValue: {
		...textStyles.footnote,
		fontSize: 16,
		fontWeight: "600",
		color: colors.ink,
		fontVariant: ["tabular-nums"],
	},
});

/**
 * The sheets' own type and layout — the body's padding, the title, a block,
 * a row's title and note, a figure at a row's right, a caption — for a sheet
 * drawn outside this file: a metro area's (phase1465), so that it is set in
 * what a community's is.
 */
export const sheetParts = styles;
