import type { WorkPlace } from "@percho/shared/community-profile";
import {
	type FinderPlace,
	NO_FILTERS,
	findPlaces,
	nearPlaces,
} from "@percho/shared/finder";
/**
 * The Search tab's list (phase742): the conditions in one row, and the
 * communities that pass — many to a screen instead of one film at a time.
 *
 * Owner, 2026-12-07: 「用版本四」 (`/demos/community-filter-v2`), then 「可以」
 * to Search opening on this with the map behind a switch, and 「片子」 for what
 * a tile opens: the film, in a deck of the result that pages left and right.
 *
 * The slots are `FinderSlots`, on the map too since phase1600.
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
 *
 * Order: the caller's — the score's, best match first, once the buyer has
 * said or liked anything; the pool's own before that.
 *
 * Phase1602: a city or a metro area chosen in Where is the first tile, its own
 * card behind it (owner, 2026-12-31: 「整体要open to all」, and "A" off
 * `/demos/where-v1`). Most of the country has that card and nothing in it yet;
 * the list then says so, with the way to ask for one.
 */
import { useMemo, useState } from "react";
import { FlatList, StyleSheet, View } from "react-native";
import { coverCardUrl } from "../../lib/api/base";
import type { CommunityCardV3 } from "../../lib/feed/card-types";
import { KIND_WORD, communityLines } from "../../lib/place/lines";
import { foundAmong } from "../../lib/search/finder-answer";
import { stateName } from "../../lib/search/states";
import type { PlaceEntry, WherePlaces } from "../../lib/search/where-places";
import { useFinderStore } from "../../state/finder";
import { colors } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { PhotoTile, PlaceTag } from "../PlaceTile";
import { Text } from "../Text";
import { FinderSlots } from "./FinderSlots";
import { TourActions } from "./TourActions";

/** A community with what the finder reads off it. */
export interface FinderEntry extends FinderPlace {
	level?: undefined;
	card: CommunityCardV3;
}
/** What a list holds: communities, and the city or metro area Where names. */
export type FoundEntry = FinderEntry | PlaceEntry;

const GUTTER = 16;
const GAP = 10;

export function Finder({
	entries,
	where,
	answered,
	topInset,
	bottomInset,
	onOpen,
}: {
	/** Every metro area and city Where offers, then every filmed community, best match first. */
	entries: readonly FoundEntry[];
	where: WherePlaces;
	/**
	 * Which of them pass the conditions, as the server found (phase780); null
	 * until it answers or when it cannot be reached — then read here.
	 */
	answered: ReadonlySet<string> | null;
	/** Room for the search box that floats over the top. */
	topInset: number;
	bottomInset: number;
	/** A tile tapped: the whole result, and which of it. */
	onOpen: (result: readonly FoundEntry[], index: number) => void;
}) {
	const filters = useFinderStore((s) => s.filters);
	const tiles = useFinderStore((s) => s.tiles);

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
	/** The one place chosen, when nothing in it has a video tour. */
	const alone = useMemo(() => {
		if (filters.where.length === 0) return null;
		const there = findPlaces(entries, { ...NO_FILTERS, where: filters.where });
		return there.length === 1 && there[0]?.level ? there[0] : null;
	}, [entries, filters.where]);
	/** The place last asked about, by its key. */
	const [requested, setRequested] = useState<string | null>(null);
	const big = tiles === "big";

	return (
		<View style={[styles.fill, { paddingTop: topInset }]}>
			<FinderSlots places={entries} where={where} />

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
				renderItem={({ item, index }) =>
					item.level ? (
						<OwnTile
							entry={item}
							big={big}
							onPress={() => onOpen(shown, index)}
						/>
					) : (
						<Tile
							entry={item}
							big={big}
							work={filters.commute?.to}
							onPress={() => onOpen(shown, index)}
						/>
					)
				}
				ListFooterComponent={
					alone && found.length > 0 ? (
						<View style={styles.alone}>
							<Text style={styles.aloneTxt}>
								{`No community video tours in ${alone.name} yet.`}
							</Text>
							<TourActions
								query={`${alone.name}, ${stateName(alone.state)}`}
								city
								requested={requested === alone.key}
								onRequested={() => setRequested(alone.key)}
							/>
						</View>
					) : null
				}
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

/** A city or a metro area itself, on its photograph. */
function OwnTile({
	entry,
	big,
	onPress,
}: { entry: PlaceEntry; big: boolean; onPress: () => void }) {
	const { lines } = entry;
	const metro = entry.level === "area";
	const word = metro ? "Metro area" : KIND_WORD.area;
	const state = stateName(entry.state);
	return (
		<PhotoTile
			style={big ? styles.tileBig : styles.tile}
			{...(entry.imageUrl ? { imageUrl: entry.imageUrl } : {})}
			name={lines.name}
			{...(lines.price ? { price: lines.price } : {})}
			small={metro && lines.price ? "" : state}
			big={metro ? state : lines.where}
			size={big ? "big" : "small"}
			corner={<PlaceTag word={word} />}
			onPress={onPress}
			accessibilityLabel={[lines.name, word, state, lines.price]
				.filter(Boolean)
				.join(", ")}
		/>
	);
}

const styles = StyleSheet.create({
	fill: { ...StyleSheet.absoluteFill, backgroundColor: colors.surface },
	none: {
		...textStyles.footnote,
		fontSize: 14,
		color: colors.ink2,
		paddingHorizontal: GUTTER,
		paddingBottom: 8,
	},
	alone: { gap: 12, paddingTop: 20, paddingHorizontal: 24 },
	aloneTxt: {
		...textStyles.footnote,
		fontSize: 15,
		color: colors.ink2,
		textAlign: "center",
	},
	list: { flex: 1 },
	grid: { paddingHorizontal: GUTTER, rowGap: GAP },
	pair: { gap: GAP },
	tile: { flex: 1, maxWidth: "50%" },
	tileBig: { flex: 1 },
});
