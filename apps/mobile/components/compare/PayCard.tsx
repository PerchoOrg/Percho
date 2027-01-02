/**
 * The month of owning the typical home in each place, a lane a place
 * (phase1553): the calculator of the place's own page
 * (`components/community/PaymentCalculator.tsx`), laid in the comparison's
 * grid. A column stacks the loan, tax and insurance, and the association's
 * fee; under the columns the month in figures, then its parts, then what is
 * put down in cash.
 *
 * What is put down and the rate are the buyer's, one of each for every lane,
 * each a slider and a figure that can be typed (owner, 2026-12-30: 「monthly
 * 允许数字输入 百分比 total 利率等等」). The rate starts at the week's.
 */
import { usdShort } from "@percho/shared/money";
import { useState } from "react";
import { TextInput as NativeTextInput, StyleSheet, View } from "react-native";
import { clamp, typed } from "../../lib/community/payment";
import { type PayPlace, payLanes } from "../../lib/compare/pay";
import { formatUsd } from "../../lib/listing/monthly";
import { useRates } from "../../lib/listing/rates";
import { colors, explore } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { Text, useTx } from "../Text";
import { Slider } from "../community/Slider";
import { Card, PartHead, RowLabel, fitFor } from "./CompareTabs";

/** The sliders' ends, the page's calculator's own; a typed figure may pass them. */
const DOWN_MOST = 50;
const RATE_LEAST = 4;
const RATE_MOST = 10;
const RATE_TYPED_MOST = 20;
const COLUMN_H = 112;

const tens = (usd: number) => formatUsd(Math.round(usd / 10) * 10);

export function PayCard({
	places,
	basis,
	marked = true,
}: {
	/** A lane each; undefined where a place has no price on file. */
	places: readonly (PayPlace | undefined)[];
	/** What the lanes' homes cost: "on the median price". */
	basis: string;
	/** False where the prices are not all one measure: no lane is the green one. */
	marked?: boolean;
}) {
	const fit = fitFor(places.length);
	const week = useRates();
	const say = useTx();
	const [down, setDown] = useState(20);
	// The week's rate until the buyer sets one.
	const [ownRate, setOwnRate] = useState<number | null>(null);
	const rate = ownRate ?? Math.round(week.annualRate * 10_000) / 100;
	// The figure being typed is drawn as typed, not as it would be printed.
	const [typing, setTyping] = useState<{
		box: "down" | "rate";
		text: string;
	} | null>(null);

	const { lanes, best: least } = payLanes(places, {
		downPct: down,
		ratePct: rate,
	});
	const best = marked ? least : null;
	const top = Math.max(1, ...lanes.map((l) => l?.totalUsd ?? 0));
	const withHoa = lanes.some((l) => l && l.hoaUsd > 0);
	const value = { fontSize: fit.value, lineHeight: fit.value + 3 };
	const small = { fontSize: fit.value - 1.5, lineHeight: fit.value + 2 };

	const box = (
		of: "down" | "rate",
		name: string,
		printed: string,
		set: (n: number) => void,
	) => (
		<View style={styles.askHead}>
			<Text style={styles.askName}>{name}</Text>
			<View style={styles.box}>
				<NativeTextInput
					style={styles.input}
					value={typing?.box === of ? typing.text : printed}
					onChangeText={(text) => {
						setTyping({ box: of, text });
						set(typed(text));
					}}
					onBlur={() => setTyping(null)}
					keyboardType="decimal-pad"
					returnKeyType="done"
					selectTextOnFocus
					maxLength={5}
					accessibilityLabel={say(name)}
				/>
				<Text style={styles.unit}>%</Text>
			</View>
		</View>
	);
	const line = (
		label: string,
		of: (l: NonNullable<(typeof lanes)[number]>) => string,
		unit?: string,
	) => (
		<View style={[styles.line, { gap: fit.gap }]}>
			<RowLabel fit={fit} label={label} unit={unit} />
			{lanes.map((l, i) => (
				// biome-ignore lint/suspicious/noArrayIndexKey: a lane is its place in the row; the places never reorder
				<View key={i} style={styles.lane}>
					<Text style={[styles.part, small]} numberOfLines={1}>
						{l ? of(l) : "—"}
					</Text>
				</View>
			))}
		</View>
	);

	return (
		<Card>
			<PartHead title="Monthly payment" aside={basis} />
			<View style={styles.asks}>
				<View style={styles.ask}>
					{box("down", "Down", String(Number(down.toFixed(1))), (n) =>
						setDown(clamp(n, 0, 100)),
					)}
					<Slider
						stops={DOWN_MOST}
						at={Math.round(down)}
						onChange={(at) => {
							setTyping(null);
							setDown(at);
						}}
						label={say("Down payment")}
						say={(at) => `${at}%`}
					/>
				</View>
				<View style={styles.ask}>
					{box("rate", "Rate", rate.toFixed(2), (n) =>
						setOwnRate(clamp(n, 0, RATE_TYPED_MOST)),
					)}
					<Slider
						stops={(RATE_MOST - RATE_LEAST) * 100}
						at={Math.round((rate - RATE_LEAST) * 100)}
						onChange={(at) => {
							setTyping(null);
							setOwnRate(RATE_LEAST + at / 100);
						}}
						label={say("Interest rate")}
						say={(at) => `${(RATE_LEAST + at / 100).toFixed(2)}%`}
					/>
				</View>
			</View>

			<View style={[styles.columns, { gap: fit.gap }]}>
				<View style={{ width: fit.lab }} />
				{lanes.map((l, i) => (
					// biome-ignore lint/suspicious/noArrayIndexKey: a lane is its place in the row; the places never reorder
					<View key={i} style={[styles.lane, styles.columnLane]}>
						{l && (
							<View
								style={[
									styles.column,
									{ height: Math.max(8, (l.totalUsd / top) * COLUMN_H) },
								]}
							>
								{l.hoaUsd > 0 && (
									<View
										style={{
											flex: l.hoaUsd,
											backgroundColor: explore.costBar4,
										}}
									/>
								)}
								<View
									style={{
										flex: l.taxInsuranceUsd,
										backgroundColor: explore.costBar3,
									}}
								/>
								<View
									style={{
										flex: l.mortgageUsd,
										backgroundColor:
											best === i ? colors.accent : explore.costBar2,
									}}
								/>
							</View>
						)}
					</View>
				))}
			</View>
			<View style={[styles.line, styles.month, { gap: fit.gap }]}>
				<RowLabel fit={fit} label="A month" />
				{lanes.map((l, i) => (
					// biome-ignore lint/suspicious/noArrayIndexKey: a lane is its place in the row; the places never reorder
					<View key={i} style={styles.lane}>
						<Text
							style={[styles.total, value, best === i && styles.best]}
							numberOfLines={1}
						>
							{l ? tens(l.totalUsd) : "—"}
						</Text>
					</View>
				))}
			</View>
			{line("Mortgage", (l) => tens(l.mortgageUsd))}
			{line("Tax & insurance", (l) => tens(l.taxInsuranceUsd))}
			{withHoa && line("HOA", (l) => (l.hoaUsd > 0 ? tens(l.hoaUsd) : "–"))}
			<View style={styles.cash}>
				{line("Down payment", (l) => usdShort(l.downUsd), "in cash")}
			</View>
			{down < 20 && (
				<Text style={styles.note}>
					Under 20% down, lenders add mortgage insurance. It is not in this
					figure.
				</Text>
			)}
		</Card>
	);
}

const styles = StyleSheet.create({
	lane: { flex: 1, minWidth: 0 },
	asks: {
		flexDirection: "row",
		gap: 16,
		paddingTop: 4,
		borderBottomWidth: StyleSheet.hairlineWidth,
		borderBottomColor: colors.border,
	},
	ask: { flex: 1, minWidth: 0 },
	askHead: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "space-between",
		gap: 6,
	},
	askName: {
		...textStyles.footnote,
		fontSize: 13.5,
		color: colors.ink2,
		flexShrink: 1,
	},
	box: {
		flexDirection: "row",
		alignItems: "center",
		gap: 1,
		borderWidth: 1,
		borderColor: colors.border,
		borderRadius: 10,
		backgroundColor: colors.surface,
		paddingHorizontal: 8,
		height: 34,
	},
	unit: {
		...textStyles.footnote,
		fontSize: 15,
		fontWeight: "700",
		color: colors.ink,
	},
	input: {
		...textStyles.footnote,
		fontSize: 15,
		fontWeight: "700",
		color: colors.ink,
		textAlign: "right",
		padding: 0,
		// Wide enough for "10.25": the box does not grow as it is typed in.
		minWidth: 44,
		fontVariant: ["tabular-nums"],
	},

	columns: { flexDirection: "row", alignItems: "flex-end", marginTop: 12 },
	columnLane: { height: COLUMN_H, justifyContent: "flex-end" },
	column: {
		width: "58%",
		maxWidth: 46,
		minWidth: 16,
		borderTopLeftRadius: 9,
		borderTopRightRadius: 9,
		borderBottomLeftRadius: 2,
		borderBottomRightRadius: 2,
		overflow: "hidden",
		gap: 2,
	},
	line: { flexDirection: "row", alignItems: "flex-start", paddingVertical: 4 },
	month: { paddingTop: 9 },
	total: {
		...textStyles.footnote,
		fontWeight: "700",
		color: colors.ink,
		fontVariant: ["tabular-nums"],
	},
	best: { color: colors.accent },
	part: {
		...textStyles.footnote,
		fontWeight: "600",
		color: colors.ink2,
		fontVariant: ["tabular-nums"],
	},
	cash: {
		marginTop: 6,
		paddingTop: 5,
		borderTopWidth: StyleSheet.hairlineWidth,
		borderTopColor: colors.border,
	},
	note: { ...textStyles.note, color: colors.ink3, marginTop: 6 },
});
