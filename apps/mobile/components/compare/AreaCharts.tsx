/**
 * The two pictures of a metro-area side-by-side (phase1553), in the
 * comparison's own lanes: every county of each area on one scale, and the
 * twelve months, low to high, with the wet days under them. What they say is
 * `lib/area/compare-rows.ts`. Plain Views: no lane is marked, since a
 * county's price and a cold month are figures, not a better and a worse.
 */
import { StyleSheet, View } from "react-native";
import type { CountyScale, MonthsView } from "../../lib/area/compare-rows";
import { colors, explore } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { Text } from "../Text";
import { Card, PartHead, RowLabel, fitFor } from "./CompareTabs";

/** Room over the highest mark and under the lowest for the line that names it. */
const PAD = 16;
/** A mark's name is two lines: its figure, then the county. */
const NAME_H = 30;
/** A line of the scale, its figure at the left end. */
const LINE_H = 14;

export function CountyCard({
	title,
	aside,
	scale,
	tall,
}: { title: string; aside: string; scale: CountyScale; tall: number }) {
	const fit = fitFor(scale.lanes.length);
	const top = (at: number) => PAD + (1 - at) * (tall - PAD * 2);
	return (
		<Card>
			<PartHead title={title} aside={aside} />
			<View style={{ height: tall, marginTop: 6 }}>
				{scale.lines.map((l) => (
					<View
						key={l.say}
						style={[styles.line, { top: top(l.at) - LINE_H / 2 }]}
					>
						<Text style={styles.axis}>{l.say}</Text>
						<View style={styles.rule} />
					</View>
				))}
				<View style={[styles.lanes, { gap: fit.gap }]}>
					<View style={{ width: fit.lab }} />
					{scale.lanes.map((lane, i) => (
						// biome-ignore lint/suspicious/noArrayIndexKey: a lane is its place in the row; the places never reorder
						<View key={i} style={styles.lane}>
							{lane?.counties.map((at, k) => (
								// biome-ignore lint/suspicious/noArrayIndexKey: two counties can share a figure; the marks never reorder
								<View key={k} style={[styles.county, { top: top(at) - 1.5 }]} />
							))}
							{lane?.whole !== undefined && (
								<View style={[styles.whole, { top: top(lane.whole) - 2.5 }]} />
							)}
							{lane &&
								(
									[
										[lane.high, top(lane.high.at) - 10],
										[
											lane.low,
											// Two ends close together do not write over each other.
											Math.max(
												top(lane.low.at) - NAME_H + 10,
												top(lane.high.at) - 10 + NAME_H + 2,
											),
										],
									] as const
								).map(([end, y]) => (
									<View key={end.name} style={[styles.end, { top: y }]}>
										<Text style={styles.endFigure}>{end.say}</Text>
										<Text style={styles.endName} numberOfLines={1}>
											{end.name}
										</Text>
									</View>
								))}
						</View>
					))}
				</View>
			</View>
			<View style={styles.legend}>
				<View style={styles.legendItem}>
					<View style={[styles.swatch, styles.swatchCounty]} />
					<Text style={styles.legendText}>a county</Text>
				</View>
				<View style={styles.legendItem}>
					<View style={[styles.swatch, styles.swatchWhole]} />
					<Text style={styles.legendText}>the whole area</Text>
				</View>
			</View>
		</Card>
	);
}

/** Between the figures at a bar's two ends, how much of the lane is the bar's. */
const ENDS = 0.17;

export function MonthsCard({ view }: { view: MonthsView }) {
	const fit = fitFor(view.wet.length);
	const pct = (at: number) => `${(ENDS + at * (1 - ENDS * 2)) * 100}%` as const;
	return (
		<>
			<Card>
				<PartHead title="Low and high, month by month" aside="°F" />
				<View style={styles.months}>
					{view.months.map((m) => (
						<View key={m.name} style={[styles.month, { gap: fit.gap }]}>
							<Text style={[styles.monthName, { width: fit.lab }]}>
								{m.name}
							</Text>
							{m.lanes.map((l, i) => (
								// biome-ignore lint/suspicious/noArrayIndexKey: a lane is its place in the row; the places never reorder
								<View key={i} style={styles.lane}>
									{l && (
										<>
											<View
												style={[
													styles.span,
													{ left: pct(l.from), right: pct(1 - l.to) },
												]}
											/>
											<Text style={[styles.low, { right: pct(1 - l.from) }]}>
												{l.low}
											</Text>
											<Text style={[styles.high, { left: pct(l.to) }]}>
												{l.high}
											</Text>
										</>
									)}
								</View>
							))}
						</View>
					))}
				</View>
			</Card>
			<Card>
				<PartHead title="Wet days, month by month" aside="rain or snow" />
				<View style={[styles.wet, { gap: fit.gap }]}>
					<RowLabel fit={fit} label="Wet days" unit="in the month" />
					{view.wet.map((lane, i) => (
						// biome-ignore lint/suspicious/noArrayIndexKey: a lane is its place in the row; the places never reorder
						<View key={i} style={[styles.lane, styles.wetLane]}>
							{lane?.map((d, k) => (
								<View key={view.months[k]?.name} style={styles.wetDay}>
									{!!d.say && <Text style={styles.wetSay}>{d.say}</Text>}
									<View
										style={[
											styles.wetBar,
											{ height: Math.max(2, d.tall * 46) },
										]}
									/>
								</View>
							))}
						</View>
					))}
				</View>
			</Card>
		</>
	);
}

const styles = StyleSheet.create({
	lane: { flex: 1, minWidth: 0 },
	lanes: { ...StyleSheet.absoluteFill, flexDirection: "row" },
	line: {
		position: "absolute",
		left: 0,
		right: 0,
		height: LINE_H,
		flexDirection: "row",
		alignItems: "center",
		gap: 6,
	},
	axis: {
		...textStyles.note,
		fontSize: 11,
		lineHeight: LINE_H,
		color: colors.ink3,
		fontVariant: ["tabular-nums"],
	},
	rule: {
		flex: 1,
		height: StyleSheet.hairlineWidth,
		backgroundColor: colors.border,
	},
	county: {
		position: "absolute",
		left: 0,
		width: 26,
		height: 3,
		borderRadius: 1.5,
		backgroundColor: explore.costBar2,
	},
	whole: {
		position: "absolute",
		left: 0,
		width: 30,
		height: 5,
		borderRadius: 2.5,
		backgroundColor: colors.ink,
	},
	end: {
		position: "absolute",
		left: 33,
		right: 0,
		backgroundColor: colors.surface,
		paddingRight: 3,
	},
	endFigure: {
		...textStyles.footnote,
		fontSize: 14,
		lineHeight: 16,
		fontWeight: "700",
		color: colors.ink,
		fontVariant: ["tabular-nums"],
	},
	endName: {
		...textStyles.note,
		fontSize: 11.5,
		lineHeight: 14,
		color: colors.ink2,
	},
	legend: { flexDirection: "row", gap: 16, paddingTop: 4 },
	legendItem: { flexDirection: "row", alignItems: "center", gap: 6 },
	legendText: { ...textStyles.note, color: colors.ink2 },
	swatch: { width: 18, borderRadius: 2.5 },
	swatchCounty: { height: 3, backgroundColor: explore.costBar2 },
	swatchWhole: { height: 5, backgroundColor: colors.ink },

	months: { paddingTop: 6 },
	month: { flexDirection: "row", alignItems: "center", height: 22 },
	monthName: { ...textStyles.note, fontSize: 12.5, color: colors.ink2 },
	span: {
		position: "absolute",
		top: -4,
		height: 8,
		borderRadius: 4,
		backgroundColor: explore.costBar2,
	},
	low: {
		...textStyles.note,
		position: "absolute",
		top: -7,
		fontSize: 11,
		lineHeight: 14,
		color: colors.ink3,
		paddingRight: 4,
		fontVariant: ["tabular-nums"],
	},
	high: {
		...textStyles.note,
		position: "absolute",
		top: -7,
		fontSize: 11,
		lineHeight: 14,
		fontWeight: "600",
		color: colors.ink,
		paddingLeft: 4,
		fontVariant: ["tabular-nums"],
	},
	wet: { flexDirection: "row", paddingTop: 8 },
	wetLane: {
		flexDirection: "row",
		alignItems: "flex-end",
		gap: 2,
		height: 64,
	},
	wetDay: { flex: 1, minWidth: 0, alignItems: "center" },
	wetBar: {
		width: "100%",
		borderTopLeftRadius: 2,
		borderTopRightRadius: 2,
		backgroundColor: explore.costBar2,
	},
	wetSay: {
		...textStyles.note,
		fontSize: 10.5,
		lineHeight: 13,
		fontWeight: "700",
		color: colors.ink,
		// Wider than its bar: a twelfth of a lane is narrower than two digits.
		width: 20,
		textAlign: "center",
	},
});
