/**
 * The side-by-side, drawn (phase1210; for a community, a city and a metro
 * area alike since phase1553). What it says is `lib/compare/rows.ts`'s rows,
 * filled a level at a time; this only draws them.
 *
 * One grid on every tab but the first: what is measured at the left, then a
 * lane a place, the places' names pinned in those lanes under the tabs. A
 * measure is a row — each lane's figure over a thin bar — and the lane worth
 * having is the green one. No dot, no number and no second colour stands for
 * a place (owner 2026-12-23: 「好多大绿点点 不好看」): a place is its lane.
 *
 * The photographs stand over the names in plain type (「不要图片上的绿色背景
 * 丑」); the pane under the tabs is grey with a white card a question, as the
 * home's page groups its own.
 */
import type { ReactNode } from "react";
import { Image, Pressable, StyleSheet, View } from "react-native";
import type {
	CompareRow,
	CompareSection,
	PhotoCell,
	WordCell,
} from "../../lib/compare/rows";
import { colors, explore, radii } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { Text } from "../Text";
import { Bar } from "../charts/Marks";

/** How wide the measure's name is, and how large a lane's type, by how many lanes. */
export interface Fit {
	lab: number;
	gap: number;
	value: number;
	/** A word's own size: "Townhomes" has to stand in the lane whole. */
	word: number;
	/** The letters a lane holds at that size; a longer word is set smaller. */
	letters: number;
	/** 0: no room for the small line under a bar. */
	note: number;
	photo: number;
	/** Width over height of a photograph in a lane. */
	shape: number;
}
const FITS: Record<number, Fit> = {
	2: {
		lab: 96,
		gap: 12,
		value: 17,
		word: 15.5,
		letters: 12,
		note: 12,
		photo: 146,
		shape: 1.18,
	},
	3: {
		lab: 86,
		gap: 10,
		value: 15,
		word: 12.5,
		letters: 10,
		note: 11,
		photo: 116,
		shape: 1,
	},
	4: {
		lab: 74,
		gap: 7,
		value: 13,
		word: 10,
		letters: 9,
		note: 10,
		photo: 92,
		shape: 1,
	},
	5: {
		lab: 66,
		gap: 5,
		value: 12,
		word: 8.8,
		letters: 9,
		note: 0,
		photo: 78,
		shape: 1,
	},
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
	/** Its page's own, for the log. */
	slug: string;
	name: string;
	/** Under the name: the city, the county, the state. */
	under: string;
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
							{p.under}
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
					{names.map((n, i) => (
						<Text
							// biome-ignore lint/suspicious/noArrayIndexKey: two places can share a name; a lane never moves
							key={i}
							style={[styles.laneName, names.length > 3 && styles.laneNameSm]}
							// Among four or five, a name of two words stands on two lines.
							numberOfLines={names.length > 3 && n.includes(" ") ? 2 : 1}
							adjustsFontSizeToFit={names.length <= 3 || !n.includes(" ")}
							minimumFontScale={0.75}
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

export function RowLabel({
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

/**
 * A line under a bar, whole: words go on to a second row, and one long word —
 * "Chattahoochee" — is set smaller rather than cut in the middle.
 */
function Note({ text, size }: { text: string; size: number }) {
	const oneWord = !text.includes(" ");
	return (
		<Text
			style={[styles.note, { fontSize: size, lineHeight: size + 3 }]}
			numberOfLines={oneWord ? 1 : 2}
			adjustsFontSizeToFit={oneWord}
			minimumFontScale={0.75}
		>
			{text}
		</Text>
	);
}

/** A club's, and paid for apart: said where the thing is. */
function ExtraFee({ fit }: { fit: Fit }) {
	return (
		<Text
			style={[styles.extra, fit.note === 0 && styles.extraSm]}
			numberOfLines={1}
		>
			Extra fee
		</Text>
	);
}

/**
 * The size a name is set at so that no word of it is cut in two:
 * "Southeastern Freight Lines" stands on three lines, a little smaller.
 */
const wholeWords = (text: string, size: number, fit: Fit) => {
	const longest = Math.max(...text.split(" ").map((w) => w.length));
	return Math.min(size, (fit.word * fit.letters) / longest);
};

function Word({ cell, fit }: { cell: WordCell; fit: Fit }) {
	const value = { fontSize: fit.value, lineHeight: fit.value + 3 };
	if (cell === null) return <Text style={[styles.blank, value]}>—</Text>;
	if (cell === true) return <Text style={[styles.yes, value]}>✓</Text>;
	if (cell === false) return <Text style={[styles.no, value]}>–</Text>;
	const sized = (text: string) => {
		const fontSize = wholeWords(text, fit.word, fit);
		return { fontSize, lineHeight: fontSize + 3.5 };
	};
	if (typeof cell === "string")
		// "Townhomes, Houses": a kind a line, each looked up as its own word.
		return cell.split(", ").map((w) => (
			<Text key={w} style={[styles.words, sized(w)]}>
				{w}
			</Text>
		));
	if ("extra" in cell) return <ExtraFee fit={fit} />;
	return (
		<>
			<Text style={[styles.words, sized(cell.name)]}>{cell.name}</Text>
			<Text style={[styles.note, { fontSize: fit.note || 9.5 }]}>
				{cell.sub}
			</Text>
		</>
	);
}

/** One place's photograph of the row's kind; a ✓ where the thing has none. */
function Pictured({ cell, fit }: { cell: PhotoCell | null; fit: Fit }) {
	const box = [
		styles.pictured,
		{ aspectRatio: fit.shape },
		fit.note === 0 && styles.picturedSm,
	];
	if (!cell)
		return (
			<View style={[box, styles.unpictured]}>
				<Text style={styles.none}>–</Text>
			</View>
		);
	return (
		<>
			<View style={[box, !cell.url && styles.unpictured]}>
				{cell.url ? (
					<Image
						resizeMethod="resize"
						source={{ uri: cell.url }}
						style={StyleSheet.absoluteFill}
					/>
				) : (
					!cell.extra && <Text style={styles.there}>✓</Text>
				)}
				{cell.extra &&
					(cell.url ? (
						<View style={styles.extraOn}>
							<ExtraFee fit={fit} />
						</View>
					) : (
						<ExtraFee fit={fit} />
					))}
			</View>
			{!!cell.name && (
				<Text
					style={[
						styles.caption,
						fit.note === 0 && styles.captionSm,
						{
							fontSize: wholeWords(cell.name, fit.note === 0 ? 9.5 : 11.5, fit),
						},
					]}
					numberOfLines={2}
				>
					{cell.name}
				</Text>
			)}
		</>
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
			<RowLabel
				fit={fit}
				label={row.label}
				unit={"unit" in row ? row.unit : undefined}
			/>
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
							// "Top 11%" among five.
							adjustsFontSizeToFit
							minimumFontScale={0.75}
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
						{fit.note > 0 &&
							c?.notes?.map((note) => (
								<Note key={note} text={note} size={fit.note} />
							))}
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
						<Word cell={c} fit={fit} />
					</View>
				))}
			{row.kind === "photos" &&
				row.cells.map((c, i) => (
					// biome-ignore lint/suspicious/noArrayIndexKey: a lane is its place in the row; the places never reorder
					<View key={i} style={styles.lane}>
						<Pictured cell={c} fit={fit} />
					</View>
				))}
		</View>
	);
}

/** A white card on the grey pane. */
export function Card({ children }: { children: ReactNode }) {
	return <View style={styles.card}>{children}</View>;
}

export function PartHead({
	title,
	aside,
}: { title: string; aside?: string | undefined }) {
	return (
		<View style={styles.partHead}>
			<Text style={styles.part}>{title}</Text>
			{!!aside && <Text style={styles.partAside}>{aside}</Text>}
		</View>
	);
}

/** What a row, or a card, can be of, as chips: which one it is of now. */
export function Chips<T extends string>({
	options,
	value,
	onChange,
	onGrey,
}: {
	options: readonly { key: T; label: string }[];
	value: T;
	onChange: (key: T) => void;
	/** On the pane and not on a card: a chip that is off is white. */
	onGrey?: boolean;
}) {
	return (
		<View style={[styles.chips, onGrey && styles.chipsOnGrey]}>
			{options.map((o) => (
				<Pressable
					key={o.key}
					onPress={() => onChange(o.key)}
					style={[
						styles.chip,
						onGrey && styles.chipOnGrey,
						o.key === value && styles.chipOn,
					]}
					accessibilityRole="button"
					accessibilityState={{ selected: o.key === value }}
				>
					<Text style={[styles.chipText, o.key === value && styles.chipTextOn]}>
						{o.label}
					</Text>
				</Pressable>
			))}
		</View>
	);
}

/** Parts of rows in one card: the second tab's Homes, Convenience, Schools. */
export function SectionsCard<W extends string>({
	sections,
	count,
	onDrive,
}: {
	sections: readonly CompareSection<W>[];
	count: number;
	/** Another place for the drive row to be to. */
	onDrive?: (to: W) => void;
}) {
	return (
		<Card>
			{sections.map((s, k) => (
				<View key={s.title} style={k > 0 && styles.partRule}>
					<PartHead title={s.title} aside={s.aside} />
					{s.drive && s.drive.places.length > 1 && onDrive && (
						<Chips
							options={s.drive.places}
							value={s.drive.to}
							onChange={onDrive}
						/>
					)}
					{s.rows.map((r, i) => (
						<Row key={r.label} row={r} count={count} index={i} />
					))}
				</View>
			))}
		</Card>
	);
}

/** One part of rows under its own heading: photographs, what all share, the rest. */
export function RowsCard({
	title,
	shared,
	rows,
	count,
}: {
	title: string;
	/** What every place has, in one line under the photographs. */
	shared?: readonly string[] | undefined;
	rows: readonly CompareRow[];
	count: number;
}) {
	const fit = fitFor(count);
	const pictured = rows.filter((r) => r.kind === "photos");
	const rest = rows.filter((r) => r.kind !== "photos");
	return (
		<Card>
			<PartHead title={title} />
			{pictured.map((r, i) => (
				<Row key={r.label} row={r} count={count} index={i} />
			))}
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
			{rest.map((r, i) => (
				<Row key={r.label} row={r} count={count} index={i} />
			))}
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
		alignItems: "flex-end",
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

	pictured: {
		width: "100%",
		borderRadius: 12,
		overflow: "hidden",
		backgroundColor: colors.surface2,
	},
	picturedSm: { borderRadius: 8 },
	unpictured: { alignItems: "center", justifyContent: "center" },
	there: { fontSize: 18, fontWeight: "800", color: colors.accent },
	none: { fontSize: 18, color: colors.border },
	caption: {
		...textStyles.note,
		fontSize: 11.5,
		lineHeight: 14,
		fontWeight: "600",
		color: colors.ink,
		marginTop: 5,
	},
	captionSm: { fontSize: 9.5, lineHeight: 12 },
	extra: {
		...textStyles.note,
		alignSelf: "flex-start",
		fontSize: 11,
		lineHeight: 14,
		fontWeight: "700",
		color: explore.negInk,
		backgroundColor: explore.negBg,
		borderRadius: 9,
		overflow: "hidden",
		paddingHorizontal: 8,
		paddingVertical: 2,
	},
	extraSm: { fontSize: 8.5, lineHeight: 12, paddingHorizontal: 4 },
	extraOn: { position: "absolute", left: 4, bottom: 4 },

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
	chipsOnGrey: { paddingHorizontal: 14, paddingTop: 12, paddingBottom: 0 },
	chipOnGrey: { backgroundColor: colors.surface },
	chipOn: { backgroundColor: colors.accent },
	chipText: {
		...textStyles.footnote,
		fontSize: 12.5,
		fontWeight: "600",
		color: colors.ink,
	},
	chipTextOn: { color: colors.surface },

	foot: {
		...textStyles.note,
		color: colors.ink3,
		paddingHorizontal: 26,
		paddingTop: 12,
	},
});
