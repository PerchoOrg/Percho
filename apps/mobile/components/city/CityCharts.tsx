/**
 * A city's schools as a ladder of published ranks, and its plans as titles
 * that open to their text.
 *
 * From phase333 this drew every part of the city page as a chart: badges of
 * rankings, tiles with a small chart, a timeline, drive times as bars. Since
 * phase1551 the page is sections (`CitySections.tsx`); what is left here is
 * the two it still uses — the ladder in the sheet at Schools' corner, the
 * plans under "What's next". The shaping is `lib/city/page.ts` (pure,
 * tested); these only draw.
 */
import type { CityDetailDTO, CitySource } from "@percho/shared/city";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { schoolColumns } from "../../lib/city/page";
import { openLink } from "../../lib/open-link";
import { colors, radii } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { Text } from "../Text";

/** "Fortune · 2024" */
const cite = (s: CitySource) => (s.year ? `${s.name} · ${s.year}` : s.name);
/**
 * Open a figure's source (owner 2026-11-15: every ranking links to where it
 * came from), in the in-app browser — `lib/open-link.ts`.
 */
const openSource = (url?: string) => {
	if (url) void openLink(url);
};
/** The mark on a figure that links out. */
const LINK_MARK = " ↗";

// ─── schools ────────────────────────────────────────────────────────────────

export function SchoolLadder({
	education,
}: { education: CityDetailDTO["education"] }) {
	const { columns, colleges } = schoolColumns(education.schools);
	// "in Washington" → "Washington": the state the ranks above are of.
	const ranked = columns.flatMap((c) => c.schools).filter((s) => s.rank);
	const rankedIn = ranked[0]?.scope?.replace(/^in /, "") ?? "Georgia";
	const rankedBy = [
		...new Set(ranked.map((s) => s.source.name.replace(" & World Report", ""))),
	].join(", ");
	return (
		<View style={styles.card}>
			{columns.length > 0 && (
				<View style={styles.ladder}>
					{columns.map((c) => (
						<View key={c.level} style={styles.ladderCol}>
							<Text style={styles.ladderHead}>{c.heading}</Text>
							{c.schools.map((s, i) => (
								<Pressable
									key={s.name}
									style={({ pressed }) => [
										styles.ladderItem,
										pressed && styles.pressed,
									]}
									onPress={() => openSource(s.source.url)}
									disabled={!s.source.url}
									accessibilityRole="link"
									accessibilityLabel={`${s.name}${s.rank ? `, ${s.rank} in ${rankedIn}` : ""} — ${cite(s.source)}`}
								>
									{!!s.rank && (
										<Text
											style={[
												styles.ladderRank,
												i > 0 && styles.ladderRankNext,
											]}
										>
											{s.rank}
										</Text>
									)}
									<Text style={styles.ladderName} numberOfLines={2}>
										{s.name}
										{s.source.url ? LINK_MARK : ""}
									</Text>
								</Pressable>
							))}
						</View>
					))}
				</View>
			)}
			{ranked.length > 0 && (
				<Text
					style={styles.cardFoot}
				>{`Rank in ${rankedIn} · ${rankedBy}`}</Text>
			)}
			{/* Why some of "Suwanee's" schools are another county's — one line,
			    where the reader meets them (it was buried in the sources). */}
			{!!education.note && (
				<Text style={styles.cardFoot}>{education.note}</Text>
			)}
			{colleges.map((c) => (
				<Pressable
					key={c.name}
					style={({ pressed }) => [styles.college, pressed && styles.pressed]}
					onPress={() => openSource(c.source.url)}
					disabled={!c.source.url}
					accessibilityRole="link"
				>
					<Text style={styles.collegeTag}>COLLEGE</Text>
					<Text style={styles.collegeName} numberOfLines={1}>
						{c.name}
						{c.source.url ? LINK_MARK : ""}
					</Text>
				</Pressable>
			))}
			{education.rows.length > 0 && (
				<View style={styles.grad}>
					<Text style={styles.gradHead}>{education.measure}</Text>
					{education.rows.map((row) => (
						<View key={row.label} style={styles.gradRow}>
							<Text style={styles.gradName} numberOfLines={1}>
								{row.label}
							</Text>
							<View style={styles.gradTrack}>
								<View
									style={[
										row.baseline ? styles.gradOther : styles.gradFill,
										{ width: `${row.pct}%` },
									]}
								/>
							</View>
							<Text style={styles.gradValue}>{row.display}</Text>
						</View>
					))}
				</View>
			)}
		</View>
	);
}

// ─── plans, sources ─────────────────────────────────────────────────────────

/** A title that opens to its text. */
function Fold({
	title,
	children,
}: { title: string; children: React.ReactNode }) {
	const [open, setOpen] = useState(false);
	return (
		<View>
			<Pressable
				onPress={() => setOpen((o) => !o)}
				accessibilityRole="button"
				accessibilityState={{ expanded: open }}
				style={styles.foldRow}
			>
				<Text style={styles.foldTitle}>{title}</Text>
				<Text style={styles.foldChevron}>{open ? "–" : "+"}</Text>
			</Pressable>
			{open && <View style={styles.foldBody}>{children}</View>}
		</View>
	);
}

export function PlanList({
	planning,
	plain,
}: {
	planning: CityDetailDTO["planning"];
	/** Inside a card of its own already: no frame around the rows (phase1551). */
	plain?: boolean;
}) {
	return (
		<View style={plain ? undefined : styles.card}>
			{planning.map((p, i) => (
				<View key={p.title} style={i > 0 && styles.divider}>
					<Fold title={p.title}>
						<Text style={styles.foldText}>{p.text}</Text>
					</Fold>
				</View>
			))}
		</View>
	);
}

// ─── styles ─────────────────────────────────────────────────────────────────

const tiny = {
	...textStyles.caption,
	fontSize: 13,
	color: colors.ink3,
	textTransform: "none",
	letterSpacing: 0,
} as const;

const styles = StyleSheet.create({
	card: {
		backgroundColor: colors.surface,
		borderRadius: radii.tile,
		borderWidth: StyleSheet.hairlineWidth,
		borderColor: colors.border,
		padding: 14,
	},
	cardFoot: { ...tiny, marginTop: 10 },
	divider: {
		borderTopWidth: StyleSheet.hairlineWidth,
		borderTopColor: colors.border,
	},

	ladder: { flexDirection: "row", gap: 10 },
	ladderCol: { flex: 1, gap: 8 },
	ladderHead: { ...textStyles.caption, fontSize: 13, color: colors.ink2 },
	ladderItem: { gap: 1 },
	// Ink, not the accent: the owner asked for school standings in ordinary
	// type, not as green headline figures (2026-11-22).
	ladderRank: {
		...textStyles.title1,
		fontSize: 28,
		lineHeight: 33,
		color: colors.ink,
		fontVariant: ["tabular-nums"],
	},
	ladderRankNext: { fontSize: 20, lineHeight: 24, color: colors.ink },
	ladderName: {
		...textStyles.footnote,
		fontSize: 14,
		lineHeight: 18,
		color: colors.ink,
	},
	college: {
		flexDirection: "row",
		alignItems: "center",
		gap: 8,
		marginTop: 12,
		paddingTop: 12,
		borderTopWidth: StyleSheet.hairlineWidth,
		borderTopColor: colors.border,
	},
	collegeTag: {
		...textStyles.caption,
		fontSize: 12,
		color: colors.ink2,
		borderWidth: 1,
		borderColor: colors.ink2,
		borderRadius: radii.pill,
		paddingHorizontal: 7,
		paddingVertical: 2,
		overflow: "hidden",
	},
	collegeName: {
		...textStyles.footnote,
		fontSize: 16,
		fontWeight: "600",
		color: colors.ink,
		flexShrink: 1,
	},
	grad: {
		marginTop: 12,
		paddingTop: 12,
		borderTopWidth: StyleSheet.hairlineWidth,
		borderTopColor: colors.border,
		gap: 6,
	},
	gradHead: { ...tiny, color: colors.ink2 },
	gradRow: { flexDirection: "row", alignItems: "center", gap: 8 },
	gradName: {
		...textStyles.footnote,
		fontSize: 14,
		color: colors.ink,
		width: 118,
	},
	gradTrack: {
		flex: 1,
		height: 8,
		borderRadius: 4,
		backgroundColor: colors.surface2,
		overflow: "hidden",
	},
	gradFill: { height: 8, borderRadius: 4, backgroundColor: colors.accent },
	gradOther: {
		height: 8,
		borderRadius: 4,
		backgroundColor: colors.seriesMuted,
	},
	gradValue: {
		...textStyles.footnote,
		fontSize: 14,
		fontWeight: "700",
		color: colors.ink,
		width: 50,
		textAlign: "right",
		fontVariant: ["tabular-nums"],
	},

	foldRow: {
		flexDirection: "row",
		justifyContent: "space-between",
		alignItems: "center",
		gap: 10,
		paddingVertical: 10,
	},
	foldTitle: {
		...textStyles.footnote,
		fontSize: 16,
		fontWeight: "600",
		color: colors.ink,
		flexShrink: 1,
	},
	foldChevron: {
		fontSize: 20,
		color: colors.ink3,
		width: 18,
		textAlign: "center",
	},
	foldBody: { paddingBottom: 10, gap: 8 },
	foldText: {
		...textStyles.footnote,
		fontSize: 15,
		lineHeight: 22,
		color: colors.ink2,
	},
	pressed: { opacity: 0.6 },
});
