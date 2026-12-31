import { WORK_PLACES, type WorkPlace } from "@percho/shared/community-profile";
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
	RUSH_MAX_OPTIONS,
	SEARCH_AMENITY_OPTIONS,
	SEARCH_MORE_GROUPS,
	SQFT_MIN_OPTIONS,
	WORK_LABEL,
	budgetWords,
	cityInPartKey,
	districtLabel,
	districtsWords,
	findPlaces,
	leftWith,
	partKey,
	searchWhereWords,
	toggled,
} from "@percho/shared/finder";
import { usdPrice } from "@percho/shared/money";
import { REGION_LABEL, type Region, regionOf } from "@percho/shared/regions";
/**
 * Search's four sheets (phase1095): Where, Price, Home type and More, each
 * opened from its own button over the result. Owner, 2026-12-21, over three
 * rounds of `/demos/search-saved-v1`…`v3`, ending 「where可以」 and 「price
 * type都要」.
 *
 *   · Where — a city typed by name; or a part of the metro, taken whole or
 *     opened to its cities (「有几百个city你怎么挑？」 — a list of every city
 *     does not scale, and the parts are his own word of 2026-12-07: 「你可以说
 *     大的范围 比如north atlanta之类的」); or the drive to work, for someone
 *     who knows no name at all (「我在意的是堵不堵车 上班时长」). A city two
 *     parts share is offered under each, for that side's places.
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
 *     The district is a row that opens a page of its own (phase1599; owner,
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
import { Children, type ReactNode, useEffect, useMemo, useState } from "react";
import {
	PixelRatio,
	Platform,
	Pressable,
	ScrollView,
	StyleSheet,
	View,
} from "react-native";
import { cellWidth } from "../../lib/search/cell-width";
import { colors } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { BottomSheet } from "../BottomSheet";
import { Text, TextInput } from "../Text";
import { RangeSlider } from "./RangeSlider";

export type SearchSheetName = "where" | "price" | "kinds" | "more" | "all";

interface Props {
	sheet: SearchSheetName | null;
	places: readonly FinderPlace[];
	filters: FinderFilters;
	onChange: (patch: Partial<FinderFilters>) => void;
	onClose: () => void;
}

/** A page a row opens over the sheet it is in. */
type Inner = "where" | "districts";

const TITLE: Record<SearchSheetName | Inner, string> = {
	where: "Where",
	price: "Price",
	kinds: "Home type",
	more: "More",
	all: "Filters",
	districts: "School district",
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
	const view = inner ?? sheet;
	const shown =
		dragged === undefined ? filters : { ...filters, budget: dragged };
	const left = findPlaces(places, shown, "all").length;

	const reset = () => {
		if (view === "where") onChange({ where: [], commute: null });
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
								<Text style={styles.title}>‹ {TITLE[view]}</Text>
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
							{sheet === "where" && <Where {...props} />}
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
									<View style={styles.question}>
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
								{inner === "where" ? (
									<Where {...props} />
								) : (
									<Districts {...props} />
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

interface Option {
	key: string;
	label: string;
	on: boolean;
	/** How many places it would leave; none, and it cannot be chosen. */
	left: number;
	onPress: () => void;
}

/** A question whose answers are one line, cut into parts. */
function Bar({ options }: { options: Option[] }) {
	return (
		<View style={styles.bar}>
			{options.map((o, i) => {
				const none = o.left === 0 && !o.on;
				return (
					<Pressable
						key={o.key}
						style={[styles.part, i > 0 && styles.partLine, o.on && styles.on]}
						onPress={o.onPress}
						disabled={none}
						accessibilityRole="button"
						accessibilityState={{ selected: o.on, disabled: none }}
						accessibilityLabel={o.label}
					>
						<Text
							style={[
								styles.optionTxt,
								o.on && styles.onTxt,
								none && styles.noneTxt,
							]}
							numberOfLines={1}
						>
							{o.label}
						</Text>
					</Pressable>
				);
			})}
		</View>
	);
}

/** Answers as cells, `columns` to a row, the last row from the left. */
function Cells({
	columns,
	children,
}: {
	columns: 1 | 2 | 3 | 4;
	children: ReactNode;
}) {
	const [width, setWidth] = useState(0);
	// Android's points are not whole pixels, and the exact share of the row
	// comes back a hair too wide there: the last cell of each row wrapped.
	const cell =
		width <= 0
			? undefined
			: Platform.OS === "android"
				? cellWidth(width, columns, CELL_GAP, PixelRatio.get())
				: (width - CELL_GAP * (columns - 1)) / columns;
	return (
		<View
			style={styles.cellsRow}
			onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
		>
			{Children.map(children, (child) => (
				<View
					style={
						cell === undefined
							? { width: CELL_WIDTH[columns] }
							: { width: cell }
					}
				>
					{child}
				</View>
			))}
		</View>
	);
}

/** Before the row is measured: near enough, a frame at most. */
const CELL_WIDTH: Record<1 | 2 | 3 | 4, `${number}%`> = {
	1: "100%",
	2: "48%",
	3: "31%",
	4: "23%",
};
const CELL_GAP = 8;

function Cell({ o, small }: { o: Option; small?: boolean }) {
	const none = o.left === 0 && !o.on;
	return (
		<Pressable
			style={[styles.cell, o.on && styles.on]}
			onPress={o.onPress}
			disabled={none}
			accessibilityRole="button"
			accessibilityState={{ selected: o.on, disabled: none }}
			accessibilityLabel={o.label}
		>
			<Text
				style={[
					styles.optionTxt,
					small && styles.cellSmallTxt,
					o.on && styles.onTxt,
					none && styles.noneTxt,
				]}
				numberOfLines={1}
				adjustsFontSizeToFit
				minimumFontScale={0.85}
			>
				{o.label}
			</Text>
		</Pressable>
	);
}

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

function Group({ title }: { title: string }) {
	return <Text style={styles.group}>{title}</Text>;
}

function Question({ label, children }: { label: string; children: ReactNode }) {
	return (
		<View style={styles.question}>
			<Text style={styles.questionTxt}>{label}</Text>
			{children}
		</View>
	);
}

// ─── Where ───────────────────────────────────────────────────────────────────

/** Where in the one sheet: what is chosen, and the way to its page. */
function WhereRow({
	filters,
	onPress,
}: { filters: FinderFilters; onPress: () => void }) {
	const set = filters.where.length > 0 || filters.commute !== null;
	return (
		<Pressable
			style={styles.partHead}
			onPress={onPress}
			accessibilityRole="button"
		>
			<View style={styles.partWords}>
				<Text style={styles.title}>{TITLE.where}</Text>
				<Text
					style={[styles.partCities, set && styles.partSet]}
					numberOfLines={1}
				>
					{set
						? searchWhereWords(filters)
						: "City, part of Atlanta, or drive to work"}
				</Text>
			</View>
			<Text style={styles.chevron}>›</Text>
		</Pressable>
	);
}

interface Part {
	part: Region;
	/** Its cities, most places first, as Where keys ("Suwanee|north"). */
	keys: string[];
}

function Where(props: Props) {
	const { places, filters, onChange } = props;
	const [typed, setTyped] = useState("");
	const [open, setOpen] = useState<Region | null>(null);

	const { parts, cities } = useMemo(() => {
		const inPart = new Map<string, number>();
		const byPart = new Map<Region, number>();
		for (const p of places) {
			const part = regionOf(p.features);
			if (!part) continue;
			const key = cityInPartKey(p.city, part);
			inPart.set(key, (inPart.get(key) ?? 0) + 1);
			byPart.set(part, (byPart.get(part) ?? 0) + 1);
		}
		const list: Part[] = [...byPart]
			.sort((a, b) => b[1] - a[1])
			.map(([part]) => ({
				part,
				keys: [...inPart]
					.filter(([k]) => k.endsWith(`|${part}`))
					.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
					.map(([k]) => k),
			}));
		const names = [...new Set(places.map((p) => p.city))].sort((a, b) =>
			a.localeCompare(b),
		);
		return { parts: list, cities: names };
	}, [places]);

	const keyOption = (key: string, label: string): Option => ({
		key,
		label,
		on: filters.where.includes(key),
		left: leftWith(places, filters, "all", { where: [key] }),
		onPress: () => {
			onChange({ where: toggled(filters.where, key) });
			setTyped("");
		},
	});
	const cityOf = (key: string) => key.slice(0, key.indexOf("|"));

	const q = typed.trim().toLowerCase();
	const found = q
		? [
				...cities.filter((c) => c.toLowerCase().startsWith(q)),
				...cities.filter(
					(c) => !c.toLowerCase().startsWith(q) && c.toLowerCase().includes(q),
				),
			]
		: [];
	// Cities chosen by name stay in sight above the parts.
	const named = filters.where.filter((k) => !k.includes("|"));

	return (
		<>
			<View style={styles.field}>
				<TextInput
					value={typed}
					onChangeText={setTyped}
					placeholder="Type a city"
					placeholderTextColor={colors.ink3}
					style={styles.fieldTxt}
					autoCorrect={false}
					autoCapitalize="words"
					returnKeyType="done"
					clearButtonMode="while-editing"
				/>
			</View>
			{q ? (
				found.length > 0 ? (
					<Cells columns={2}>
						{found.map((c) => (
							<Cell key={c} o={keyOption(c, c)} />
						))}
					</Cells>
				) : (
					<Text style={styles.none}>No city by that name has a film yet.</Text>
				)
			) : (
				<>
					{named.length > 0 && (
						<View style={styles.named}>
							<Cells columns={2}>
								{named.map((c) => (
									<Cell key={c} o={keyOption(c, c)} />
								))}
							</Cells>
						</View>
					)}
					{parts.map(({ part, keys }) => {
						const whole = filters.where.includes(partKey(part));
						const picked = keys.filter((k) => filters.where.includes(k));
						const isOpen = open === part;
						return (
							<View key={part} style={styles.partRow}>
								<Pressable
									style={styles.partHead}
									onPress={() => setOpen(isOpen ? null : part)}
									accessibilityRole="button"
									accessibilityState={{ expanded: isOpen }}
								>
									<View style={styles.partWords}>
										<Text style={styles.partName}>{REGION_LABEL[part]}</Text>
										<Text
											style={[
												styles.partCities,
												(whole || picked.length > 0) && styles.partSet,
											]}
											numberOfLines={1}
										>
											{whole
												? "All of it"
												: (picked.length > 0 ? picked : keys)
														.map(cityOf)
														.join(", ")}
										</Text>
									</View>
									<Text style={[styles.chevron, isOpen && styles.chevronOpen]}>
										›
									</Text>
								</Pressable>
								{isOpen && (
									<View style={styles.partBody}>
										<Cells columns={1}>
											<Cell
												o={keyOption(
													partKey(part),
													`All of ${REGION_LABEL[part]}`,
												)}
											/>
										</Cells>
										<Cells columns={2}>
											{keys.map((k) => (
												<Cell key={k} o={keyOption(k, cityOf(k))} />
											))}
										</Cells>
									</View>
								)}
							</View>
						);
					})}
				</>
			)}

			<Group title="Close to work" />
			<Question label="Where is work?">
				<Cells columns={2}>
					{WORK_PLACES.map((to) => (
						<Cell
							key={to}
							o={{
								key: to,
								label: WORK_LABEL[to],
								on: filters.commute?.to === to,
								// A place of work narrows nothing until a most is chosen.
								left: 1,
								onPress: () =>
									onChange({
										commute:
											filters.commute?.to === to
												? null
												: { to, max: filters.commute?.max ?? null },
									}),
							}}
						/>
					))}
				</Cells>
			</Question>
			<Question label="Rush-hour drive, at most">
				<Bar options={rushOptions(props, filters.commute?.to)} />
			</Question>
		</>
	);
}

function rushOptions(props: Props, to: WorkPlace | undefined): Option[] {
	const { places, filters, onChange } = props;
	return RUSH_MAX_OPTIONS.map((o) => ({
		key: `rush:${o.value}`,
		label: o.label,
		on: filters.commute?.max === o.value,
		// No place of work yet: nothing to time the drive to.
		left:
			to === undefined
				? 0
				: leftWith(places, filters, "all", { commute: { to, max: o.value } }),
		onPress: () => {
			if (to === undefined) return;
			onChange({
				commute: { to, max: filters.commute?.max === o.value ? null : o.value },
			});
		},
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
							style={[styles.opensTxt, inDistricts && styles.partSet]}
							numberOfLines={1}
						>
							{districtsWords(filters.districts)}
						</Text>
						<Text style={styles.chevron}>›</Text>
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
 * The school districts, on a page of their own (phase1599). Those with a place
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
			<View style={styles.field}>
				<TextInput
					value={typed}
					onChangeText={setTyped}
					placeholder="Type a school district"
					placeholderTextColor={colors.ink3}
					style={styles.fieldTxt}
					autoCorrect={false}
					autoCapitalize="words"
					returnKeyType="done"
					clearButtonMode="while-editing"
				/>
			</View>
			{shown.length > 0 ? (
				<Cells columns={2}>
					{shown.map((o) => (
						<Cell key={o.key} o={o} />
					))}
				</Cells>
			) : (
				<Text style={styles.none}>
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

	group: {
		...textStyles.sectionHead,
		color: colors.ink,
		paddingTop: 18,
		paddingBottom: 2,
	},
	question: { paddingVertical: 6 },
	questionTxt: {
		...textStyles.footnote,
		fontSize: 14,
		color: colors.ink2,
		paddingBottom: 6,
	},
	bar: {
		flexDirection: "row",
		height: 42,
		borderRadius: 10,
		borderWidth: 1,
		borderColor: colors.border,
		overflow: "hidden",
	},
	part: { flex: 1, alignItems: "center", justifyContent: "center" },
	partLine: { borderLeftWidth: 1, borderLeftColor: colors.border },
	cellsRow: {
		flexDirection: "row",
		flexWrap: "wrap",
		gap: CELL_GAP,
	},
	cell: {
		height: 44,
		borderRadius: 10,
		borderWidth: 1,
		borderColor: colors.border,
		alignItems: "center",
		justifyContent: "center",
		paddingHorizontal: 6,
	},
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
	on: { backgroundColor: colors.accent, borderColor: colors.accent },
	optionTxt: { ...textStyles.footnote, color: colors.ink },
	cellSmallTxt: { fontSize: 14 },
	onTxt: { color: colors.surface, fontWeight: "600" },
	noneTxt: { color: colors.border },

	field: {
		height: 46,
		borderRadius: 12,
		backgroundColor: colors.surface2,
		justifyContent: "center",
		paddingHorizontal: 12,
		marginBottom: 6,
	},
	fieldTxt: { ...textStyles.body, color: colors.ink },
	none: {
		...textStyles.footnote,
		fontSize: 14,
		color: colors.ink2,
		paddingVertical: 10,
	},
	named: { paddingTop: 6, paddingBottom: 4 },
	partRow: {
		borderTopWidth: StyleSheet.hairlineWidth,
		borderTopColor: colors.border,
	},
	partHead: {
		flexDirection: "row",
		alignItems: "center",
		gap: 12,
		minHeight: 58,
	},
	partWords: { flex: 1, minWidth: 0 },
	partName: { ...textStyles.headline, fontSize: 16, color: colors.ink },
	partCities: { ...textStyles.footnote, fontSize: 14, color: colors.ink2 },
	partSet: { color: colors.accent, fontWeight: "600" },
	chevron: { ...textStyles.title2, fontWeight: "400", color: colors.ink3 },
	chevronOpen: { transform: [{ rotate: "90deg" }] },
	partBody: { gap: 8, paddingBottom: 14 },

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
