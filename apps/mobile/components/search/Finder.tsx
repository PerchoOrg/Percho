/**
 * The Search tab's list (phase742): the conditions in one line, the kinds in
 * another, and the communities that pass, two across — six to a screen
 * instead of one film at a time.
 *
 * Owner, 2026-12-07: 「用版本四」 (`/demos/community-filter-v2`), then 「可以」
 * to Search opening on this with the map behind a switch, and 「片子」 for what
 * a tile opens: the film, in a deck of the result that pages left and right.
 *
 * Restraint he has asked for more than once: one colour, no chip soup. The
 * slots and the kinds are words; what is chosen is the green and an underline.
 *
 * Order: the caller's — the score's, best match first, once the buyer has
 * said or liked anything; the pool's own before that.
 */
import { useMemo, useState } from "react";
import {
	FlatList,
	Image,
	Pressable,
	ScrollView,
	StyleSheet,
	Text,
	View,
} from "react-native";
import type { CommunityCardV3 } from "../../lib/feed/card-types";
import {
	FINDER_KINDS,
	type FinderPlace,
	countOfKind,
	findPlaces,
	groupsOn,
	kindsWords,
	moreCount,
	nearPlaces,
	priceWords,
	whereWords,
} from "../../lib/search/finder";
import { useFinderStore } from "../../state/finder";
import { colors } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { FinderSheet, type FinderSheetName } from "./FinderSheet";

/** A community with what the finder reads off it. */
export interface FinderEntry extends FinderPlace {
	card: CommunityCardV3;
}

const GUTTER = 16;
const GAP = 10;

export function Finder({
	entries,
	ordered,
	youPrice,
	topInset,
	bottomInset,
	onOpen,
}: {
	/** Every filmed community, best match first. */
	entries: readonly FinderEntry[];
	/** Whether that order is the buyer's own — said under the count. */
	ordered: boolean;
	youPrice?: number | undefined;
	/** Room for the search box that floats over the top. */
	topInset: number;
	bottomInset: number;
	/** A tile tapped: the whole result, and which of it. */
	onOpen: (result: readonly CommunityCardV3[], index: number) => void;
}) {
	const filters = useFinderStore((s) => s.filters);
	const kind = useFinderStore((s) => s.kind);
	const setFilters = useFinderStore((s) => s.setFilters);
	const setKind = useFinderStore((s) => s.setKind);
	const clear = useFinderStore((s) => s.clear);
	const [sheet, setSheet] = useState<FinderSheetName | null>(null);

	const found = useMemo(
		() => findPlaces(entries, filters, kind),
		[entries, filters, kind],
	);
	// Nothing passes: what misses one thing, rather than an empty page.
	const near = useMemo(
		() => (found.length === 0 ? nearPlaces(entries, filters, kind) : []),
		[found.length, entries, filters, kind],
	);
	const shown = found.length > 0 ? found : near;
	const cards = useMemo(() => shown.map((e) => e.card), [shown]);
	const narrowed = groupsOn(filters).length > 0 || kind !== "all";
	const more = moreCount(filters);

	const slot = (name: FinderSheetName, words: string, set: boolean) => (
		<Pressable
			style={styles.slot}
			onPress={() => setSheet(name)}
			accessibilityRole="button"
			accessibilityLabel={`${words}. Change`}
		>
			<Text style={[styles.slotTxt, set && styles.slotOn]} numberOfLines={1}>
				{words}
			</Text>
			<Text style={[styles.caret, set && styles.slotOn]}>▾</Text>
		</Pressable>
	);

	return (
		<View style={[styles.fill, { paddingTop: topInset }]}>
			<View style={styles.slots}>
				{slot("where", whereWords(filters.where), filters.where.length > 0)}
				<View style={styles.rule} />
				{slot("price", priceWords(filters.price), filters.price !== null)}
				<View style={styles.rule} />
				{slot("kinds", kindsWords(filters.kinds), filters.kinds.length > 0)}
				<Pressable
					style={styles.more}
					onPress={() => setSheet("more")}
					accessibilityRole="button"
				>
					<Text style={styles.moreTxt}>
						{more > 0 ? `More · ${more}` : "More"}
					</Text>
				</Pressable>
			</View>

			<View>
				<ScrollView
					horizontal
					showsHorizontalScrollIndicator={false}
					contentContainerStyle={styles.kinds}
				>
					{FINDER_KINDS.map((k) => {
						const on = kind === k.key;
						return (
							<Pressable
								key={k.key}
								style={[styles.kind, on && styles.kindOn]}
								onPress={() => setKind(k.key)}
								accessibilityRole="button"
								accessibilityState={{ selected: on }}
							>
								<Text style={[styles.kindTxt, on && styles.kindTxtOn]}>
									{k.label}
								</Text>
								<Text style={styles.kindCount}>
									{countOfKind(entries, filters, k.key)}
								</Text>
							</Pressable>
						);
					})}
				</ScrollView>
			</View>

			<View style={styles.countRow}>
				<Text style={styles.count}>
					{found.length > 0
						? `${found.length} ${found.length === 1 ? "place" : "places"}${ordered ? " · best match first" : ""}`
						: near.length > 0
							? "Nothing matches all of it. Close:"
							: "Nothing matches."}
				</Text>
				{narrowed && (
					<Pressable onPress={clear} hitSlop={10} accessibilityRole="button">
						<Text style={styles.clear}>Clear</Text>
					</Pressable>
				)}
			</View>

			<FlatList
				style={styles.list}
				data={shown}
				keyExtractor={(e) => e.id}
				numColumns={2}
				columnWrapperStyle={styles.pair}
				contentContainerStyle={[
					styles.grid,
					{ paddingBottom: bottomInset + 16 },
				]}
				renderItem={({ item, index }) => (
					<Tile entry={item} onPress={() => onOpen(cards, index)} />
				)}
			/>

			<FinderSheet
				sheet={sheet}
				places={entries}
				filters={filters}
				kind={kind}
				youPrice={youPrice}
				onChange={setFilters}
				onClose={() => setSheet(null)}
			/>
		</View>
	);
}

/** A community: its cover, its name, and the line its card would say first. */
function Tile({
	entry,
	onPress,
}: {
	entry: FinderEntry;
	onPress: () => void;
}) {
	const { card } = entry;
	const cells = card.glance?.cells ?? [];
	const price = cells[0]?.value;
	const grade = cells.find((c) => c.topic === "schools")?.value;
	return (
		<Pressable
			style={styles.tile}
			onPress={onPress}
			accessibilityRole="button"
			accessibilityLabel={`${card.name}, ${card.city}${price ? `, ${price}` : ""}. Watch`}
		>
			<Image source={{ uri: card.heroUrl }} style={styles.cover} />
			<Text style={styles.name} numberOfLines={1}>
				{card.name}
			</Text>
			<Text style={styles.line} numberOfLines={1}>
				{card.city}
				{price ? (
					<>
						{" · "}
						<Text style={styles.linePrice}>{price}</Text>
					</>
				) : null}
				{grade ? ` · ${grade}` : ""}
			</Text>
		</Pressable>
	);
}

const styles = StyleSheet.create({
	fill: { ...StyleSheet.absoluteFill, backgroundColor: colors.surface },
	slots: {
		flexDirection: "row",
		alignItems: "center",
		height: 46,
		paddingHorizontal: GUTTER,
		borderBottomWidth: StyleSheet.hairlineWidth,
		borderBottomColor: colors.border,
	},
	slot: {
		flexDirection: "row",
		alignItems: "center",
		gap: 3,
		height: 44,
		flexShrink: 1,
	},
	slotTxt: { ...textStyles.footnote, color: colors.ink, flexShrink: 1 },
	slotOn: { color: colors.accent, fontWeight: "700" },
	caret: { fontSize: 11, color: colors.ink2 },
	rule: {
		width: StyleSheet.hairlineWidth,
		height: 16,
		backgroundColor: colors.border,
		marginHorizontal: 9,
	},
	more: { marginLeft: "auto", height: 44, justifyContent: "center" },
	moreTxt: { ...textStyles.footnote, fontWeight: "600", color: colors.accent },
	kinds: { paddingHorizontal: GUTTER, gap: 20 },
	kind: {
		flexDirection: "row",
		alignItems: "baseline",
		gap: 4,
		height: 44,
		paddingTop: 12,
		borderBottomWidth: 2,
		borderBottomColor: "transparent",
	},
	kindOn: { borderBottomColor: colors.accent },
	kindTxt: { ...textStyles.footnote, color: colors.ink2 },
	kindTxtOn: { color: colors.accent, fontWeight: "700" },
	kindCount: { ...textStyles.caption, color: colors.ink3 },
	countRow: {
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "space-between",
		paddingHorizontal: GUTTER,
		paddingTop: 10,
		paddingBottom: 8,
	},
	count: { ...textStyles.footnote, fontSize: 14, color: colors.ink2 },
	clear: { ...textStyles.footnote, fontWeight: "600", color: colors.accent },
	list: { flex: 1 },
	grid: { paddingHorizontal: GUTTER, rowGap: 14 },
	pair: { gap: GAP },
	tile: { flex: 1, maxWidth: "50%" },
	cover: {
		width: "100%",
		aspectRatio: 4 / 3,
		borderRadius: 12,
		backgroundColor: colors.surface2,
	},
	name: {
		...textStyles.headline,
		fontSize: 16,
		color: colors.ink,
		marginTop: 6,
	},
	line: { ...textStyles.footnote, fontSize: 14, color: colors.ink2 },
	linePrice: { color: colors.accent, fontWeight: "600" },
});
