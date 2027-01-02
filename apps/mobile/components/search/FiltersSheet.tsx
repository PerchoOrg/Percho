/**
 * Everything but the place, on one page (phase1653; drawn on
 * `/demos/search-live-v2`), for Search and for the agent's Community Picks.
 *
 * Each condition is asked of the homes for sale (`@percho/shared/finder-homes`),
 * so they are in the words of a home: the price first, then its rooms, its
 * kind, its size and age, what it has; then what its community has, the fee,
 * the schools, the drive. A price is dragged, or typed to the dollar and held
 * to it (owner, 2027-01-01: 「价格这些是有数字的要非常准确」).
 *
 * A choice applies at once; the button at the foot says how many communities
 * that leaves. A tag tapped opens the page where that was set.
 *
 * The agent's Homes for sale has the same page (phase1668), and one row more:
 * how lately a home was listed.
 */
import {
	type HomeAmenity,
	type HomeKind,
	type HomeTrait,
	type SearchAmenity,
	WORK_PLACES,
} from "@percho/shared/community-profile";
import {
	AMENITY_OPTIONS,
	BATHS_MIN_OPTIONS,
	BEDS_MIN_OPTIONS,
	BUDGET_STEPS,
	BUILT_SINCE_OPTIONS,
	DUES_MAX_OPTIONS,
	type FinderFilters,
	GRADE_MIN_OPTIONS,
	KIND_OPTIONS,
	LOT_MIN_OPTIONS,
	NO_FILTERS,
	RUSH_MAX_OPTIONS,
	SQFT_MIN_OPTIONS,
	TRAIT_OPTIONS,
	WORK_LABEL,
	toggled,
} from "@percho/shared/finder";
import { usdPrice } from "@percho/shared/money";
import { type ReactNode, useMemo, useRef, useState } from "react";
import {
	Keyboard,
	KeyboardAvoidingView,
	Platform,
	ScrollView,
	StyleSheet,
	View,
	useWindowDimensions,
} from "react-native";
import {
	type Among,
	type Asked,
	leavesNone,
	showWords,
} from "../../lib/search/among";
import { type FilterSection, filterTags } from "../../lib/search/filter-tags";
import { colors } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { BottomSheet } from "../BottomSheet";
import { Text, TextInput } from "../Text";
import { RangeSlider } from "./RangeSlider";
import { SheetFoot } from "./SheetFoot";
import { Pill, Pills, Segments } from "./options";

type Budget = FinderFilters["budget"];
type Patch = Partial<Asked>;
/** A group that holds one number. */
type One =
	| "bedsMin"
	| "bathsMin"
	| "sqftMin"
	| "lotMin"
	| "builtSince"
	| "duesMax"
	| "grade";

/** The drive asked for when a place of work is tapped. */
const DRIVE_MIN = 45;
/** Listed within so many days. */
const LISTED_DAYS = [7, 30];
const DRIVE_LONGEST = RUSH_MAX_OPTIONS[RUSH_MAX_OPTIONS.length - 1]?.value ?? 0;

export function FiltersSheet({
	open,
	among,
	filters,
	onChange,
	onClose,
}: {
	/** Null while it is away; `at`, the part to begin at. */
	open: { at: FilterSection | null } | null;
	among: Among;
	filters: Asked;
	onChange: (patch: Patch) => void;
	onClose: () => void;
}) {
	return (
		<BottomSheet visible={open !== null} detent="large" onClose={onClose}>
			{open && (
				<Sheet
					at={open.at}
					among={among}
					filters={filters}
					onChange={onChange}
					onClose={onClose}
				/>
			)}
		</BottomSheet>
	);
}

function Sheet({
	at,
	among,
	filters,
	onChange,
	onClose,
}: {
	at: FilterSection | null;
	among: Among;
	filters: Asked;
	onChange: (patch: Patch) => void;
	onClose: () => void;
}) {
	const { height } = useWindowDimensions();
	/** A price being dragged or typed: the conditions take it when it is let go. */
	const [asked, setAsked] = useState<{ budget: Budget } | null>(null);
	/** A thumb is held: the page under it must not take the drag for a scroll. */
	const [held, setHeld] = useState(false);
	const page = useRef<ScrollView>(null);
	const shown = asked ? { ...filters, ...asked } : filters;

	/** Options are asked again only when the conditions change, not as a thumb moves. */
	const none = useMemo(() => {
		const known = new Map<string, boolean>();
		return (patch: Patch) => {
			const key = JSON.stringify(patch);
			const said = known.get(key) ?? leavesNone(among, filters, patch);
			known.set(key, said);
			return said;
		};
	}, [among, filters]);

	const one = (
		group: One,
		options: readonly { value: number; label: string }[],
		plus = "",
	) => (
		<Segments
			any={{
				on: filters[group] === null,
				onPress: () => onChange({ [group]: null }),
			}}
			options={options.map((o) => ({
				key: String(o.value),
				label: o.label + plus,
				on: filters[group] === o.value,
				none: none({ [group]: o.value }),
				onPress: () => onChange({ [group]: o.value }),
			}))}
		/>
	);
	/** Any of them; `all`, a home or a place has every one that is chosen. */
	const several = <
		V extends HomeKind | HomeTrait | HomeAmenity | SearchAmenity,
	>(
		group: "kinds" | "traits" | "amenities",
		options: readonly { value: V; label: string }[],
		all: boolean,
	) => {
		const chosen = filters[group] as readonly V[];
		return (
			<Pills>
				{options.map(({ value, label }) => (
					<Pill
						key={value}
						label={label}
						on={chosen.includes(value)}
						none={none({
							[group]: all ? [...new Set([...chosen, value])] : [value],
						})}
						onPress={() => onChange({ [group]: toggled(chosen, value) })}
					/>
				))}
			</Pills>
		);
	};
	const section = (name: FilterSection, title: string, body: ReactNode) => (
		<View
			style={styles.section}
			onLayout={
				name === at
					? (e) =>
							page.current?.scrollTo({
								y: e.nativeEvent.layout.y,
								animated: false,
							})
					: undefined
			}
		>
			<Text style={styles.title}>{title}</Text>
			{body}
		</View>
	);
	const { commute, listedDays } = filters;

	return (
		<KeyboardAvoidingView
			style={styles.fill}
			behavior={Platform.OS === "ios" ? "padding" : undefined}
			// The sheet begins a tenth of the way down the screen (`BottomSheet`).
			keyboardVerticalOffset={height * 0.1}
		>
			<Text style={styles.head}>Filters</Text>
			<ScrollView
				ref={page}
				style={styles.fill}
				contentContainerStyle={styles.body}
				keyboardShouldPersistTaps="handled"
				keyboardDismissMode="on-drag"
				scrollEnabled={!held}
			>
				{section(
					"price",
					"Price",
					<Price
						budget={shown.budget}
						onHold={setHeld}
						onAsk={(budget) => setAsked({ budget })}
						onSet={(budget) => {
							setAsked(null);
							onChange({ budget });
						}}
					/>,
				)}
				{section(
					"rooms",
					"Beds & baths",
					<>
						<Text style={styles.label}>Bedrooms</Text>
						{one("bedsMin", BEDS_MIN_OPTIONS)}
						<Text style={styles.next}>Bathrooms</Text>
						{one("bathsMin", BATHS_MIN_OPTIONS)}
					</>,
				)}
				{section("kind", "Home type", several("kinds", KIND_OPTIONS, false))}
				{listedDays !== undefined &&
					section(
						"listed",
						"Listed",
						<Segments
							any={{
								label: "Any time",
								on: listedDays === null,
								onPress: () => onChange({ listedDays: null }),
							}}
							options={LISTED_DAYS.map((days) => ({
								key: String(days),
								label: `Last ${days} days`,
								on: listedDays === days,
								none: none({ listedDays: days }),
								onPress: () => onChange({ listedDays: days }),
							}))}
						/>,
					)}
				{section(
					"size",
					"Size and age",
					<>
						<Text style={styles.label}>Square feet</Text>
						{one("sqftMin", SQFT_MIN_OPTIONS)}
						<Text style={styles.next}>Lot size</Text>
						{one("lotMin", LOT_MIN_OPTIONS, "+")}
						<Text style={styles.next}>Built since</Text>
						{one("builtSince", BUILT_SINCE_OPTIONS)}
					</>,
				)}
				{section(
					"home",
					"The home has",
					several("traits", TRAIT_OPTIONS, true),
				)}
				{section(
					"community",
					"The community has",
					several("amenities", AMENITY_OPTIONS, true),
				)}
				{section(
					"dues",
					"HOA fee a month, at most",
					one("duesMax", DUES_MAX_OPTIONS),
				)}
				{section("schools", "School rating", one("grade", GRADE_MIN_OPTIONS))}
				{section(
					"work",
					"Rush-hour drive to work",
					<>
						<Pills>
							{WORK_PLACES.map((to) => (
								<Pill
									key={to}
									label={WORK_LABEL[to]}
									on={commute?.to === to}
									none={none({ commute: { to, max: DRIVE_LONGEST } })}
									onPress={() =>
										onChange({
											commute:
												commute?.to === to
													? null
													: { to, max: commute?.max ?? DRIVE_MIN },
										})
									}
								/>
							))}
						</Pills>
						{commute && (
							<>
								<Text style={styles.next}>At most</Text>
								<Segments
									options={RUSH_MAX_OPTIONS.map((o) => {
										const drive = { commute: { to: commute.to, max: o.value } };
										return {
											key: String(o.value),
											label: o.label,
											on: commute.max === o.value,
											none: none(drive),
											onPress: () => onChange(drive),
										};
									})}
								/>
							</>
						)}
					</>,
				)}
			</ScrollView>
			<SheetFoot
				clear="Clear all"
				onClear={() => {
					setAsked(null);
					onChange({
						...NO_FILTERS,
						...(listedDays === undefined ? {} : { listedDays: null }),
						where: filters.where,
					});
				}}
				canClear={filterTags(shown).length > 0}
				show={showWords(among, shown)}
				onShow={() => {
					// A figure still being typed is taken as it stands.
					if (asked) onChange({ budget: inOrder(asked.budget) });
					Keyboard.dismiss();
					onClose();
				}}
			/>
		</KeyboardAvoidingView>
	);
}

// ─── Price ───────────────────────────────────────────────────────────────────

const LAST = BUDGET_STEPS.length - 1;
/** The last stop that is not above a figure. */
const stopOf = (v: number) => {
	let i = 0;
	while (i < LAST && (BUDGET_STEPS[i + 1] ?? 0) <= v) i += 1;
	return i;
};
const budgetOf = (min: number | null, max: number | null): Budget =>
	min === null && max === null ? null : { min, max };
/** The lower figure typed on the right: it is the floor all the same. */
const inOrder = (b: Budget): Budget =>
	b && b.min !== null && b.max !== null && b.min > b.max
		? { min: b.max, max: b.min }
		: b;
const money = (v: number | null) =>
	v === null ? "" : `$${v.toLocaleString("en-US")}`;

function Price({
	budget,
	onHold,
	onAsk,
	onSet,
}: {
	budget: Budget;
	onHold: (held: boolean) => void;
	/** As it is dragged or typed. */
	onAsk: (budget: Budget) => void;
	/** Let go, or typed. */
	onSet: (budget: Budget) => void;
}) {
	const min = budget?.min ?? null;
	const max = budget?.max ?? null;
	const low = min === null ? 0 : stopOf(min);
	const high = max === null ? LAST : stopOf(max);
	/** The stops as a price; a thumb that did not move keeps the figure typed for it. */
	const at = (lo: number, hi: number) =>
		budgetOf(
			lo === low ? min : lo === 0 ? null : (BUDGET_STEPS[lo] ?? null),
			hi === high ? max : hi === LAST ? null : (BUDGET_STEPS[hi] ?? null),
		);
	const box = (end: "min" | "max", label: string, open: string) => (
		<View style={styles.box}>
			<Text style={styles.boxLabel}>{label}</Text>
			<TextInput
				style={styles.boxTxt}
				value={money(end === "min" ? min : max)}
				onChangeText={(text) => {
					const typed = Number(text.replace(/\D/g, "").slice(0, 9)) || null;
					onAsk(end === "min" ? budgetOf(typed, max) : budgetOf(min, typed));
				}}
				onEndEditing={() => onSet(inOrder(budget))}
				placeholder={open}
				placeholderTextColor={colors.ink}
				keyboardType="number-pad"
				selectTextOnFocus
				accessibilityLabel={end === "min" ? "Lowest price" : "Highest price"}
			/>
		</View>
	);
	return (
		<>
			<View style={styles.boxes}>
				{box("min", "Min", "No min")}
				<Text style={styles.dash}>–</Text>
				{box("max", "Max", "No max")}
			</View>
			<RangeSlider
				stops={LAST}
				low={low}
				high={high}
				onGrab={() => onHold(true)}
				onChange={(lo, hi) => onAsk(at(lo, hi))}
				onRelease={(lo, hi) => {
					onHold(false);
					onSet(at(lo, hi));
				}}
				say={(stop) =>
					stop === 0
						? "No min"
						: stop === LAST
							? "No max"
							: usdPrice(BUDGET_STEPS[stop] ?? 0)
				}
				labels={{ low: "Lowest price", high: "Highest price" }}
			/>
		</>
	);
}

const styles = StyleSheet.create({
	fill: { flex: 1 },
	head: {
		...textStyles.sectionHead,
		color: colors.ink,
		paddingHorizontal: 20,
		paddingBottom: 12,
		borderBottomWidth: StyleSheet.hairlineWidth,
		borderBottomColor: colors.border,
	},
	body: { paddingHorizontal: 20, paddingBottom: 12 },
	section: {
		paddingVertical: 20,
		borderBottomWidth: StyleSheet.hairlineWidth,
		borderBottomColor: colors.border,
	},
	title: {
		...textStyles.headline,
		fontWeight: "700",
		color: colors.ink,
		paddingBottom: 12,
	},
	label: { ...textStyles.footnote, color: colors.ink2, paddingBottom: 8 },
	next: {
		...textStyles.footnote,
		color: colors.ink2,
		paddingTop: 16,
		paddingBottom: 8,
	},
	boxes: {
		flexDirection: "row",
		alignItems: "center",
		gap: 10,
		paddingBottom: 6,
	},
	box: {
		flex: 1,
		height: 56,
		borderRadius: 12,
		borderWidth: 1,
		borderColor: colors.border,
		paddingHorizontal: 12,
		paddingTop: 7,
	},
	boxLabel: { ...textStyles.note, color: colors.ink2 },
	boxTxt: {
		...textStyles.headline,
		color: colors.ink,
		height: 28,
		padding: 0,
	},
	dash: { ...textStyles.body, color: colors.ink2 },
});
