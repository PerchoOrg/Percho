import {
	type FinderPlace,
	groupsOn,
	kindsWords,
	moreCount,
	nearPlaces,
	priceWords,
	whereWords,
} from "@percho/shared/finder";
/**
 * The Search tab's list (phase742): the conditions in one line, and the
 * communities that pass, two across — six to a screen instead of one film at
 * a time.
 *
 * Owner, 2026-12-07: 「用版本四」 (`/demos/community-filter-v2`), then 「可以」
 * to Search opening on this with the map behind a switch, and 「片子」 for what
 * a tile opens: the film, in a deck of the result that pages left and right.
 *
 * The slots are outlined buttons (phase745): they were bare words with a
 * caret, and shown both on `/demos/search-switch-v1` the owner took "2", the
 * row Zillow and Redfin have — a thing that looks pressable. One colour
 * still: a slot with something chosen fills green.
 *
 * A second row, nine kinds as underlined words, stood under the slots until
 * phase1083 (owner, 2026-12-20: 「全部按照推荐的做」, on
 * `/demos/app-subtraction-v1`). Seven said what Home and More already offer;
 * big lots, the one that did not, is More's "Lot size" and counts in its
 * slot like any other.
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
	Text,
	View,
} from "react-native";
import type { CommunityCardV3 } from "../../lib/feed/card-types";
import { communityLines, figuresLine, tileLines } from "../../lib/place/lines";
import { foundAmong } from "../../lib/search/finder-answer";
import { LOTS_KIND, useFinderStore } from "../../state/finder";
import { colors } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { PlaceTag, PlaceTile } from "../PlaceTile";
import { FinderSheet, type FinderSheetName } from "./FinderSheet";

/** A community with what the finder reads off it. */
export interface FinderEntry extends FinderPlace {
	card: CommunityCardV3;
}

const GUTTER = 16;
const GAP = 10;

export function Finder({
	entries,
	answered,
	ordered,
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
	/** Whether that order is the buyer's own — said under the count. */
	ordered: boolean;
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
	// More's lot size is held as the kind (`state/finder.ts`): one more set.
	const more = moreCount(filters) + (kind === LOTS_KIND ? 1 : 0);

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
			<View>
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
				onChange={setFilters}
				onKind={setKind}
				onClose={() => setSheet(null)}
			/>
		</View>
	);
}

/**
 * A community: its cover and the three lines of `lib/place/lines.ts`
 * (phase958) — the shared `PlaceTile`, which the Saved tab's grid draws too
 * (phase772), with Saved's "Community" tag on the cover (phase774, owner:
 * 「Search 应该显示community tag similar to saved」). No school grade: the
 * owner took its letter off in phase744 (2026-12-07: 「结果preview去掉学校评
 * 级的字母」), which `tileLines` keeps for every tile.
 */
function Tile({
	entry,
	onPress,
}: {
	entry: FinderEntry;
	onPress: () => void;
}) {
	const { card } = entry;
	const lines = tileLines(communityLines(card), "community");
	return (
		<PlaceTile
			style={styles.tile}
			imageUrl={card.heroUrl}
			lines={lines}
			corner={<PlaceTag word="Community" />}
			onPress={onPress}
			accessibilityLabel={`${lines.name}, ${lines.where}, ${figuresLine(lines)}. Watch`}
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
