/**
 * The finder's four sheets (phase742): Where, Budget, Home and More — each
 * opened from its own word above the grid, never all at once (owner,
 * 2026-12-07, on the single sheet of chips in `/demos/community-filter-v1`:
 * 「前端和交互不够好」).
 *
 * Two things the owner asked for by 「flitering要真实有依据」:
 *   · every option prints how many places are left if it is chosen, the other
 *     conditions as they stand, and one that leaves none is greyed;
 *   · the budget is drawn as what the places actually cost — a bar for each
 *     band of asking prices — and Where as where they actually are.
 *
 * Choosing applies at once; the button at the foot only closes, and says how
 * many places that leaves.
 */
import type { ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import {
	AMENITY_OPTIONS,
	BUILT_OPTIONS,
	DUES_OPTIONS,
	type FinderFilters,
	type FinderKind,
	type FinderPlace,
	GRADE_OPTIONS,
	KIND_OPTIONS,
	MINUTES_OPTIONS,
	MORE_GROUPS,
	NO_FILTERS,
	PRICE_STOPS,
	SIZE_OPTIONS,
	countWith,
	findPlaces,
	priceBars,
	priceOfStops,
	priceStops,
	priceWords,
	toggled,
} from "../../lib/search/finder";
import { colors } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { BottomSheet } from "../BottomSheet";
import { RangeSlider } from "./RangeSlider";

export type FinderSheetName = "where" | "price" | "kinds" | "more";

interface Props {
	sheet: FinderSheetName | null;
	places: readonly FinderPlace[];
	filters: FinderFilters;
	kind: FinderKind;
	/** The price the buyer's likes and answers centre on, dollars — marked on the bars. */
	youPrice?: number | undefined;
	onChange: (patch: Partial<FinderFilters>) => void;
	onClose: () => void;
}

const TITLE: Record<FinderSheetName, string> = {
	where: "Where",
	price: "Budget",
	kinds: "Home",
	more: "More",
};

export function FinderSheet(props: Props) {
	const { sheet, places, filters, kind, onChange, onClose } = props;
	const left = findPlaces(places, filters, kind).length;
	const reset = () => {
		if (sheet === "where") onChange({ where: [] });
		else if (sheet === "price") onChange({ price: null });
		else if (sheet === "kinds") onChange({ kinds: [] });
		else if (sheet === "more") {
			onChange(Object.fromEntries(MORE_GROUPS.map((g) => [g, NO_FILTERS[g]])));
		}
	};
	return (
		<BottomSheet
			visible={sheet !== null}
			detent={
				sheet === "where" || sheet === "more"
					? "large"
					: sheet === "price"
						? "tall"
						: "medium"
			}
			onClose={onClose}
		>
			{sheet && (
				<View style={styles.fill}>
					<View style={styles.head}>
						<Text style={styles.title}>{TITLE[sheet]}</Text>
						<Pressable onPress={reset} hitSlop={10} accessibilityRole="button">
							<Text style={styles.reset}>Reset</Text>
						</Pressable>
					</View>
					<ScrollView
						style={styles.fill}
						contentContainerStyle={styles.body}
						// The slider's thumbs must not be taken for a scroll.
						scrollEnabled={sheet !== "price"}
					>
						{sheet === "where" && <Where {...props} />}
						{sheet === "price" && <Budget {...props} />}
						{sheet === "kinds" && <Kinds {...props} />}
						{sheet === "more" && <More {...props} />}
					</ScrollView>
					<View style={styles.foot}>
						<Pressable
							style={styles.done}
							onPress={onClose}
							accessibilityRole="button"
						>
							<Text style={styles.doneTxt}>
								{left > 0
									? `Show ${left} ${left === 1 ? "place" : "places"}`
									: "Nothing matches all of it"}
							</Text>
						</Pressable>
					</View>
				</View>
			)}
		</BottomSheet>
	);
}

// ─── An option, with what choosing it leaves ─────────────────────────────────

function Option({
	label,
	count,
	on,
	wide,
	onPress,
}: {
	label: string;
	count: number;
	on: boolean;
	wide?: boolean;
	onPress: () => void;
}) {
	const none = count === 0 && !on;
	return (
		<Pressable
			style={[styles.option, wide && styles.optionWide, on && styles.optionOn]}
			onPress={onPress}
			disabled={none}
			accessibilityRole="button"
			accessibilityState={{ selected: on, disabled: none }}
			accessibilityLabel={`${label}, ${count} ${count === 1 ? "place" : "places"}`}
		>
			<Text
				style={[
					styles.optionTxt,
					on && styles.optionTxtOn,
					none && styles.optionNone,
				]}
				numberOfLines={1}
			>
				{label}
			</Text>
			<Text
				style={[
					styles.optionCount,
					on && styles.optionTxtOn,
					none && styles.optionNone,
				]}
			>
				{on ? `${count} ✓` : count}
			</Text>
		</Pressable>
	);
}

function Section({
	title,
	note,
	children,
}: {
	title: string;
	note?: string;
	children: ReactNode;
}) {
	return (
		<View style={styles.section}>
			<Text style={styles.sectionHead}>
				{title}
				{note ? <Text style={styles.sectionNote}>{`  ${note}`}</Text> : null}
			</Text>
			<View style={styles.options}>{children}</View>
		</View>
	);
}

/** A group that takes several values: its options, each toggling itself. */
function Several<G extends "kinds" | "amenities" | "built" | "size" | "dues">({
	group,
	options,
	wide,
	places,
	filters,
	kind,
	onChange,
}: Props & {
	group: G;
	options: readonly { value: FinderFilters[G][number]; label: string }[];
	wide?: boolean;
}) {
	const chosen = filters[group] as readonly FinderFilters[G][number][];
	return (
		<>
			{options.map((o) => (
				<Option
					key={o.value}
					label={o.label}
					wide={wide ?? false}
					on={chosen.includes(o.value)}
					count={countWith(places, filters, kind, group, o.value)}
					onPress={() =>
						onChange({
							[group]: toggled(chosen, o.value),
						} as Partial<FinderFilters>)
					}
				/>
			))}
		</>
	);
}

// ─── Where ───────────────────────────────────────────────────────────────────

const PLOT_H = 150;
const DOT = 7;
/** A place this far from the middle of them all is off the picture (an island in another state). */
const PLOT_REACH_DEG = 1.5;

function Where({ places, filters, kind, onChange }: Props) {
	const counts = new Map<string, number>();
	for (const p of places) counts.set(p.city, (counts.get(p.city) ?? 0) + 1);
	const cities = [...counts].sort(
		(a, b) => b[1] - a[1] || a[0].localeCompare(b[0]),
	);

	const points = places.flatMap((p) =>
		p.features.point ? [{ ...p.features.point, city: p.city }] : [],
	);
	const mid = (values: number[]) =>
		[...values].sort((a, b) => a - b)[values.length >> 1] ?? 0;
	const midLat = mid(points.map((p) => p.lat));
	const midLng = mid(points.map((p) => p.lng));
	const shown = points.filter(
		(p) =>
			Math.abs(p.lat - midLat) < PLOT_REACH_DEG &&
			Math.abs(p.lng - midLng) < PLOT_REACH_DEG,
	);
	const lats = shown.map((p) => p.lat);
	const lngs = shown.map((p) => p.lng);
	const [south, north] = [Math.min(...lats), Math.max(...lats)];
	const [west, east] = [Math.min(...lngs), Math.max(...lngs)];

	return (
		<>
			{shown.length > 1 && (
				<View style={styles.plot} accessibilityElementsHidden>
					{shown.map((p, i) => {
						const on = filters.where.includes(p.city);
						const dim = filters.where.length > 0 && !on;
						return (
							<View
								// biome-ignore lint/suspicious/noArrayIndexKey: the dots are a fixed picture of the list, never reordered.
								key={i}
								style={[
									styles.dot,
									dim && styles.dotDim,
									{
										left: `${4 + ((p.lng - west) / (east - west || 1)) * 90}%`,
										top:
											8 +
											(1 - (p.lat - south) / (north - south || 1)) *
												(PLOT_H - 16 - DOT),
									},
								]}
							/>
						);
					})}
				</View>
			)}
			<Text style={styles.note}>One dot is one community with a film.</Text>
			<View style={styles.options}>
				{cities.map(([city]) => (
					<Option
						key={city}
						label={city}
						on={filters.where.includes(city)}
						count={countWith(places, filters, kind, "where", city)}
						onPress={() => onChange({ where: toggled(filters.where, city) })}
					/>
				))}
			</View>
		</>
	);
}

// ─── Budget ──────────────────────────────────────────────────────────────────

const BARS_H = 84;
const LAST = PRICE_STOPS.length - 1;

function Budget({ places, filters, kind, youPrice, onChange }: Props) {
	const bars = priceBars(places, filters, kind);
	const tallest = Math.max(1, ...bars);
	const [low, high] = priceStops(filters.price);
	// Where the buyer's own price sits along the stops, as a share of the width.
	const you = (() => {
		if (youPrice === undefined) return null;
		const i = PRICE_STOPS.findIndex((s) => s > youPrice) - 1;
		if (i < 0 || i >= LAST) return null;
		const lo = PRICE_STOPS[i] as number;
		const hi = PRICE_STOPS[i + 1] as number;
		return (i + (youPrice - lo) / (hi - lo)) / LAST;
	})();
	return (
		<>
			<Text style={styles.price}>{priceWords(filters.price)}</Text>
			<Text style={styles.note}>
				Each bar is how many places have homes asking that much.
			</Text>
			<View style={styles.bars}>
				{bars.map((n, i) => (
					<View
						// biome-ignore lint/suspicious/noArrayIndexKey: one bar per stop, in the stops' order.
						key={i}
						style={[
							styles.bar,
							{ height: Math.max(2, (n / tallest) * BARS_H) },
							i >= low && i < high && styles.barIn,
						]}
					/>
				))}
				{you !== null && (
					<View style={[styles.you, { left: `${you * 100}%` }]}>
						<View style={styles.youLine} />
						<Text style={styles.youTxt} numberOfLines={1}>
							you
						</Text>
					</View>
				)}
			</View>
			<RangeSlider
				stops={LAST}
				low={low}
				high={high}
				onChange={(lo, hi) => onChange({ price: priceOfStops(lo, hi) })}
				accessibilityLabel={`Budget, ${priceWords(filters.price)}`}
			/>
			<View style={styles.ticks}>
				<Text style={styles.tick}>$300K</Text>
				<Text style={styles.tick}>$600K</Text>
				<Text style={styles.tick}>$900K</Text>
				<Text style={styles.tick}>$1.5M+</Text>
			</View>
			<Text style={styles.note}>
				The middle asking price of the homes for sale in each community.
				{you !== null ? " “You” is where your likes and answers sit." : ""}
			</Text>
		</>
	);
}

// ─── Home, More ──────────────────────────────────────────────────────────────

function Kinds(props: Props) {
	return (
		<>
			<View style={styles.options}>
				<Several {...props} group="kinds" options={KIND_OPTIONS} wide />
			</View>
			<Text style={styles.note}>
				What sold in each community over the last two years. A community with
				both houses and townhomes counts for both.
			</Text>
		</>
	);
}

function More(props: Props) {
	const { places, filters, kind, onChange } = props;
	const counted = places.filter(
		(p) => p.features.homeKinds !== undefined,
	).length;
	return (
		<>
			<Section title="School grade">
				{GRADE_OPTIONS.map((o) => (
					<Option
						key={o.value}
						label={o.label}
						on={filters.grade === o.value}
						count={countWith(places, filters, kind, "grade", o.value)}
						onPress={() =>
							onChange({ grade: filters.grade === o.value ? null : o.value })
						}
					/>
				))}
			</Section>
			<Section title="To the highway">
				{MINUTES_OPTIONS.map((o) => (
					<Option
						key={o.value}
						label={o.label}
						on={filters.minutes === o.value}
						count={countWith(places, filters, kind, "minutes", o.value)}
						onPress={() =>
							onChange({
								minutes: filters.minutes === o.value ? null : o.value,
							})
						}
					/>
				))}
			</Section>
			<Section title="Shared amenities" note="all of the chosen">
				<Several {...props} group="amenities" options={AMENITY_OPTIONS} />
			</Section>
			<Section title="Homes built">
				<Several {...props} group="built" options={BUILT_OPTIONS} />
			</Section>
			<Section title="Home size" note="sq ft">
				<Several {...props} group="size" options={SIZE_OPTIONS} />
			</Section>
			<Section title="HOA dues" note="a month">
				<Several {...props} group="dues" options={DUES_OPTIONS} />
			</Section>
			<Text style={styles.note}>
				Amenities, age, size and dues are read from the homes sold in each
				community over the last two years (FMLS) — {counted} of {places.length}{" "}
				communities have enough sales to say.
			</Text>
		</>
	);
}

const styles = StyleSheet.create({
	fill: { flex: 1 },
	head: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "space-between",
		paddingHorizontal: 20,
		paddingBottom: 8,
	},
	title: { ...textStyles.sectionHead, color: colors.ink },
	reset: { ...textStyles.footnote, fontWeight: "600", color: colors.accent },
	body: { paddingHorizontal: 20, paddingBottom: 16 },
	foot: {
		paddingHorizontal: 20,
		paddingTop: 10,
		paddingBottom: 34,
		borderTopWidth: StyleSheet.hairlineWidth,
		borderTopColor: colors.border,
	},
	done: {
		height: 52,
		borderRadius: 26,
		backgroundColor: colors.accent,
		alignItems: "center",
		justifyContent: "center",
	},
	doneTxt: { ...textStyles.headline, color: colors.surface },
	note: {
		...textStyles.footnote,
		fontSize: 13,
		lineHeight: 18,
		color: colors.ink2,
		paddingVertical: 8,
	},
	section: {
		paddingTop: 12,
		paddingBottom: 6,
		borderTopWidth: StyleSheet.hairlineWidth,
		borderTopColor: colors.border,
	},
	sectionHead: {
		...textStyles.footnote,
		fontWeight: "600",
		color: colors.ink,
		paddingBottom: 8,
	},
	sectionNote: { fontWeight: "400", color: colors.ink2 },
	options: {
		flexDirection: "row",
		flexWrap: "wrap",
		justifyContent: "space-between",
		rowGap: 8,
	},
	option: {
		width: "48.5%",
		minHeight: 46,
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "space-between",
		gap: 8,
		paddingHorizontal: 12,
		borderRadius: 10,
		borderWidth: 1,
		borderColor: colors.border,
	},
	optionWide: { width: "100%" },
	optionOn: { borderWidth: 1.5, borderColor: colors.accent },
	optionTxt: { ...textStyles.footnote, color: colors.ink, flexShrink: 1 },
	optionTxtOn: { color: colors.accent, fontWeight: "600" },
	optionCount: { ...textStyles.footnote, fontSize: 13, color: colors.ink2 },
	optionNone: { color: colors.border },
	plot: {
		height: PLOT_H,
		borderRadius: 12,
		backgroundColor: colors.surface2,
		overflow: "hidden",
	},
	dot: {
		position: "absolute",
		width: DOT,
		height: DOT,
		borderRadius: DOT / 2,
		backgroundColor: colors.accent,
	},
	dotDim: { backgroundColor: colors.ink3, opacity: 0.4 },
	price: { ...textStyles.title2, color: colors.accent },
	bars: {
		height: BARS_H + 14,
		flexDirection: "row",
		alignItems: "flex-end",
		gap: 3,
		marginHorizontal: 14,
	},
	bar: {
		flex: 1,
		borderTopLeftRadius: 2,
		borderTopRightRadius: 2,
		backgroundColor: colors.border,
	},
	barIn: { backgroundColor: colors.accent },
	you: { position: "absolute", top: 0, bottom: 0, flexDirection: "row" },
	youLine: { width: 1.5, backgroundColor: colors.ink },
	youTxt: {
		...textStyles.caption,
		fontWeight: "600",
		color: colors.ink,
		paddingLeft: 4,
	},
	ticks: { flexDirection: "row", justifyContent: "space-between" },
	tick: { ...textStyles.caption, color: colors.ink2 },
});
