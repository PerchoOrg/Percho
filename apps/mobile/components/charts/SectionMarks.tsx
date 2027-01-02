/**
 * The marks a city's and a metro area's sections share (phase1551): a line
 * with a dot for each of a kind, rows of bars on one scale, two or three
 * figures across, a small caption over a part of a card.
 *
 * Plain Views, as `Marks.tsx`; what each says is worked out in
 * `lib/city/sections.ts` and `lib/area/sections.ts`.
 */
import { StyleSheet, View } from "react-native";
import type { Ruler, WorkFigure } from "../../lib/city/sections";
import { colors } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { Text } from "../Text";

/** A caption over a part of a card: "Largest employers · 2025". */
export function Caption({ children }: { children: string }) {
	return <Text style={styles.caption}>{children}</Text>;
}

// ─── a line with a dot for each ─────────────────────────────────────────────

const LABEL = 150;

/** Which way a label over the line runs from its dot, so it stays on the card. */
function side(at: number): "left" | "right" | "center" {
	return at < 0.22 ? "left" : at > 0.78 ? "right" : "center";
}

export function RulerLine({ ruler }: { ruler: Ruler }) {
	const pct = (at: number) => `${at * 100}%` as const;
	const where = side(ruler.own.at);
	return (
		<View style={styles.ruler}>
			<View
				style={[
					styles.own,
					where === "left" && { left: pct(ruler.own.at) },
					where === "right" && { right: pct(1 - ruler.own.at) },
					where === "center" && {
						left: pct(ruler.own.at),
						marginLeft: -LABEL / 2,
					},
					{
						alignItems:
							where === "center"
								? "center"
								: `flex-${where === "left" ? "start" : "end"}`,
					},
				]}
			>
				<Text style={styles.ownFigure}>{ruler.own.figure}</Text>
				<Text style={styles.ownName} numberOfLines={1}>
					{ruler.own.name}
				</Text>
			</View>
			<View style={styles.line} />
			{ruler.dots.map((at, i) => (
				<View
					// Dots on a line: the position is the identity.
					// biome-ignore lint/suspicious/noArrayIndexKey: see above
					key={i}
					style={[styles.dot, { left: pct(at) }]}
				/>
			))}
			<View style={[styles.ownDot, { left: pct(ruler.own.at) }]} />
			<View style={styles.ends}>
				<View style={styles.end}>
					<Text style={styles.endFigure}>{ruler.low.figure}</Text>
					<Text style={styles.endName} numberOfLines={1}>
						{ruler.low.name}
					</Text>
				</View>
				<View style={[styles.end, styles.endRight]}>
					<Text style={styles.endFigure}>{ruler.high.figure}</Text>
					<Text style={styles.endName} numberOfLines={1}>
						{ruler.high.name}
					</Text>
				</View>
			</View>
		</View>
	);
}

// ─── rows of bars ───────────────────────────────────────────────────────────

export interface BarRow {
	who: string;
	display: string;
	/** 0–1 of the longest. */
	share: number;
	/** The place the page is about: drawn darker. */
	own?: boolean;
}

/** A name's column wide enough for the longest of them ("Langston Hughes HS"), up to 140. */
export const nameColumn = (names: readonly string[], least: number): number =>
	Math.min(
		140,
		Math.max(
			least,
			Math.ceil(Math.max(0, ...names.map((n) => n.length)) * 7.4),
		),
	);

export function BarRows({
	rows,
	name = 84,
	figure = 44,
}: {
	rows: readonly BarRow[];
	/** The widths of the name's column and the figure's. */
	name?: number;
	figure?: number;
}) {
	return (
		<>
			{rows.map((r) => (
				<View key={r.who} style={styles.barRow}>
					<Text
						style={[styles.barWho, { width: name }, r.own && styles.barOwn]}
						numberOfLines={1}
					>
						{r.who}
					</Text>
					<View style={styles.barTrack}>
						<View
							style={[
								styles.bar,
								{ width: `${Math.max(2, Math.round(r.share * 100))}%` },
								r.own !== false && styles.barFillOwn,
							]}
						/>
					</View>
					<Text
						style={[
							styles.barFigure,
							{ width: figure },
							r.own && styles.barOwn,
						]}
					>
						{r.display}
					</Text>
				</View>
			))}
		</>
	);
}

// ─── figures across ─────────────────────────────────────────────────────────

export function Figures({ figures }: { figures: readonly WorkFigure[] }) {
	if (figures.length === 0) return null;
	return (
		<View style={styles.figures}>
			{figures.map((f, i) => (
				<View key={f.label} style={[styles.cell, i > 0 && styles.cellNext]}>
					<View style={styles.cellFigure}>
						<Text style={styles.cellValue}>{f.figure}</Text>
						{!!f.unit && <Text style={styles.cellUnit}>{f.unit}</Text>}
					</View>
					<Text style={styles.cellLabel}>{f.label}</Text>
					{!!f.note && <Text style={styles.cellNote}>{f.note}</Text>}
				</View>
			))}
		</View>
	);
}

const styles = StyleSheet.create({
	caption: {
		...textStyles.note,
		fontSize: 11.5,
		fontWeight: "700",
		letterSpacing: 0.5,
		textTransform: "uppercase",
		color: colors.ink3,
		marginTop: 14,
		marginBottom: 5,
	},

	ruler: { height: 92, marginTop: 8, marginHorizontal: 6 },
	own: { position: "absolute", top: 0, width: LABEL },
	ownFigure: {
		...textStyles.footnote,
		fontSize: 15,
		lineHeight: 19,
		fontWeight: "800",
		color: colors.ink,
		fontVariant: ["tabular-nums"],
	},
	ownName: { ...textStyles.note, lineHeight: 16, color: colors.ink2 },
	line: {
		position: "absolute",
		left: 0,
		right: 0,
		top: 47,
		height: 2,
		borderRadius: 1,
		backgroundColor: colors.border,
	},
	dot: {
		position: "absolute",
		top: 44,
		width: 8,
		height: 8,
		marginLeft: -4,
		borderRadius: 4,
		backgroundColor: colors.accent,
		opacity: 0.35,
	},
	ownDot: {
		position: "absolute",
		top: 40,
		width: 16,
		height: 16,
		marginLeft: -8,
		borderRadius: 8,
		borderWidth: 2,
		borderColor: colors.surface,
		backgroundColor: colors.ink,
	},
	ends: {
		position: "absolute",
		left: 0,
		right: 0,
		top: 58,
		flexDirection: "row",
		justifyContent: "space-between",
	},
	end: { maxWidth: "48%" },
	endRight: { alignItems: "flex-end" },
	endFigure: {
		...textStyles.footnote,
		fontSize: 13,
		lineHeight: 17,
		fontWeight: "700",
		color: colors.ink2,
		fontVariant: ["tabular-nums"],
	},
	endName: { ...textStyles.note, lineHeight: 16, color: colors.ink3 },

	barRow: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 22 },
	barWho: { ...textStyles.footnote, fontSize: 13, color: colors.ink2 },
	barOwn: { color: colors.ink },
	barTrack: {
		flex: 1,
		height: 6,
		borderRadius: 3,
		backgroundColor: colors.surface2,
		overflow: "hidden",
	},
	bar: { height: 6, borderRadius: 3, backgroundColor: colors.seriesMuted },
	barFillOwn: { backgroundColor: colors.accent },
	barFigure: {
		...textStyles.footnote,
		fontSize: 13,
		fontWeight: "600",
		color: colors.ink2,
		textAlign: "right",
		fontVariant: ["tabular-nums"],
	},

	figures: { flexDirection: "row", marginTop: 2 },
	cell: { flex: 1, minWidth: 0 },
	cellNext: {
		paddingLeft: 9,
		borderLeftWidth: StyleSheet.hairlineWidth,
		borderLeftColor: colors.border,
	},
	cellFigure: { flexDirection: "row", alignItems: "baseline", gap: 3 },
	cellValue: {
		...textStyles.footnote,
		fontSize: 20,
		lineHeight: 26,
		fontWeight: "800",
		letterSpacing: -0.2,
		color: colors.ink,
		fontVariant: ["tabular-nums"],
	},
	cellUnit: {
		...textStyles.footnote,
		fontSize: 12.5,
		fontWeight: "600",
		color: colors.ink,
	},
	cellLabel: {
		...textStyles.note,
		fontSize: 12.5,
		lineHeight: 16,
		color: colors.ink2,
	},
	cellNote: {
		...textStyles.note,
		fontSize: 11.5,
		lineHeight: 15,
		color: colors.ink3,
		marginTop: 1,
	},
});
