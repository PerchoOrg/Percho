import {
	FINDER_KINDS,
	type FinderPlace,
	groupsOn,
	kindsWords,
	moreCount,
	nearPlaces,
	priceWords,
	rangeWords,
	whereWords,
} from "@percho/shared/finder";
/**
 * The Search tab's list (phase742): the conditions in one line, the kinds in
 * another, and the communities that pass, two across — six to a screen
 * instead of one film at a time.
 *
 * Owner, 2026-12-07: 「用版本四」 (`/demos/community-filter-v2`), then 「可以」
 * to Search opening on this with the map behind a switch, and 「片子」 for what
 * a tile opens: the film, in a deck of the result that pages left and right.
 *
 * The slots are outlined buttons (phase745): they were bare words with a
 * caret, and shown both on `/demos/search-switch-v1` the owner took "2", the
 * row Zillow and Redfin have — a thing that looks pressable. One colour
 * still: a slot with something chosen fills green. The kinds stay words with
 * an underline.
 *
 * Order: the caller's — the score's, best match first, once the buyer has
 * said or liked anything; the pool's own before that.
 */
import { useMemo, useRef, useState } from "react";
import {
	FlatList,
	Pressable,
	ScrollView,
	StyleSheet,
	Text,
	View,
} from "react-native";
import type { CommunityCardV3 } from "../../lib/feed/card-types";
import { foundAmong } from "../../lib/search/finder-answer";
import { useFinderStore } from "../../state/finder";
import { colors } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { PlaceTile } from "../PlaceTile";
import { KindTag } from "../saved/SavedViews";
import { FinderSheet, type FinderSheetName } from "./FinderSheet";

/** A community with what the finder reads off it. */
export interface FinderEntry extends FinderPlace {
	card: CommunityCardV3;
}

const GUTTER = 16;
const GAP = 10;

interface GuideBox {
	x: number;
	y: number;
	width: number;
	height: number;
}

export function Finder({
	entries,
	answered,
	ordered,
	topInset,
	bottomInset,
	onOpen,
	onGuideLayout,
}: {
	/** Every filmed community, best match first. */
	entries: readonly FinderEntry[];
	/**
	 * Which of them pass the conditions, as the server found (phase780); null
	 * until it answers or when it cannot be reached — then read here.
	 */
	answered: ReadonlySet<string> | null;
	/** Whether that order is the buyer's own — said under the count. */
	ordered: boolean;
	/** Room for the search box that floats over the top. */
	topInset: number;
	bottomInset: number;
	/** A tile tapped: the whole result, and which of it. */
	onOpen: (result: readonly CommunityCardV3[], index: number) => void;
	/**
	 * Where the slots, the kinds and the first tile are, in this view's
	 * coordinates — the Search tutorial lights them (phase758).
	 */
	onGuideLayout?: (target: "slots" | "kinds" | "tile", box: GuideBox) => void;
}) {
	const listY = useRef<number | null>(null);
	const firstTile = useRef<GuideBox | null>(null);
	const reportTile = () => {
		if (listY.current === null || firstTile.current === null) return;
		onGuideLayout?.("tile", {
			...firstTile.current,
			y: listY.current + firstTile.current.y,
		});
	};
	/** A row across the page, held in from the edges as its content is. */
	const row =
		(target: "slots" | "kinds") =>
		(e: { nativeEvent: { layout: GuideBox } }) => {
			const { y, width, height } = e.nativeEvent.layout;
			onGuideLayout?.(target, {
				x: GUTTER,
				y,
				width: width - GUTTER * 2,
				height,
			});
		};
	const filters = useFinderStore((s) => s.filters);
	const kind = useFinderStore((s) => s.kind);
	const setFilters = useFinderStore((s) => s.setFilters);
	const setKind = useFinderStore((s) => s.setKind);
	const clear = useFinderStore((s) => s.clear);
	const [sheet, setSheet] = useState<FinderSheetName | null>(null);

	const found = useMemo(
		() => foundAmong(entries, filters, kind, answered),
		[entries, filters, kind, answered],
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
			style={[styles.slot, set && styles.slotOn]}
			onPress={() => setSheet(name)}
			accessibilityRole="button"
			accessibilityLabel={`${words}. Change`}
		>
			<Text style={[styles.slotTxt, set && styles.slotTxtOn]} numberOfLines={1}>
				{words}
			</Text>
			<Text style={[styles.caret, set && styles.slotTxtOn]}>▾</Text>
		</Pressable>
	);

	return (
		<View style={[styles.fill, { paddingTop: topInset }]}>
			{/* A row that scrolls: a slot grows with what is chosen in it. */}
			<View onLayout={row("slots")}>
				<ScrollView
					horizontal
					showsHorizontalScrollIndicator={false}
					contentContainerStyle={styles.slots}
				>
					{slot("where", whereWords(filters.where), filters.where.length > 0)}
					{slot("price", priceWords(filters.price), filters.price.length > 0)}
					{slot("kinds", kindsWords(filters.kinds), filters.kinds.length > 0)}
					{slot("more", more > 0 ? `More · ${more}` : "More", more > 0)}
				</ScrollView>
			</View>

			<View onLayout={row("kinds")}>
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
				onLayout={(e) => {
					listY.current = e.nativeEvent.layout.y;
					reportTile();
				}}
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
					<Tile
						entry={item}
						onPress={() => onOpen(cards, index)}
						// The first tile sits at the list's top, in from the gutter.
						{...(index === 0
							? {
									onLayout: (box: GuideBox) => {
										firstTile.current = { ...box, x: GUTTER + box.x };
										reportTile();
									},
								}
							: {})}
					/>
				)}
			/>

			<FinderSheet
				sheet={sheet}
				places={entries}
				filters={filters}
				kind={kind}
				onChange={setFilters}
				onClose={() => setSheet(null)}
			/>
		</View>
	);
}

/**
 * A community: its cover, its name, its city and what homes there ask — the
 * shared `PlaceTile`, which the Saved tab's grid draws too (phase772), with
 * Saved's "Community" tag on the cover (phase774, owner: 「Search 应该显示
 * community tag similar to saved」). The
 * school grade's letter stood at the end of the line until phase744 (owner,
 * 2026-12-07: 「结果preview去掉学校评级的字母」).
 */
function Tile({
	entry,
	onPress,
	onLayout,
}: {
	entry: FinderEntry;
	onPress: () => void;
	/** Its box in its row, for the first tile only. */
	onLayout?: (box: GuideBox) => void;
}) {
	const { card } = entry;
	const cells = card.glance?.cells ?? [];
	// The range where FMLS has one (phase776), else the card's own figure.
	const price = card.priceRange ? rangeWords(card.priceRange) : cells[0]?.value;
	return (
		<PlaceTile
			style={styles.tile}
			imageUrl={card.heroUrl}
			title={card.name}
			line={card.city}
			{...(price ? { price } : {})}
			corner={<KindTag kind="community" onPhoto />}
			onPress={onPress}
			{...(onLayout ? { onLayout } : {})}
			accessibilityLabel={`${card.name}, ${card.city}${price ? `, ${price}` : ""}. Watch`}
		/>
	);
}

const styles = StyleSheet.create({
	fill: { ...StyleSheet.absoluteFill, backgroundColor: colors.surface },
	slots: { paddingHorizontal: GUTTER, paddingVertical: 6, gap: 8 },
	slot: {
		flexDirection: "row",
		alignItems: "center",
		gap: 4,
		height: 36,
		paddingHorizontal: 13,
		borderRadius: 18,
		borderWidth: 1,
		borderColor: colors.border,
	},
	slotOn: { backgroundColor: colors.accent, borderColor: colors.accent },
	slotTxt: { ...textStyles.footnote, fontWeight: "500", color: colors.ink },
	slotTxtOn: { color: colors.surface, fontWeight: "600" },
	caret: { fontSize: 11, color: colors.ink2 },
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
});
