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
	PRICE_BANDS,
	SIZE_OPTIONS,
	countWith,
	findPlaces,
	toggled,
} from "@percho/shared/finder";
/**
 * The finder's four sheets (phase742): Where, Budget, Home and More — each
 * opened from its own word above the grid, never all at once (owner,
 * 2026-12-07, on the single sheet of chips in `/demos/community-filter-v1`:
 * 「前端和交互不够好」).
 *
 * Plain (phase748; owner, 2026-12-07: 「Filtering more里每个需要显示个数吗」,
 * 「最底下的数据来源删除不用给user看这个」): an option is its words. The count
 * of places it would leave is still worked out — an option that would leave
 * none is greyed and cannot be chosen, so a buyer never chooses their way to
 * an empty list — but it is not printed; the button at the foot says how
 * many places the choices leave. No notes about where the figures come from.
 *
 * Price is a list of bands like the rest (phase744). It opened on a bar chart
 * of the asking prices over a two-thumb slider; on the phone he wanted it
 * plain: 「filtering要简洁 price进去直接给区间就好 不用图」.
 *
 * Choosing applies at once; the button at the foot only closes, and says how
 * many places that leaves.
 *
 * Phase1083 (owner, 2026-12-20: 「全部按照推荐的做」, on
 * `/demos/app-subtraction-v1`): Where is its list of cities — a picture of
 * the communities as dots stood over it, which took no tap and said what the
 * map says. And More has "Lot size": the row of kinds over the grid went, and
 * big lots was the one kind no option here already offered. It is still the
 * finder's `kind` underneath, so a caller that hands no `onKind` (the agent's
 * Picks) has no such section.
 *
 * Since phase1095 the agent's Picks are this sheet's only caller: Search has
 * its own (`SearchSheet`), on conditions the Picks' stored lists do not hold.
 */
import type { ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { colors } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { BottomSheet } from "../BottomSheet";

export type FinderSheetName = "where" | "price" | "kinds" | "more";

/** Big lots, as the finder's kind. */
const LOTS_KIND = "lots" satisfies FinderKind;

interface Props {
	sheet: FinderSheetName | null;
	places: readonly FinderPlace[];
	filters: FinderFilters;
	kind: FinderKind;
	onChange: (patch: Partial<FinderFilters>) => void;
	/** Lets More's "Lot size" set the kind; without it the section is not drawn. */
	onKind?: (kind: FinderKind) => void;
	onClose: () => void;
}

const TITLE: Record<FinderSheetName, string> = {
	where: "Where",
	price: "Price",
	kinds: "Home",
	more: "More",
};

export function FinderSheet(props: Props) {
	const { sheet, places, filters, kind, onChange, onKind, onClose } = props;
	const left = findPlaces(places, filters, kind).length;
	const reset = () => {
		if (sheet === "where") onChange({ where: [] });
		else if (sheet === "price") onChange({ price: [] });
		else if (sheet === "kinds") onChange({ kinds: [] });
		else if (sheet === "more") {
			onChange(Object.fromEntries(MORE_GROUPS.map((g) => [g, NO_FILTERS[g]])));
			onKind?.("all");
		}
	};
	return (
		<BottomSheet
			visible={sheet !== null}
			detent={sheet === "where" || sheet === "more" ? "large" : "medium"}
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
					<ScrollView style={styles.fill} contentContainerStyle={styles.body}>
						{sheet === "where" && <Where {...props} />}
						{sheet === "price" && (
							<View style={styles.options}>
								<Several {...props} group="price" options={PRICE_BANDS} wide />
							</View>
						)}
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

// ─── An option: its words, greyed when it would leave nothing ────────────────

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
			accessibilityLabel={label}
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
			{on && <Text style={[styles.optionCount, styles.optionTxtOn]}>✓</Text>}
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
function Several<
	G extends "price" | "kinds" | "amenities" | "built" | "size" | "dues",
>({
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

function Where({ places, filters, kind, onChange }: Props) {
	const counts = new Map<string, number>();
	for (const p of places) counts.set(p.city, (counts.get(p.city) ?? 0) + 1);
	const cities = [...counts].sort(
		(a, b) => b[1] - a[1] || a[0].localeCompare(b[0]),
	);

	return (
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
	);
}

// ─── Home, More ──────────────────────────────────────────────────────────────

function Kinds(props: Props) {
	return (
		<>
			<View style={styles.options}>
				<Several {...props} group="kinds" options={KIND_OPTIONS} wide />
			</View>
		</>
	);
}

function More(props: Props) {
	const { places, filters, kind, onChange, onKind } = props;
	return (
		<>
			<Section title="School rating">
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
			{/* About the community, not its houses (owner, 2026-12-07: 「把主体
			    home改成community 比如built year」). */}
			<Section title="Amenities">
				<Several {...props} group="amenities" options={AMENITY_OPTIONS} />
			</Section>
			<Section title="Year built">
				<Several {...props} group="built" options={BUILT_OPTIONS} />
			</Section>
			<Section title="Home size" note="sq ft">
				<Several {...props} group="size" options={SIZE_OPTIONS} />
			</Section>
			{/* Held as the finder's kind, not a group (`BIG_LOT_ACRES` in the
			    shared finder, by the middle sale): on, the other options grey
			    by it as they do by each other. */}
			{onKind && (
				<Section title="Lot size">
					<Option
						label="1/3 acre or more"
						on={kind === LOTS_KIND}
						count={findPlaces(places, filters, LOTS_KIND).length}
						onPress={() => onKind(kind === LOTS_KIND ? "all" : LOTS_KIND)}
					/>
				</Section>
			)}
			<Section title="HOA dues" note="a month">
				<Several {...props} group="dues" options={DUES_OPTIONS} />
			</Section>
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
});
