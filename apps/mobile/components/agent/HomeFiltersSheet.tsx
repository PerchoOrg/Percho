/**
 * The conditions homes are searched by (phase1177; `/demos/client-chat-v3`,
 * "点 Filters"): where, price, bedrooms, bathrooms, size, and how lately
 * listed — what a listing's own figures can answer. Each change narrows the
 * page behind at once; the button at the foot says how many homes are left and
 * closes the sheet.
 *
 * The price is Search's slider over Search's stops. The agent's screens are
 * English, so this draws with React Native's own `Text`.
 */
import { BUDGET_STEPS, budgetWords } from "@percho/shared/finder";
import { usdPrice } from "@percho/shared/money";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
	BATHS,
	BEDS,
	type HomeFilters,
	LIKED,
	LISTED,
	SIZES,
} from "../../lib/agent/home-search";
import { colors, radii } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { BottomSheet } from "../BottomSheet";
import { RangeSlider } from "../search/RangeSlider";
import { ui } from "./picks/flow-ui";

const LAST = BUDGET_STEPS.length - 1;
/** The stop nearest a figure. */
const stopOf = (v: number) =>
	BUDGET_STEPS.reduce(
		(best, s, i) =>
			Math.abs(s - v) < Math.abs((BUDGET_STEPS[best] ?? 0) - v) ? i : best,
		0,
	);
/** Two stops as a range: the first is no floor, the last no top. */
const budgetOf = (low: number, high: number): HomeFilters["budget"] =>
	low === 0 && high === LAST
		? null
		: {
				min: low === 0 ? null : (BUDGET_STEPS[low] ?? null),
				max: high === LAST ? null : (BUDGET_STEPS[high] ?? null),
			};

export function HomeFiltersSheet({
	visible,
	filters,
	onChange,
	places,
	who,
	count,
	onClose,
}: {
	visible: boolean;
	filters: HomeFilters;
	onChange: (filters: HomeFilters) => void;
	/** What Where offers (`whereOptions`). */
	places: readonly string[];
	/** "Vivian", for "Where Vivian liked". */
	who: string;
	/** Homes that pass as the filters stand. */
	count: number;
	onClose: () => void;
}) {
	const insets = useSafeAreaInsets();
	/** A thumb is held: the sheet must not scroll under the finger. */
	const [held, setHeld] = useState(false);
	/** The price as it is dragged; kept when the thumb is let go. */
	const [dragged, setDragged] = useState<HomeFilters["budget"] | undefined>();
	const budget = dragged === undefined ? filters.budget : dragged;
	const set = (patch: Partial<HomeFilters>) =>
		onChange({ ...filters, ...patch });
	const toggleWhere = (place: string) =>
		set({
			where: filters.where.includes(place)
				? filters.where.filter((w) => w !== place)
				: [...filters.where, place],
		});

	return (
		<BottomSheet visible={visible} detent="large" onClose={onClose}>
			<ScrollView
				contentContainerStyle={styles.body}
				scrollEnabled={!held}
				showsVerticalScrollIndicator={false}
			>
				<Text style={styles.title}>Filters</Text>

				{places.length > 0 ? (
					<>
						<Text style={styles.head}>Where</Text>
						<View style={styles.options}>
							{places.map((p) => (
								<Option
									key={p}
									label={p === LIKED ? `Where ${who} liked` : p}
									on={filters.where.includes(p)}
									onPress={() => toggleWhere(p)}
								/>
							))}
						</View>
					</>
				) : null}

				<Text style={styles.head}>Price</Text>
				<Text style={styles.figure}>{budgetWords(budget, "Any price")}</Text>
				<RangeSlider
					stops={LAST}
					low={budget?.min == null ? 0 : stopOf(budget.min)}
					high={budget?.max == null ? LAST : stopOf(budget.max)}
					onGrab={() => setHeld(true)}
					onChange={(lo, hi) => setDragged(budgetOf(lo, hi))}
					onRelease={(lo, hi) => {
						setHeld(false);
						setDragged(undefined);
						set({ budget: budgetOf(lo, hi) });
					}}
					say={(stop) =>
						stop === 0
							? "No lowest"
							: stop === LAST
								? "No highest"
								: usdPrice(BUDGET_STEPS[stop] ?? 0)
					}
					labels={{ low: "Lowest price", high: "Highest price" }}
				/>

				<Row
					title="Bedrooms"
					values={BEDS}
					value={filters.bedsMin}
					say={(n) => `${n}+`}
					onPick={(bedsMin) => set({ bedsMin })}
				/>
				<Row
					title="Bathrooms"
					values={BATHS}
					value={filters.bathsMin}
					say={(n) => `${n}+`}
					onPick={(bathsMin) => set({ bathsMin })}
				/>
				<Row
					title="Size"
					values={SIZES}
					value={filters.sqftMin}
					say={(n) => `${n.toLocaleString("en-US")}+ sqft`}
					onPick={(sqftMin) => set({ sqftMin })}
				/>
				<Row
					title="Listed"
					values={LISTED}
					value={filters.listedDays}
					any="Any time"
					say={(n) => `Last ${n} days`}
					onPick={(listedDays) => set({ listedDays })}
				/>
			</ScrollView>
			<View style={[ui.foot, { paddingBottom: insets.bottom + 12 }]}>
				<Pressable style={ui.cta} onPress={onClose} accessibilityRole="button">
					<Text style={ui.ctaTxt}>
						{count === 1 ? "Show 1 home" : `Show ${count} homes`}
					</Text>
				</Pressable>
			</View>
		</BottomSheet>
	);
}

/** One condition with a few least amounts to choose among, and "Any". */
function Row({
	title,
	values,
	value,
	any = "Any",
	say,
	onPick,
}: {
	title: string;
	values: readonly number[];
	value: number | null;
	any?: string;
	say: (n: number) => string;
	onPick: (value: number | null) => void;
}) {
	return (
		<>
			<Text style={styles.head}>{title}</Text>
			<View style={styles.options}>
				<Option label={any} on={value === null} onPress={() => onPick(null)} />
				{values.map((n) => (
					<Option
						key={n}
						label={say(n)}
						on={value === n}
						onPress={() => onPick(n)}
					/>
				))}
			</View>
		</>
	);
}

function Option({
	label,
	on,
	onPress,
}: { label: string; on: boolean; onPress: () => void }) {
	return (
		<Pressable
			style={[styles.option, on && styles.optionOn]}
			onPress={onPress}
			accessibilityRole="button"
			accessibilityState={{ selected: on }}
		>
			<Text style={[styles.optionTxt, on && styles.optionTxtOn]}>{label}</Text>
		</Pressable>
	);
}

const styles = StyleSheet.create({
	body: { paddingHorizontal: 20, paddingBottom: 20 },
	title: { ...textStyles.title2, color: colors.ink },
	head: {
		...textStyles.headline,
		fontSize: 16,
		color: colors.ink,
		marginTop: 20,
		marginBottom: 10,
	},
	figure: {
		...textStyles.footnote,
		color: colors.ink2,
		marginTop: -4,
		marginBottom: 10,
	},
	options: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
	option: {
		minHeight: 38,
		justifyContent: "center",
		borderRadius: radii.pill,
		borderWidth: 1,
		borderColor: colors.border,
		paddingHorizontal: 14,
	},
	optionOn: { backgroundColor: colors.accent, borderColor: colors.accent },
	optionTxt: { ...textStyles.footnote, color: colors.ink },
	optionTxtOn: { color: colors.onCard, fontWeight: "600" },
});
