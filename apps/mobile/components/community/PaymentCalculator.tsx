/**
 * The month of owning a home here, worked out as the buyer changes it
 * (phase1540) — the lower half of the Price section of a community's page, a
 * city's and a metro area's.
 *
 * Owner, 2026-12-30: 「类似 Redfin、Zillow 给一个计算器的形式，让他去自己选择不同
 * 的输入，最后给他一个动态的 monthly cost。但是其他的除了房子的 down payment 或者
 * 是利率什么的，其他部分都提供好」, then 「monthly 允许数字输入」. So three things
 * are the buyer's — the price, what is put down, the rate; tax, insurance and
 * the association's dues are the place's own and are not asked for. The rate
 * starts at the week's (`/api/mobile/rates`). The sum is `lib/community/payment.ts`.
 *
 * Three boxes in a row, typed (phase1596, "A" on `/demos/price-section-v1`):
 * each had a slider under it, and the whole was taller than the rest of the
 * card (his 「计算部分感觉有点太长了 … 做的更小巧一点」).
 */
import { usdShort } from "@percho/shared/money";
import { type ReactNode, useRef, useState } from "react";
import {
	TextInput as NativeTextInput,
	Pressable,
	StyleSheet,
	View,
} from "react-native";
import Svg, { Path } from "react-native-svg";
import { clamp, payment, putDown, typed } from "../../lib/community/payment";
import type { PriceView } from "../../lib/community/sections";
import { formatUsd } from "../../lib/listing/monthly";
import { useRates } from "../../lib/listing/rates";
import { colors, explore } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { Text, useTx } from "../Text";

type Box = "price" | "down" | "rate";

/** Past these a typed figure is a slip of the finger. */
const PRICE_MOST = 20_000_000;
const RATE_MOST = 20;
/** A digit of the two boxes with a % after the figure, and the point between two. */
const DIGIT_WIDE = 9.3;
const MARK_WIDE = 4.6;

const near = (usd: number, step: number) =>
	formatUsd(Math.round(usd / step) * step);
const tens = (usd: number) => near(usd, 10);
const wide = (text: string) =>
	3 + [...text].reduce((w, c) => w + (c === "." ? MARK_WIDE : DIGIT_WIDE), 0);

/** One box: what it is, its figure, and a pen that says it can be typed. */
function Cell({
	name,
	flex,
	onPress,
	children,
}: {
	name: string;
	flex: number;
	onPress: () => void;
	children: ReactNode;
}) {
	return (
		<Pressable style={[styles.cell, { flex }]} onPress={onPress}>
			<Text
				style={styles.cellName}
				numberOfLines={1}
				adjustsFontSizeToFit
				minimumFontScale={0.75}
			>
				{name}
			</Text>
			<View style={styles.cellRow}>
				{children}
				<View style={styles.pen}>
					<Svg width={12} height={12} viewBox="0 0 24 24">
						<Path
							d="M4 20l1-5L16 4l4 4L9 19z"
							fill="none"
							stroke={colors.accent}
							strokeWidth={2.2}
						/>
					</Svg>
				</View>
			</View>
		</Pressable>
	);
}

export function PaymentCalculator({
	calc,
	source,
}: {
	calc: NonNullable<PriceView["calc"]>;
	/** Whose the line over it is, for the small print they share: "FMLS, Zillow". */
	source?: string | undefined;
}) {
	const week = useRates();
	// The names VoiceOver reads for a figure, in the buyer's language.
	const say = useTx();
	const [price, setPrice] = useState(calc.priceUsd);
	const [down, setDown] = useState(20);
	// The week's rate until the buyer sets one.
	const [ownRate, setOwnRate] = useState<number | null>(null);
	const rate = ownRate ?? Math.round(week.annualRate * 10_000) / 100;
	// The figure being typed is drawn as typed, not as it would be printed.
	const [typing, setTyping] = useState<{ box: Box; text: string } | null>(null);
	const inputs = {
		price: useRef<NativeTextInput>(null),
		down: useRef<NativeTextInput>(null),
		rate: useRef<NativeTextInput>(null),
	};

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
		else if (box === "down") setDown(putDown(n, price));
		else setOwnRate(clamp(n, 0, RATE_MOST));
	};
	const field = (box: Box, printed: string, label: string) => {
		const shown = typing?.box === box ? typing.text : printed;
		return (
			<NativeTextInput
				ref={inputs[box]}
				// As wide as its figure where a % follows it, which it does not become
				// by itself; a price has the box to itself.
				style={[
					styles.input,
					box === "price" ? styles.fill : { width: wide(shown) },
				]}
				value={shown}
				onChangeText={(text) => type(box, text)}
				onBlur={() => setTyping(null)}
				keyboardType={box === "price" ? "number-pad" : "decimal-pad"}
				returnKeyType="done"
				selectTextOnFocus
				maxLength={10}
				accessibilityLabel={label}
			/>
		);
	};

	// More than a hundred typed there is dollars (`putDown`).
	const downInUsd = typing?.box === "down" && typed(typing.text) > 100;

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
		<View style={styles.wrap}>
			<View style={styles.totalRow}>
				<Text style={styles.total}>≈ {tens(month.totalUsd)}</Text>
				<Text style={styles.totalUnit}>a month</Text>
			</View>
			<View style={styles.bar}>
				{parts.map((p) => (
					<View key={p.key} style={{ flex: p.usd, backgroundColor: p.color }} />
				))}
			</View>
			<View style={styles.legend}>
				{parts.map((p) => (
					<View key={p.key} style={styles.legendItem}>
						<View style={[styles.dot, { backgroundColor: p.color }]} />
						<Text style={styles.legendName}>{p.key}</Text>
						{/* The dues as the card and the page's Community print them. */}
						<Text style={styles.legendUsd}>
							{p.key === "HOA" ? near(p.usd, 5) : tens(p.usd)}
						</Text>
					</View>
				))}
			</View>
			<View style={styles.cells}>
				<Cell
					name="Home price"
					flex={1.45}
					onPress={() => inputs.price.current?.focus()}
				>
					<Text style={styles.unit}>$</Text>
					{field(
						"price",
						Math.round(price).toLocaleString("en-US"),
						say("Home price"),
					)}
				</Cell>
				<Cell
					name={`Down · ${usdShort((price * down) / 100)}`}
					flex={1}
					onPress={() => inputs.down.current?.focus()}
				>
					{downInUsd && <Text style={styles.unit}>$</Text>}
					{field(
						"down",
						String(Number(down.toFixed(1))),
						say("Down payment, percent"),
					)}
					{!downInUsd && <Text style={styles.unit}>%</Text>}
				</Cell>
				<Cell
					name="Rate"
					flex={0.9}
					onPress={() => inputs.rate.current?.focus()}
				>
					{field("rate", rate.toFixed(2), say("Interest rate"))}
					<Text style={styles.unit}>%</Text>
				</Cell>
			</View>
			<Text style={styles.note}>
				{[
					calc.hoaMonthlyUsd > 0
						? "30-year loan, tax, insurance, HOA."
						: "30-year loan, tax, insurance.",
					"Rate: Freddie Mac.",
					source ? `Trend: ${source}.` : null,
				]
					.filter(Boolean)
					.join(" ")}
			</Text>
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
	wrap: {
		borderTopWidth: 1,
		borderTopColor: colors.border,
		marginTop: 11,
		paddingTop: 10,
	},
	totalRow: { flexDirection: "row", alignItems: "baseline", gap: 6 },
	total: {
		...textStyles.footnote,
		fontSize: 20,
		lineHeight: 25,
		fontWeight: "800",
		color: colors.accent,
		fontVariant: ["tabular-nums"],
	},
	totalUnit: { ...textStyles.footnote, fontSize: 13.5, color: colors.ink2 },
	bar: {
		flexDirection: "row",
		height: 6,
		borderRadius: 3,
		overflow: "hidden",
		gap: 2,
		marginVertical: 7,
	},
	legend: { flexDirection: "row", flexWrap: "wrap", columnGap: 9, rowGap: 3 },
	legendItem: { flexDirection: "row", alignItems: "center", gap: 4 },
	dot: { width: 7, height: 7, borderRadius: 3.5 },
	legendName: {
		...textStyles.note,
		fontSize: 12,
		lineHeight: 16,
		color: colors.ink2,
	},
	legendUsd: {
		...textStyles.note,
		fontSize: 12,
		lineHeight: 16,
		fontWeight: "600",
		color: colors.ink,
		fontVariant: ["tabular-nums"],
	},
	cells: { flexDirection: "row", gap: 7, marginTop: 10 },
	cell: {
		minWidth: 0,
		borderWidth: 1,
		borderColor: colors.border,
		borderRadius: 10,
		paddingHorizontal: 9,
		paddingVertical: 6,
		overflow: "hidden",
	},
	cellName: {
		...textStyles.note,
		fontSize: 11.5,
		lineHeight: 15,
		color: colors.ink2,
	},
	cellRow: { flexDirection: "row", alignItems: "center", height: 21 },
	pen: { marginLeft: "auto" },
	unit: {
		...textStyles.footnote,
		fontSize: 15,
		lineHeight: 21,
		fontWeight: "700",
		color: colors.ink,
	},
	fill: { flex: 1, minWidth: 0 },
	input: {
		...textStyles.footnote,
		fontSize: 15,
		// No line height: iOS sets a field's text low in its line with one.
		lineHeight: undefined,
		fontWeight: "700",
		color: colors.ink,
		padding: 0,
		height: 21,
		fontVariant: ["tabular-nums"],
	},
	note: {
		...textStyles.note,
		fontSize: 12,
		lineHeight: 16,
		color: colors.ink3,
		marginTop: 8,
	},
});
