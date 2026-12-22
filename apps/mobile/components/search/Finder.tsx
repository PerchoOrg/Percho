import type { WorkPlace } from "@percho/shared/community-profile";
import {
	type FinderPlace,
	budgetWords,
	groupsOn,
	kindsWords,
	nearPlaces,
	searchMoreCount,
	searchWhereWords,
} from "@percho/shared/finder";
/**
 * The Search tab's list (phase742): the conditions in one row, and the
 * communities that pass — many to a screen instead of one film at a time.
 *
 * Owner, 2026-12-07: 「用版本四」 (`/demos/community-filter-v2`), then 「可以」
 * to Search opening on this with the map behind a switch, and 「片子」 for what
 * a tile opens: the film, in a deck of the result that pages left and right.
 *
 * The slots are outlined buttons that fill green when set (phase745; owner
 * took "2" on `/demos/search-switch-v1`, the row Zillow and Redfin have).
 *
 * Phase1095 (owner, 2026-12-21, over `/demos/search-saved-v1`…`v3`):
 *   · the words are on the photographs (「搜索展示页面能不能更沉浸一点 文字占的
 *     有点多 或者说文字能放到卡片里吗」) — small tiles, two across, unless the
 *     buyer asks for large ones with the button in the search box (「就全部
 *     小图 然后给个大图选项」; a size chosen by the photograph's own shape
 *     was drawn and turned down). With a place of work chosen a tile says the
 *     rush-hour minutes to it.
 *   · no "244 places" line: the sheet's button says how many, and Clear sits
 *     at the end of the slots row.
 *   · the slots are Search's own: Where (places and the drive to work), a
 *     price range, Home type, More (`SearchSheet`).
 *
 * Order: the caller's — the score's, best match first, once the buyer has
 * said or liked anything; the pool's own before that.
 */
import { useMemo, useState } from "react";
import {
	FlatList,
	Pressable,
	ScrollView,
	StyleSheet,
	View,
} from "react-native";
import { coverCardUrl } from "../../lib/api/base";
import type { CommunityCardV3 } from "../../lib/feed/card-types";
import { communityLines } from "../../lib/place/lines";
import { foundAmong } from "../../lib/search/finder-answer";
import { useFinderStore } from "../../state/finder";
import { colors } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { PhotoTile, PlaceTag } from "../PlaceTile";
import { Text } from "../Text";
import { SearchSheet, type SearchSheetName } from "./SearchSheet";

/** A community with what the finder reads off it. */
export interface FinderEntry extends FinderPlace {
	card: CommunityCardV3;
}

const GUTTER = 16;
const GAP = 10;

export function Finder({
	entries,
	answered,
	topInset,
	bottomInset,
	onOpen,
}: {
	/** Every filmed community, best match first. */
	entries: readonly FinderEntry[];
	/**
	 * Which of them pass the conditions, as the server found (phase780); null
	 * until it answers or when it cannot be reached — then read here.
	 */
	answered: ReadonlySet<string> | null;
	/** Room for the search box that floats over the top. */
	topInset: number;
	bottomInset: number;
	/** A tile tapped: the whole result, and which of it. */
	onOpen: (result: readonly CommunityCardV3[], index: number) => void;
}) {
	const filters = useFinderStore((s) => s.filters);
	const tiles = useFinderStore((s) => s.tiles);
	const setFilters = useFinderStore((s) => s.setFilters);
	const clear = useFinderStore((s) => s.clear);
	const [sheet, setSheet] = useState<SearchSheetName | null>(null);

	const found = useMemo(
		() => foundAmong(entries, filters, "all", answered),
		[entries, filters, answered],
	);
	// Nothing passes: what misses one thing, rather than an empty page.
	const near = useMemo(
		() => (found.length === 0 ? nearPlaces(entries, filters) : []),
		[found.length, entries, filters],
	);
	const shown = found.length > 0 ? found : near;
	const cards = useMemo(() => shown.map((e) => e.card), [shown]);
	// A place of work alone narrows nothing, but it is something to clear.
	const narrowed = groupsOn(filters).length > 0 || filters.commute !== null;
	const more = searchMoreCount(filters);
	const big = tiles === "big";

	const slot = (name: SearchSheetName, words: string, set: boolean) => (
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
			<View>
				<ScrollView
					horizontal
					showsHorizontalScrollIndicator={false}
					contentContainerStyle={styles.slots}
				>
					{slot(
						"where",
						searchWhereWords(filters),
						filters.where.length > 0 || filters.commute !== null,
					)}
					{slot(
						"price",
						budgetWords(filters.budget, "Price", "–"),
						filters.budget !== null,
					)}
					{slot(
						"kinds",
						kindsWords(filters.kinds, "Home type"),
						filters.kinds.length > 0,
					)}
					{slot("more", more > 0 ? `More · ${more}` : "More", more > 0)}
					{narrowed && (
						<Pressable onPress={clear} hitSlop={10} accessibilityRole="button">
							<Text style={styles.clear}>Clear</Text>
						</Pressable>
					)}
				</ScrollView>
			</View>

			{found.length === 0 && (
				<Text style={styles.none}>
					{near.length > 0
						? "Nothing matches all of it. Close:"
						: "Nothing matches."}
				</Text>
			)}

			<FlatList
				// One across and two across are different lists to FlatList.
				key={tiles}
				style={styles.list}
				data={shown}
				keyExtractor={(e) => e.id}
				numColumns={big ? 1 : 2}
				{...(big ? {} : { columnWrapperStyle: styles.pair })}
				contentContainerStyle={[
					styles.grid,
					{ paddingBottom: bottomInset + 16 },
				]}
				renderItem={({ item, index }) => (
					<Tile
						entry={item}
						big={big}
						work={filters.commute?.to}
						onPress={() => onOpen(cards, index)}
					/>
				)}
			/>

			<SearchSheet
				sheet={sheet}
				places={entries}
				filters={filters}
				onChange={setFilters}
				onClose={() => setSheet(null)}
			/>
		</View>
	);
}

/**
 * A community on its photograph, with Saved's "Community" tag (phase774;
 * owner: 「Search 应该显示community tag similar to saved」). No school grade:
 * the owner took its letter off the tiles in phase744 (「结果preview去掉学校评
 * 级的字母」).
 */
function Tile({
	entry,
	big,
	work,
	onPress,
}: {
	entry: FinderEntry;
	big: boolean;
	work: WorkPlace | undefined;
	onPress: () => void;
}) {
	const { card } = entry;
	const lines = communityLines(card);
	const rush = work ? card.commute?.to[work]?.rush : undefined;
	const minutes = rush !== undefined ? `${rush} min` : undefined;
	return (
		<PhotoTile
			style={big ? styles.tileBig : styles.tile}
			// The small tile is the portrait card the site cuts; the large one
			// is the row's width, from the photograph itself.
			imageUrl={big ? card.heroUrl : coverCardUrl(card.heroUrl)}
			name={lines.name}
			{...(lines.price ? { price: lines.price } : {})}
			small={minutes ?? card.city}
			big={`${lines.where}${minutes ? ` · ${minutes} at rush hour` : ""}`}
			size={big ? "big" : "small"}
			corner={<PlaceTag word="Community" />}
			onPress={onPress}
			accessibilityLabel={[
				lines.name,
				lines.where,
				lines.price,
				minutes && `${minutes} at rush hour`,
				"Watch",
			]
				.filter(Boolean)
				.join(", ")}
		/>
	);
}

const styles = StyleSheet.create({
	fill: { ...StyleSheet.absoluteFill, backgroundColor: colors.surface },
	slots: {
		paddingHorizontal: GUTTER,
		paddingTop: 6,
		paddingBottom: 10,
		gap: 6,
		alignItems: "center",
	},
	slot: {
		flexDirection: "row",
		alignItems: "center",
		gap: 4,
		height: 36,
		paddingHorizontal: 10,
		borderRadius: 18,
		borderWidth: 1,
		borderColor: colors.border,
	},
	slotOn: { backgroundColor: colors.accent, borderColor: colors.accent },
	slotTxt: { ...textStyles.footnote, fontWeight: "500", color: colors.ink },
	slotTxtOn: { color: colors.surface, fontWeight: "600" },
	caret: { fontSize: 11, color: colors.ink2 },
	clear: {
		...textStyles.footnote,
		fontWeight: "600",
		color: colors.accent,
		paddingHorizontal: 4,
	},
	none: {
		...textStyles.footnote,
		fontSize: 14,
		color: colors.ink2,
		paddingHorizontal: GUTTER,
		paddingBottom: 8,
	},
	list: { flex: 1 },
	grid: { paddingHorizontal: GUTTER, rowGap: GAP },
	pair: { gap: GAP },
	tile: { flex: 1, maxWidth: "50%" },
	tileBig: { flex: 1 },
});
