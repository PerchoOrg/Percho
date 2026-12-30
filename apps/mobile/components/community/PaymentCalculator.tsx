/**
 * The month of owning a home here, worked out as the buyer changes it
 * (phase1540) — the lower half of a community's Price section.
 *
 * Owner, 2026-12-30: 「类似 Redfin、Zillow 给一个计算器的形式，让他去自己选择不同
 * 的输入，最后给他一个动态的 monthly cost。但是其他的除了房子的 down payment 或者
 * 是利率什么的，其他部分都提供好」, then 「monthly 允许数字输入 百分比 total 利率
 * 等等」. So three things are the buyer's — the price, what is put down, the
 * rate — each a slider and a figure that can be typed; tax, insurance and the
 * association's dues are the community's own and are not asked for. The rate
 * starts at the week's (`/api/mobile/rates`). The sum is `lib/community/payment.ts`.
 */
import { usdShort } from "@percho/shared/money";
import { useState } from "react";
import { TextInput as NativeTextInput, StyleSheet, View } from "react-native";
import { clamp, payment, typed } from "../../lib/community/payment";
import type { PriceView } from "../../lib/community/sections";
import { formatUsd } from "../../lib/listing/monthly";
import { useRates } from "../../lib/listing/rates";
import { colors, explore } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { Text, useTx } from "../Text";
import { Slider } from "./Slider";

type Box = "price" | "down" | "downUsd" | "rate";

/** The slider's ends; a typed figure may pass them. */
const DOWN_MOST = 50;
const RATE_LEAST = 4;
const RATE_MOST = 10;
/** Past these a typed figure is a slip of the finger. */
const PRICE_MOST = 20_000_000;
/** A digit of the typed boxes, and a little over. */
const DIGIT_WIDE = 10.5;
const RATE_TYPED_MOST = 20;

const tens = (usd: number) => formatUsd(Math.round(usd / 10) * 10);
const grouped = (n: number) => Math.round(n).toLocaleString("en-US");

export function PaymentCalculator({
	calc,
	place,
	after,
}: {
	calc: NonNullable<PriceView["calc"]>;
	/** The community, named where its own figures are said to be filled in. */
	place: string;
	/** One more line under the note: a city's "A community's HOA is on its own page." */
	after?: string;
}) {
	const week = useRates();
	// The names VoiceOver reads for a slider and a figure, in the buyer's language.
	const say = useTx();
	const [price, setPrice] = useState(calc.priceUsd);
	const [down, setDown] = useState(20);
	// The week's rate until the buyer sets one.
	const [ownRate, setOwnRate] = useState<number | null>(null);
	const rate = ownRate ?? Math.round(week.annualRate * 10_000) / 100;
	// The figure being typed is drawn as typed, not as it would be printed.
	const [typing, setTyping] = useState<{ box: Box; text: string } | null>(null);

	const month = payment({
		priceUsd: price,
		downPct: down,
		ratePct: rate,
		taxRate: calc.taxRate,
		hoaMonthlyUsd: calc.hoaMonthlyUsd,
	});

	const type = (box: Box, text: string) => {
		setTyping({ box, text });
		const n = typed(text);
		if (box === "price") setPrice(clamp(n, 0, PRICE_MOST));
		else if (box === "down") setDown(clamp(n, 0, 100));
		else if (box === "downUsd")
			setDown(price > 0 ? clamp((n / price) * 100, 0, 100) : 0);
		else setOwnRate(clamp(n, 0, RATE_TYPED_MOST));
	};
	const field = (box: Box, printed: string, wide: number, label: string) => {
		const shown = typing?.box === box ? typing.text : printed;
		return (
			<NativeTextInput
				// The box does not grow by itself when its figure gains a digit.
				style={[
					styles.input,
					{ minWidth: Math.max(wide, shown.length * DIGIT_WIDE) },
				]}
				value={shown}
				onChangeText={(text) => type(box, text)}
				onBlur={() => setTyping(null)}
				keyboardType={
					box === "price" || box === "downUsd" ? "number-pad" : "decimal-pad"
				}
				returnKeyType="done"
				selectTextOnFocus
				maxLength={12}
				accessibilityLabel={label}
			/>
		);
	};

	const priceStops = Math.max(1, Math.round((calc.hiUsd - calc.loUsd) / 1000));
	const parts = [
		{ key: "Mortgage", usd: month.mortgageUsd, color: explore.brand },
		{
			key: "Tax & insurance",
			usd: month.taxInsuranceUsd,
			color: explore.costBar2,
		},
		{ key: "HOA", usd: month.hoaUsd, color: explore.costBar3 },
	].filter((p) => p.usd > 0);

	return (
		<View>
			<Text style={styles.caption}>Monthly payment</Text>
			<View style={styles.result}>
				<View style={styles.totalRow}>
					<Text style={styles.total}>≈ {tens(month.totalUsd)}</Text>
					<Text style={styles.totalUnit}>a month</Text>
				</View>
				<View style={styles.bar}>
					{parts.map((p) => (
						<View
							key={p.key}
							style={{ flex: p.usd, backgroundColor: p.color }}
						/>
					))}
				</View>
				<View style={styles.legend}>
					{parts.map((p) => (
						<View key={p.key} style={styles.legendItem}>
							<View style={[styles.dot, { backgroundColor: p.color }]} />
							<Text style={styles.legendName}>{p.key}</Text>
							<Text style={styles.legendUsd}>{tens(p.usd)}</Text>
						</View>
					))}
				</View>
			</View>

			<View style={styles.ask}>
				<View style={styles.askHead}>
					<Text style={styles.askName}>Home price</Text>
					<View style={styles.box}>
						<Text style={styles.unit}>$</Text>
						{field("price", grouped(price), 78, say("Home price"))}
					</View>
				</View>
				<Slider
					stops={priceStops}
					at={Math.round((price - calc.loUsd) / 1000)}
					onChange={(at) => {
						setTyping(null);
						setPrice(calc.loUsd + at * 1000);
					}}
					label={say("Home price")}
					say={(at) => formatUsd(calc.loUsd + at * 1000)}
				/>
				{calc.sold && (
					<View style={styles.ends}>
						<Text style={styles.end}>{usdShort(calc.loUsd)} lowest sold</Text>
						<Text style={styles.end}>highest {usdShort(calc.hiUsd)}</Text>
					</View>
				)}
			</View>

			<View style={styles.ask}>
				<View style={styles.askHead}>
					<Text style={styles.askName}>Down payment</Text>
					<View style={styles.boxes}>
						<View style={styles.box}>
							{field(
								"down",
								String(Number(down.toFixed(1))),
								30,
								say("Down payment, percent"),
							)}
							<Text style={styles.unit}>%</Text>
						</View>
						<View style={styles.box}>
							<Text style={styles.unit}>$</Text>
							{field(
								"downUsd",
								grouped((price * down) / 100),
								70,
								say("Down payment, dollars"),
							)}
						</View>
					</View>
				</View>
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
				<View style={styles.askHead}>
					<Text style={styles.askName}>Interest rate</Text>
					<View style={styles.box}>
						{field("rate", rate.toFixed(2), 42, say("Interest rate"))}
						<Text style={styles.unit}>%</Text>
					</View>
				</View>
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

			<Text style={styles.note}>
				{calc.hoaMonthlyUsd > 0
					? `30-year loan. Tax, insurance and HOA are filled in for ${place}.`
					: `30-year loan. Tax and insurance are filled in for ${place}.`}
			</Text>
			{!!after && <Text style={styles.note}>{after}</Text>}
			{down < 20 && (
				<Text style={styles.note}>
					Under 20% down, lenders add mortgage insurance. It is not in this
					figure.
				</Text>
			)}
		</View>
	);
}

const styles = StyleSheet.create({
	caption: {
		...textStyles.caption,
		fontSize: 11,
		color: colors.accent,
		marginTop: 14,
		marginBottom: 6,
	},
	result: {
		backgroundColor: explore.posBg,
		borderRadius: 14,
		paddingHorizontal: 12,
		paddingTop: 11,
		paddingBottom: 12,
	},
	totalRow: { flexDirection: "row", alignItems: "baseline", gap: 6 },
	total: {
		...textStyles.footnote,
		fontSize: 27,
		lineHeight: 32,
		fontWeight: "800",
		color: colors.accent,
		fontVariant: ["tabular-nums"],
	},
	totalUnit: { ...textStyles.footnote, fontSize: 13.5, color: colors.ink2 },
	bar: {
		flexDirection: "row",
		height: 10,
		borderRadius: 5,
		overflow: "hidden",
		gap: 2,
		marginTop: 9,
		marginBottom: 8,
	},
	legend: { flexDirection: "row", flexWrap: "wrap", columnGap: 12, rowGap: 3 },
	legendItem: { flexDirection: "row", alignItems: "center", gap: 5 },
	dot: { width: 8, height: 8, borderRadius: 4 },
	legendName: { ...textStyles.footnote, fontSize: 13, color: colors.ink2 },
	legendUsd: {
		...textStyles.footnote,
		fontSize: 13,
		fontWeight: "600",
		color: colors.ink,
		fontVariant: ["tabular-nums"],
	},
	ask: { marginTop: 10 },
	askHead: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "space-between",
		gap: 8,
	},
	askName: {
		...textStyles.footnote,
		fontSize: 14,
		color: colors.ink2,
		flexShrink: 1,
	},
	boxes: { flexDirection: "row", gap: 6 },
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
		fontSize: 16,
		fontWeight: "700",
		color: colors.ink,
	},
	input: {
		...textStyles.footnote,
		fontSize: 16,
		fontWeight: "700",
		color: colors.ink,
		textAlign: "right",
		padding: 0,
		fontVariant: ["tabular-nums"],
	},
	ends: { flexDirection: "row", justifyContent: "space-between" },
	end: { ...textStyles.note, fontSize: 11.5, color: colors.ink3 },
	note: { ...textStyles.note, color: colors.ink3, marginTop: 8 },
});
