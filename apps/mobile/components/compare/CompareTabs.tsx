/**
 * The community side-by-side, drawn (phase1210). What it says is
 * `lib/community/compare-rows.ts`; this only draws it.
 *
 * One grid on every tab but Facts: what is measured at the left, then a lane
 * a place, the places' names pinned in those lanes under the tabs. A measure
 * is a row — each lane's figure over a thin bar — and the lane worth having
 * is the green one. No dot, no number and no second colour stands for a
 * place (owner 2026-12-23: 「好多大绿点点 不好看」): a place is its lane.
 *
 * The photographs stand over the names in plain type (「不要图片上的绿色背景
 * 丑」); the pane under the tabs is grey with a white card a question, as the
 * home's page groups its own.
 */
import { WORK_PLACES, type WorkPlace } from "@percho/shared/community-profile";
import { WORK_LABEL } from "@percho/shared/finder";
import type { ReactNode } from "react";
import { Image, Pressable, StyleSheet, View } from "react-native";
import {
	type CompareRow,
	type CompareSection,
	type MonthCost,
	monthWords,
} from "../../lib/community/compare-rows";
import { colors, explore, radii } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { Text } from "../Text";
import { Bar } from "../charts/Marks";

/** How wide the measure's name is, and how large a lane's type, by how many lanes. */
interface Fit {
	lab: number;
	gap: number;
	value: number;
	/** 0: no room for the small line under a bar. */
	note: number;
	photo: number;
}
const FITS: Record<number, Fit> = {
	2: { lab: 96, gap: 12, value: 17, note: 12, photo: 146 },
	3: { lab: 86, gap: 10, value: 15, note: 11, photo: 116 },
	4: { lab: 74, gap: 7, value: 13, note: 10, photo: 92 },
	5: { lab: 66, gap: 5, value: 12, note: 0, photo: 78 },
};
export function fitFor(count: number): Fit {
	return FITS[Math.min(5, Math.max(2, count))] as Fit;
}

/** `Both: X` / `All 3: X` — the pattern the app's dictionary already holds. */
const said = (count: number, value: string): string =>
	count === 2 ? `Both: ${value}` : `All ${count}: ${value}`;

// ── the head ────────────────────────────────────────────────────────────────

export interface TabPlace {
	id: string;
	name: string;
	city: string;
	thumbUrl?: string | undefined;
}

/** The places' photographs, their names under them. Tap one to open its page. */
export function PlacePhotos({
	places,
	onOpen,
}: { places: readonly TabPlace[]; onOpen: (id: string) => void }) {
	const fit = fitFor(places.length);
	return (
		<View style={[styles.photos, { gap: fit.gap }]}>
			{places.map((p) => (
				<Pressable
					key={p.id}
					style={styles.lane}
					onPress={() => onOpen(p.id)}
					accessibilityRole="button"
					accessibilityLabel={`Open ${p.name}`}
				>
					{p.thumbUrl ? (
						<Image
							resizeMethod="resize"
							source={{ uri: p.thumbUrl }}
							style={[styles.photo, { height: fit.photo }]}
						/>
					) : (
						<View style={[styles.photo, { height: fit.photo }]} />
					)}
					<Text
						style={[styles.photoName, places.length > 3 && styles.photoNameSm]}
						numberOfLines={2}
					>
						{p.name}
					</Text>
					{places.length <= 3 && (
						<Text style={styles.photoCity} numberOfLines={1}>
							{p.city}
						</Text>
					)}
				</Pressable>
			))}
		</View>
	);
}

/** The tabs, and under them the places' names in their lanes. Stays pinned. */
export function TabsBar<T extends string>({
	tabs,
	value,
	onChange,
	names,
}: {
	tabs: readonly { key: T; label: string }[];
	value: T;
	onChange: (key: T) => void;
	/** The lanes' names; absent on a tab that has no lanes. */
	names?: readonly string[] | undefined;
}) {
	const fit = fitFor(names?.length ?? 3);
	return (
		<View style={styles.pin}>
			<View style={styles.tabs}>
				{tabs.map((t) => (
					<Pressable
						key={t.key}
						onPress={() => onChange(t.key)}
						style={styles.tab}
						accessibilityRole="tab"
						accessibilityState={{ selected: t.key === value }}
					>
						<Text style={[styles.tabText, t.key === value && styles.tabOn]}>
							{t.label}
						</Text>
						{t.key === value && <View style={styles.tabRule} />}
					</Pressable>
				))}
			</View>
			{names && (
				<View style={[styles.names, { gap: fit.gap }]}>
					<View style={{ width: fit.lab }} />
					{names.map((n) => (
						<Text
							key={n}
							style={[styles.laneName, names.length > 3 && styles.laneNameSm]}
							numberOfLines={1}
						>
							{n}
						</Text>
					))}
				</View>
			)}
		</View>
	);
}

// ── rows ────────────────────────────────────────────────────────────────────

function RowLabel({
	fit,
	label,
	unit,
}: { fit: Fit; label: string; unit?: string | undefined }) {
	return (
		<View style={{ width: fit.lab }}>
			<Text style={[styles.label, fit.value < 15 && styles.labelSm]}>
				{label}
			</Text>
			{!!unit && (
				<Text style={[styles.unit, fit.value < 15 && styles.unitSm]}>
					{unit}
				</Text>
			)}
		</View>
	);
}

function Row({
	row,
	count,
	index,
}: { row: CompareRow; count: number; index: number }) {
	const fit = fitFor(count);
	const value = { fontSize: fit.value, lineHeight: fit.value + 3 };
	return (
		<View style={[styles.row, { gap: fit.gap }]}>
			<RowLabel fit={fit} label={row.label} unit={row.unit} />
			{row.kind === "same" && (
				<Text style={[styles.same, value]}>{said(count, row.value)}</Text>
			)}
			{row.kind === "bars" &&
				row.cells.map((c, i) => (
					// biome-ignore lint/suspicious/noArrayIndexKey: a lane is its place in the row; the places never reorder
					<View key={i} style={styles.lane}>
						<Text
							style={[
								styles.value,
								value,
								c?.best && styles.best,
								!c && styles.blank,
							]}
							numberOfLines={1}
						>
							{c ? c.value : "—"}
						</Text>
						{c && (
							<View style={styles.bar}>
								<Bar
									pct={c.share * 100}
									color={c.best ? colors.accent : explore.costBar3}
									index={index}
									height={6}
								/>
							</View>
						)}
						{!!c?.note && fit.note > 0 && (
							<Text
								style={[styles.note, { fontSize: fit.note }]}
								numberOfLines={1}
							>
								{c.note}
							</Text>
						)}
						{!!c?.you && (
							<Text style={[styles.you, { fontSize: Math.max(10, fit.note) }]}>
								{c.you}
							</Text>
						)}
					</View>
				))}
			{row.kind === "words" &&
				row.cells.map((c, i) => (
					// biome-ignore lint/suspicious/noArrayIndexKey: a lane is its place in the row; the places never reorder
					<View key={i} style={styles.lane}>
						{c === true ? (
							<Text style={[styles.yes, value]}>✓</Text>
						) : c === false ? (
							<Text style={[styles.no, value]}>–</Text>
						) : (
							<Text style={[styles.words, value, c === null && styles.blank]}>
								{c ?? "—"}
							</Text>
						)}
					</View>
				))}
		</View>
	);
}

/** A white card on the grey pane. */
export function Card({ children }: { children: ReactNode }) {
	return <View style={styles.card}>{children}</View>;
}

function PartHead({ title, aside }: { title: string; aside?: string }) {
	return (
		<View style={styles.partHead}>
			<Text style={styles.part}>{title}</Text>
			{!!aside && <Text style={styles.partAside}>{aside}</Text>}
		</View>
	);
}

/** The places of work as chips: which one the drive row is to. */
function WorkChips({
	value,
	onChange,
}: { value: WorkPlace; onChange: (to: WorkPlace) => void }) {
	return (
		<View style={styles.chips}>
			{WORK_PLACES.map((w) => (
				<Pressable
					key={w}
					onPress={() => onChange(w)}
					style={[styles.chip, w === value && styles.chipOn]}
					accessibilityRole="button"
					accessibilityState={{ selected: w === value }}
				>
					<Text style={[styles.chipText, w === value && styles.chipTextOn]}>
						{WORK_LABEL[w]}
					</Text>
				</Pressable>
			))}
		</View>
	);
}

/** Parts of rows in one card: the first tab's Homes, Convenience, Schools. */
export function SectionsCard({
	sections,
	count,
	onWork,
}: {
	sections: readonly CompareSection[];
	count: number;
	onWork?: (to: WorkPlace) => void;
}) {
	return (
		<Card>
			{sections.map((s, k) => (
				<View key={s.title} style={k > 0 && styles.partRule}>
					<PartHead title={s.title} />
					{s.work && onWork && <WorkChips value={s.work} onChange={onWork} />}
					{s.rows.map((r, i) => (
						<Row key={r.label} row={r} count={count} index={i} />
					))}
				</View>
			))}
		</Card>
	);
}

/** One part of rows under its own heading, with what all share said first. */
export function RowsCard({
	title,
	shared,
	rows,
	count,
}: {
	title: string;
	/** What every place has, in one line over the rows. */
	shared?: readonly string[] | undefined;
	rows: readonly CompareRow[];
	count: number;
}) {
	const fit = fitFor(count);
	return (
		<Card>
			<PartHead title={title} />
			{!!shared && shared.length > 0 && (
				<View style={[styles.row, { gap: fit.gap }]}>
					<View style={{ width: fit.lab }}>
						{count === 2 ? (
							<Text style={styles.label}>Both have</Text>
						) : (
							<Text style={styles.label}>All {count} have</Text>
						)}
					</View>
					<View style={styles.sharedList}>
						{shared.map((word, i) => (
							<Text key={word} style={styles.sharedWord}>
								{i > 0 ? " · " : ""}
								{word}
							</Text>
						))}
					</View>
				</View>
			)}
			{rows.map((r, i) => (
				<Row key={r.label} row={r} count={count} index={i} />
			))}
		</Card>
	);
}

const COLUMN_H = 112;

/** A month of holding the typical home: a stacked column a place, and its total. */
export function MonthCard({
	months,
	best,
}: { months: readonly (MonthCost | undefined)[]; best: number | null }) {
	const fit = fitFor(months.length);
	const top = Math.max(1, ...months.map((m) => m?.total ?? 0));
	const value = { fontSize: fit.value, lineHeight: fit.value + 3 };
	return (
		<Card>
			<PartHead title="A month to hold" aside="before the mortgage" />
			<View style={[styles.columns, { gap: fit.gap }]}>
				<View style={[styles.key, { width: fit.lab }]}>
					<View style={styles.keyItem}>
						<View
							style={[styles.swatch, { backgroundColor: explore.costBar4 }]}
						/>
						<Text style={styles.keyText}>utilities</Text>
					</View>
					<View style={styles.keyItem}>
						<View
							style={[styles.swatch, { backgroundColor: explore.costBar3 }]}
						/>
						<Text style={styles.keyText}>HOA fee</Text>
					</View>
					<View style={styles.keyItem}>
						<View
							style={[styles.swatch, { backgroundColor: explore.costBar2 }]}
						/>
						<Text style={styles.keyText}>property tax</Text>
					</View>
				</View>
				{months.map((m, i) => (
					// biome-ignore lint/suspicious/noArrayIndexKey: a lane is its place in the row; the places never reorder
					<View key={i} style={[styles.lane, styles.columnLane]}>
						{m && (
							<View
								style={[
									styles.column,
									{ height: Math.max(8, (m.total / top) * COLUMN_H) },
								]}
							>
								<View
									style={{
										flex: m.utilities,
										backgroundColor: explore.costBar4,
									}}
								/>
								{m.hoa > 0 && (
									<View
										style={{ flex: m.hoa, backgroundColor: explore.costBar3 }}
									/>
								)}
								<View
									style={{ flex: m.tax, backgroundColor: explore.costBar2 }}
								/>
							</View>
						)}
					</View>
				))}
			</View>
			<View style={[styles.row, styles.totals, { gap: fit.gap }]}>
				<RowLabel fit={fit} label="Total" unit="a month" />
				{months.map((m, i) => (
					// biome-ignore lint/suspicious/noArrayIndexKey: a lane is its place in the row; the places never reorder
					<View key={i} style={styles.lane}>
						<Text
							style={[
								styles.value,
								value,
								best === i && styles.best,
								!m && styles.blank,
							]}
							numberOfLines={1}
						>
							{m ? monthWords(m.total) : "—"}
						</Text>
					</View>
				))}
			</View>
		</Card>
	);
}

/** The small grey line under a tab's cards. */
export function Foot({ children }: { children: string }) {
	return <Text style={styles.foot}>{children}</Text>;
}

const styles = StyleSheet.create({
	lane: { flex: 1, minWidth: 0 },

	photos: { flexDirection: "row", paddingHorizontal: 16, paddingBottom: 12 },
	photo: {
		width: "100%",
		borderRadius: radii.tile,
		backgroundColor: colors.surface2,
	},
	photoName: {
		...textStyles.headline,
		fontSize: 14.5,
		lineHeight: 18,
		fontWeight: "700",
		color: colors.ink,
		marginTop: 8,
	},
	photoNameSm: { fontSize: 11, lineHeight: 14, marginTop: 6 },
	photoCity: { ...textStyles.note, color: colors.ink2, marginTop: 1 },

	pin: {
		backgroundColor: colors.surface,
		borderBottomWidth: StyleSheet.hairlineWidth,
		borderBottomColor: colors.border,
	},
	tabs: { flexDirection: "row", gap: 24, paddingHorizontal: 16 },
	tab: { paddingTop: 9, paddingBottom: 10 },
	tabText: {
		...textStyles.headline,
		fontSize: 16,
		fontWeight: "600",
		color: colors.ink3,
	},
	tabOn: { color: colors.ink, fontWeight: "700" },
	tabRule: {
		position: "absolute",
		left: 0,
		right: 0,
		bottom: 0,
		height: 3,
		borderTopLeftRadius: 2,
		borderTopRightRadius: 2,
		backgroundColor: colors.accent,
	},
	names: {
		flexDirection: "row",
		// The card's own inset: a name stands over its lane.
		paddingHorizontal: 26,
		paddingVertical: 8,
		borderTopWidth: StyleSheet.hairlineWidth,
		borderTopColor: colors.border,
	},
	laneName: {
		...textStyles.note,
		fontWeight: "700",
		color: colors.ink,
		flex: 1,
		minWidth: 0,
	},
	laneNameSm: { fontSize: 10, lineHeight: 13 },

	card: {
		backgroundColor: colors.surface,
		borderRadius: radii.card - 8,
		marginHorizontal: 12,
		marginTop: 12,
		paddingHorizontal: 14,
		paddingTop: 4,
		paddingBottom: 12,
	},
	partHead: {
		flexDirection: "row",
		alignItems: "baseline",
		justifyContent: "space-between",
		gap: 8,
		paddingTop: 12,
		paddingBottom: 3,
	},
	part: {
		...textStyles.caption,
		fontSize: 10.5,
		fontWeight: "700",
		letterSpacing: 0.7,
		color: colors.ink3,
	},
	partAside: { ...textStyles.note, color: colors.ink2 },
	partRule: {
		marginTop: 8,
		borderTopWidth: StyleSheet.hairlineWidth,
		borderTopColor: colors.border,
	},

	row: { flexDirection: "row", alignItems: "flex-start", paddingVertical: 8 },
	label: {
		...textStyles.footnote,
		fontSize: 13.5,
		lineHeight: 17,
		fontWeight: "600",
		color: colors.ink,
	},
	labelSm: { fontSize: 11.5, lineHeight: 15 },
	unit: {
		...textStyles.note,
		fontSize: 11,
		lineHeight: 14,
		color: colors.ink3,
		marginTop: 1,
	},
	unitSm: { fontSize: 9.5, lineHeight: 12 },
	value: {
		...textStyles.footnote,
		fontWeight: "700",
		color: colors.ink,
		fontVariant: ["tabular-nums"],
	},
	best: { color: colors.accent },
	blank: { color: colors.ink3, fontWeight: "400" },
	bar: { marginTop: 5 },
	note: { ...textStyles.note, color: colors.ink3, marginTop: 4 },
	you: {
		...textStyles.note,
		fontWeight: "700",
		color: colors.accent,
		marginTop: 4,
	},
	same: {
		...textStyles.footnote,
		fontWeight: "600",
		color: colors.ink,
		flex: 1,
	},
	words: { ...textStyles.footnote, fontWeight: "600", color: colors.ink },
	yes: { ...textStyles.footnote, fontWeight: "800", color: colors.accent },
	no: { ...textStyles.footnote, color: colors.border },
	sharedList: { flex: 1, flexDirection: "row", flexWrap: "wrap" },
	sharedWord: {
		...textStyles.footnote,
		fontSize: 14,
		lineHeight: 18,
		fontWeight: "600",
		color: colors.ink,
	},

	chips: {
		flexDirection: "row",
		flexWrap: "wrap",
		gap: 5,
		paddingTop: 4,
		paddingBottom: 6,
	},
	chip: {
		backgroundColor: colors.surface2,
		borderRadius: radii.pill,
		paddingHorizontal: 11,
		paddingVertical: 5,
	},
	chipOn: { backgroundColor: colors.accent },
	chipText: {
		...textStyles.footnote,
		fontSize: 12.5,
		fontWeight: "600",
		color: colors.ink,
	},
	chipTextOn: { color: colors.surface },

	columns: { flexDirection: "row", alignItems: "flex-end", marginTop: 6 },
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
	key: { gap: 5 },
	keyItem: { flexDirection: "row", alignItems: "center", gap: 5 },
	swatch: { width: 9, height: 9, borderRadius: 3 },
	keyText: { ...textStyles.note, fontSize: 11, color: colors.ink2 },
	totals: { paddingBottom: 0 },

	foot: {
		...textStyles.note,
		color: colors.ink3,
		paddingHorizontal: 26,
		paddingTop: 12,
	},
});
