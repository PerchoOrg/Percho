import {
	BEDS_MIN_OPTIONS,
	BUDGET_STEPS,
	BUILT_SINCE_OPTIONS,
	COMMUNITY_KIND_OPTIONS,
	DUES_MAX_OPTIONS,
	FEATURE_OPTIONS,
	type FinderFilters,
	type FinderPlace,
	GRADE_MIN_OPTIONS,
	KIND_OPTIONS,
	LOT_MIN_OPTIONS,
	NO_FILTERS,
	SEARCH_AMENITY_OPTIONS,
	SEARCH_MORE_GROUPS,
	SQFT_MIN_OPTIONS,
	budgetWords,
	districtLabel,
	districtsWords,
	findPlaces,
	leftWith,
	toggled,
} from "@percho/shared/finder";
import { usdPrice } from "@percho/shared/money";
/**
 * Search's four sheets (phase1095): Where, Price, Home type and More, each
 * opened from its own button over the result. Owner, 2026-12-21, over three
 * rounds of `/demos/search-saved-v1`…`v3`, ending 「where可以」 and 「price
 * type都要」.
 *
 *   · Where — a city, a metro area, a part of Atlanta or the drive to work:
 *     `WhereSheet`.
 *   · Price — a range dragged (「price不能用拖拽的bar吗更flexible」), no chart.
 *   · Home type — houses, townhomes, condos. "Home" alone did not say what
 *     it chose.
 *   · More — Home properties, then Community features, then School area
 *     (the names his, 2026-12-21: 「Home properties/ Community features /
 *     School area」; the district his too: 「school area可以根据大学区范围划分
 *     进行筛选」), the home first (「home本身相关的可以放在前面」) and schools
 *     a group of their own (「school和commute有啥关系不要硬凑」); a
 *     floor or a ceiling as a buyer says it, never a band cut from our
 *     figures. No drive to a highway: 「对于一个外州的的人 完全是噪音」.
 *     The district is a row that opens a page of its own (phase1600; owner,
 *     2026-12-31: 「filtering的学区太多了 不可能全放这里」): they were eighteen
 *     rows of cells by then, and every state adds its own. The page has a field
 *     to type one in, and lists only those the other conditions leave places
 *     in — with Suwanee chosen, Suwanee's.
 *
 * As before (phase748): an option is its words — no counts printed, no notes
 * on where a figure comes from — and one that would leave nothing is greyed
 * and cannot be chosen. A choice applies at once; the button at the foot
 * closes and says how many places that leaves. Chosen fills green, as the
 * buttons over the result do.
 *
 * The agent's Picks open all of it as one sheet, "all", from one Filters
 * button (phase1127; owner, 2026-12-21: 「感觉按钮太多 能不能搜索框和filter放在
 * 一行？」, then ① off `/demos/picks-filter-v2`): Where is a row that opens
 * its own page in the sheet, the price, the home type and More stand in place.
 *
 * A page opened from a row lies over the one it was opened from, which is
 * still where it was when the page is put away.
 */
import { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import type { WherePlaces } from "../../lib/search/where-places";
import { colors } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { BottomSheet } from "../BottomSheet";
import { Text } from "../Text";
import { RangeSlider } from "./RangeSlider";
import {
	Where,
	WhereAll,
	WhereInside,
	WhereRow,
	WhereStates,
} from "./WhereSheet";
import {
	Bar,
	Cell,
	Cells,
	Group,
	type Option,
	Question,
	TypeField,
	rowStyles,
} from "./sheet-options";

export type SearchSheetName = "where" | "price" | "kinds" | "more" | "all";

interface Props {
	sheet: SearchSheetName | null;
	/** Every place the conditions choose among, the cities and metro areas of `where` with them. */
	places: readonly FinderPlace[];
	/**
	 * The cities and metro areas Where offers, wherever they are (phase1602).
	 * Without them it is of the places' own cities, which are Atlanta's: the
	 * agent's Picks, a list of communities.
	 */
	where?: WherePlaces;
	filters: FinderFilters;
	onChange: (patch: Partial<FinderFilters>) => void;
	onClose: () => void;
}

/** A page a row opens over the sheet it is in; a metro area's, by its path. */
type Inner = "where" | "districts" | "states" | { area: string };

const TITLE: Record<SearchSheetName | "districts" | "states", string> = {
	where: "Where",
	price: "Price",
	kinds: "Home type",
	more: "More",
	all: "Filters",
	districts: "School district",
	states: "Metro areas",
};

const LAST = BUDGET_STEPS.length - 1;
/** The stop nearest a figure. */
const stopOf = (v: number) =>
	BUDGET_STEPS.reduce(
		(best, s, i) =>
			Math.abs(s - v) < Math.abs((BUDGET_STEPS[best] ?? 0) - v) ? i : best,
		0,
	);
/** Two stops as a range: the first stop is no floor, the last no top. */
function budgetOf(low: number, high: number): FinderFilters["budget"] {
	const min = low > 0 ? (BUDGET_STEPS[low] ?? null) : null;
	const max = high < LAST ? (BUDGET_STEPS[high] ?? null) : null;
	return min === null && max === null ? null : { min, max };
}

export function SearchSheet(props: Props) {
	const { sheet, places, filters, onChange, onClose } = props;
	// A price being dragged: the figure and the count follow the finger, the
	// conditions take it when it is let go.
	const [dragged, setDragged] = useState<FinderFilters["budget"] | undefined>(
		undefined,
	);
	/** A thumb is held: the list under it must not take the drag for a scroll. */
	const [held, setHeld] = useState(false);
	/** The page a row opened, over the sheet's own. */
	const [inner, setInner] = useState<Inner | null>(null);
	useEffect(() => {
		setInner(null);
		if (sheet !== "price") setDragged(undefined);
	}, [sheet]);
	const inArea =
		typeof inner === "object"
			? props.where?.open.find((o) => o.area.path === inner?.area)
			: undefined;
	/** The pages of Where are one question: a metro area's, and the list of them. */
	const view =
		inner === null ? sheet : typeof inner === "object" ? "where" : inner;
	const shown =
		dragged === undefined ? filters : { ...filters, budget: dragged };
	const left = findPlaces(places, shown, "all").length;

	const reset = () => {
		if (view === "where" || view === "states")
			onChange({ where: [], commute: null });
		else if (view === "districts") onChange({ districts: [] });
		else if (view === "all") {
			setDragged(undefined);
			onChange(NO_FILTERS);
		} else if (view === "price") {
			setDragged(undefined);
			onChange({ budget: null });
		} else if (view === "kinds") onChange({ kinds: [] });
		else if (view === "more") {
			onChange(
				Object.fromEntries(SEARCH_MORE_GROUPS.map((g) => [g, NO_FILTERS[g]])),
			);
		}
	};

	const price = (
		<Price
			budget={shown.budget}
			onGrab={() => setHeld(true)}
			onDrag={setDragged}
			onLetGo={(budget) => {
				setHeld(false);
				setDragged(budget);
				onChange({ budget });
			}}
		/>
	);

	return (
		<BottomSheet
			visible={sheet !== null}
			detent={sheet === "price" || sheet === "kinds" ? "medium" : "large"}
			onClose={onClose}
		>
			{sheet && view && (
				<View style={styles.fill}>
					<View style={styles.head}>
						{inner === null ? (
							<Text style={styles.title}>{TITLE[view]}</Text>
						) : (
							<Pressable
								onPress={() => setInner(null)}
								hitSlop={10}
								accessibilityRole="button"
								accessibilityLabel="Back to all filters"
							>
								<Text style={styles.title}>
									‹ {inArea ? inArea.area.name : TITLE[view]}
								</Text>
							</Pressable>
						)}
						<Pressable onPress={reset} hitSlop={10} accessibilityRole="button">
							<Text style={styles.reset}>
								{view === "all" ? "Clear all" : "Reset"}
							</Text>
						</Pressable>
					</View>
					<View style={styles.fill}>
						<ScrollView
							key={sheet}
							style={styles.fill}
							contentContainerStyle={styles.body}
							keyboardShouldPersistTaps="handled"
							// Price needs no scrolling, and a scroll would take the drag.
							scrollEnabled={sheet !== "price" && !held}
							accessibilityElementsHidden={inner !== null}
							importantForAccessibility={
								inner !== null ? "no-hide-descendants" : "auto"
							}
						>
							{sheet === "where" &&
								(props.where && props.where.open.length > 0 ? (
									<WhereAll
										{...props}
										where={props.where}
										onArea={(area) => setInner({ area })}
										onStates={() => setInner("states")}
									/>
								) : (
									<Where {...props} />
								))}
							{sheet === "price" && (
								<View style={styles.priceAlone}>{price}</View>
							)}
							{sheet === "kinds" && (
								<Cells columns={1}>
									{KIND_OPTIONS.map((o) =>
										several(props, "kinds", o.value, o.label),
									)}
								</Cells>
							)}
							{sheet === "more" && (
								<More {...props} onDistricts={() => setInner("districts")} />
							)}
							{sheet === "all" && (
								<>
									<WhereRow
										filters={filters}
										onPress={() => setInner("where")}
									/>
									<Group title={TITLE.price} />
									{price}
									<Group title={TITLE.kinds} />
									<View style={styles.alone}>
										<Cells columns={3}>
											{KIND_OPTIONS.map((o) =>
												several(props, "kinds", o.value, o.label, true),
											)}
										</Cells>
									</View>
									<More {...props} onDistricts={() => setInner("districts")} />
								</>
							)}
						</ScrollView>
						{inner !== null && (
							<ScrollView
								style={styles.over}
								contentContainerStyle={styles.body}
								keyboardShouldPersistTaps="handled"
							>
								{inArea ? (
									<WhereInside {...props} open={inArea} />
								) : inner === "states" && props.where ? (
									<WhereStates {...props} where={props.where} />
								) : inner === "districts" ? (
									<Districts {...props} />
								) : (
									<Where {...props} />
								)}
							</ScrollView>
						)}
					</View>
					<View style={styles.foot}>
						<Pressable
							style={styles.done}
							onPress={inner === null ? onClose : () => setInner(null)}
							accessibilityRole="button"
						>
							<Text style={styles.doneTxt}>
								{inner !== null
									? "Done"
									: left > 0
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

// ─── Options ─────────────────────────────────────────────────────────────────

/** A cell for one value of a group that holds several. */
function several<
	G extends "kinds" | "amenities" | "features",
	V extends FinderFilters[G][number],
>(props: Props, group: G, value: V, label: string, small?: boolean) {
	const { places, filters, onChange } = props;
	const chosen = filters[group] as readonly V[];
	// Kinds are any of them; amenities and features, all of them.
	const patch =
		group === "kinds"
			? { [group]: [value] }
			: { [group]: [...new Set([...chosen, value])] };
	const o: Option = {
		key: `${group}:${value}`,
		label,
		on: chosen.includes(value),
		left: leftWith(places, filters, "all", patch as Partial<FinderFilters>),
		onPress: () =>
			onChange({ [group]: toggled(chosen, value) } as Partial<FinderFilters>),
	};
	return <Cell key={o.key} o={o} {...(small ? { small } : {})} />;
}

/** The parts of a line for a group that holds one number. */
function one<
	G extends
		| "bedsMin"
		| "sqftMin"
		| "lotMin"
		| "builtSince"
		| "duesMax"
		| "grade",
>(
	props: Props,
	group: G,
	options: readonly { value: number; label: string }[],
): Option[] {
	const { places, filters, onChange } = props;
	return options.map((o) => ({
		key: `${group}:${o.value}`,
		label: o.label,
		on: filters[group] === o.value,
		left: leftWith(places, filters, "all", { [group]: o.value }),
		onPress: () =>
			onChange({
				[group]: filters[group] === o.value ? null : o.value,
			} as Partial<FinderFilters>),
	}));
}

// ─── Price ───────────────────────────────────────────────────────────────────

function Price({
	budget,
	onGrab,
	onDrag,
	onLetGo,
}: {
	budget: FinderFilters["budget"];
	onGrab: () => void;
	onDrag: (budget: FinderFilters["budget"]) => void;
	onLetGo: (budget: FinderFilters["budget"]) => void;
}) {
	const low = budget?.min == null ? 0 : stopOf(budget.min);
	const high = budget?.max == null ? LAST : stopOf(budget.max);
	return (
		<View style={styles.price}>
			<Text style={styles.figure}>{budgetWords(budget, "All prices")}</Text>
			<RangeSlider
				stops={LAST}
				low={low}
				high={high}
				onGrab={onGrab}
				onChange={(lo, hi) => onDrag(budgetOf(lo, hi))}
				onRelease={(lo, hi) => onLetGo(budgetOf(lo, hi))}
				say={(stop) =>
					stop === 0
						? "No lowest"
						: stop === LAST
							? "No highest"
							: usdPrice(BUDGET_STEPS[stop] ?? 0)
				}
				labels={{ low: "Lowest price", high: "Highest price" }}
			/>
			<View style={styles.ends}>
				<Text style={styles.end}>$100K</Text>
				<Text style={styles.end}>$3M+</Text>
			</View>
		</View>
	);
}

// ─── More ────────────────────────────────────────────────────────────────────

function More(props: Props & { onDistricts: () => void }) {
	const { places, filters, onChange, onDistricts } = props;
	const inDistricts = filters.districts.length > 0;
	return (
		<>
			<Group title="Home properties" />
			<Question label="Bedrooms, at least">
				<Bar options={one(props, "bedsMin", BEDS_MIN_OPTIONS)} />
			</Question>
			<Question label="Square feet, at least">
				<Bar options={one(props, "sqftMin", SQFT_MIN_OPTIONS)} />
			</Question>
			<Question label="Lot size, at least">
				<Bar options={one(props, "lotMin", LOT_MIN_OPTIONS)} />
			</Question>
			<Question label="Year built, since">
				<Bar options={one(props, "builtSince", BUILT_SINCE_OPTIONS)} />
			</Question>
			<Question label="Most homes have">
				<Cells columns={3}>
					{FEATURE_OPTIONS.map((o) =>
						several(props, "features", o.value, o.label, true),
					)}
				</Cells>
			</Question>

			<Group title="Community features" />
			<Question label="Kind of community">
				<Cells columns={2}>
					{COMMUNITY_KIND_OPTIONS.map((o) =>
						several(props, "amenities", o.value, o.label),
					)}
					<Cell
						o={{
							key: "newHomes",
							label: "New construction",
							on: filters.newHomes,
							left: leftWith(places, filters, "all", { newHomes: true }),
							onPress: () => onChange({ newHomes: !filters.newHomes }),
						}}
					/>
				</Cells>
			</Question>
			<Question label="Amenities">
				<Cells columns={3}>
					{SEARCH_AMENITY_OPTIONS.map((o) =>
						several(props, "amenities", o.value, o.label, true),
					)}
				</Cells>
			</Question>
			<Question label="HOA fee a month, at most">
				<Bar options={one(props, "duesMax", DUES_MAX_OPTIONS)} />
			</Question>

			<Group title="School area" />
			{places.some((p) => p.features.district) && (
				<Question label={TITLE.districts}>
					<Pressable
						style={styles.opens}
						onPress={onDistricts}
						accessibilityRole="button"
					>
						<Text
							style={[styles.opensTxt, inDistricts && rowStyles.set]}
							numberOfLines={1}
						>
							{districtsWords(filters.districts)}
						</Text>
						<Text style={rowStyles.chevron}>›</Text>
					</Pressable>
				</Question>
			)}
			<Question label="School rating, at least">
				<Bar options={one(props, "grade", GRADE_MIN_OPTIONS)} />
			</Question>
		</>
	);
}

/**
 * The school districts, on a page of their own (phase1600). Those with a place
 * in them once the other conditions are met, most places first; one typed by
 * name is found among all of them, greyed when it would leave nothing.
 */
function Districts({ places, filters, onChange }: Props) {
	const [typed, setTyped] = useState("");
	const all = useMemo(() => {
		const count = new Map<string, number>();
		for (const p of places) {
			const d = p.features.district;
			if (d) count.set(d, (count.get(d) ?? 0) + 1);
		}
		return [...count]
			.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
			.map(([d]) => d);
	}, [places]);
	const options = all.map(
		(d): Option => ({
			key: d,
			label: districtLabel(d),
			on: filters.districts.includes(d),
			left: leftWith(places, filters, "all", { districts: [d] }),
			onPress: () => {
				onChange({ districts: toggled(filters.districts, d) });
				setTyped("");
			},
		}),
	);
	const q = typed.trim().toLowerCase();
	const shown = options.filter((o) =>
		q ? o.label.toLowerCase().includes(q) : o.on || o.left > 0,
	);
	return (
		<>
			<TypeField
				value={typed}
				onChange={setTyped}
				placeholder="Type a school district"
			/>
			{shown.length > 0 ? (
				<Cells columns={2}>
					{shown.map((o) => (
						<Cell key={o.key} o={o} />
					))}
				</Cells>
			) : (
				<Text style={rowStyles.none}>
					{q
						? "No district by that name has a film yet."
						: "Nothing matches all of it"}
				</Text>
			)}
		</>
	);
}

const styles = StyleSheet.create({
	fill: { flex: 1 },
	over: { ...StyleSheet.absoluteFill, backgroundColor: colors.surface },
	head: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "space-between",
		paddingHorizontal: 20,
		paddingBottom: 8,
	},
	title: { ...textStyles.sectionHead, color: colors.ink },
	reset: { ...textStyles.footnote, fontWeight: "600", color: colors.accent },
	body: { paddingHorizontal: 20, paddingBottom: 20 },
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

	alone: { paddingVertical: 6 },
	/** An answer chosen on a page of its own: a cell the row's width. */
	opens: {
		flexDirection: "row",
		alignItems: "center",
		gap: 12,
		height: 44,
		borderRadius: 10,
		borderWidth: 1,
		borderColor: colors.border,
		paddingHorizontal: 12,
	},
	opensTxt: { ...textStyles.footnote, flex: 1, color: colors.ink },

	priceAlone: { paddingTop: 14 },
	price: { paddingTop: 8 },
	figure: {
		...textStyles.title2,
		color: colors.ink,
		textAlign: "center",
		paddingBottom: 26,
	},
	ends: {
		flexDirection: "row",
		justifyContent: "space-between",
		paddingTop: 2,
	},
	end: { ...textStyles.footnote, fontSize: 13, color: colors.ink2 },
});
