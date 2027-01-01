import type { WorkPlace } from "@percho/shared/community-profile";
import type { FinderFilters } from "@percho/shared/finder";
import {
	type Found,
	askingRange,
	homesWords,
} from "@percho/shared/finder-homes";
/**
 * The Search tab's list (phase742): the communities with a home for sale that
 * fits the conditions — many to a screen instead of one film at a time.
 *
 * Owner, 2026-12-07: 「用版本四」 (`/demos/community-filter-v2`), then 「可以」
 * to Search opening on this with the map behind a switch, and 「片子」 for what
 * a tile opens: the film, in a deck of the result that pages left and right.
 *
 * The conditions are above it, over the map too (`FilterBar`).
 *
 * Phase1095 (owner, 2026-12-21, over `/demos/search-saved-v1`…`v3`): the words
 * are on the photographs (「搜索展示页面能不能更沉浸一点 文字占的有点多 或者说
 * 文字能放到卡片里吗」) — small tiles, two across, unless the buyer asks for
 * large ones (「就全部小图 然后给个大图选项」; a size chosen by the photograph's
 * own shape was drawn and turned down). With a place of work chosen a tile
 * says the rush-hour minutes to it.
 *
 * Phase1653 (`/demos/search-live-v2`; 「这版基本上可以了」, 「做」): the prices on
 * a tile are those asked there now, and its last line says how many homes of
 * how many fit. How many there are in all stands over the list, the button for
 * the size of the pictures beside it; it was in the search box until then.
 *
 * Order: the caller's — the score's, best match first, once the buyer has
 * said or liked anything; the pool's own before that.
 *
 * Phase1602: a city or a metro area chosen in the box is the first tile, its
 * own card behind it (owner, 2026-12-31: 「整体要open to all」, and "A" off
 * `/demos/where-v1`). Most of the country has that card and nothing in it yet;
 * the list then says so, with the way to ask for one.
 */
import { useState } from "react";
import {
	ActivityIndicator,
	FlatList,
	Pressable,
	StyleSheet,
	View,
} from "react-native";
import { coverCardUrl } from "../../lib/api/base";
import type { CommunityCardV3 } from "../../lib/feed/card-types";
import { KIND_WORD, communityLines, rangeShort } from "../../lib/place/lines";
import { stateName } from "../../lib/search/states";
import type { NamedPlace, PlaceEntry } from "../../lib/search/where-places";
import { useFinderStore } from "../../state/finder";
import { colors } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { PhotoTile, PlaceTag } from "../PlaceTile";
import { Text } from "../Text";
import { TileSizeButton } from "./TileSizeButton";
import { TourActions } from "./TourActions";

/** A community with what the finder reads off it. */
export interface FinderEntry extends NamedPlace {
	level?: undefined;
	card: CommunityCardV3;
}
/** What a list holds: communities, and the city or metro area Where names. */
export type FoundEntry = FinderEntry | PlaceEntry;

const GUTTER = 16;
const GAP = 10;

const counted = (n: number, one: string, more: string) =>
	`${n.toLocaleString("en-US")} ${n === 1 ? one : more}`;

export function Finder({
	found,
	filters,
	counts,
	failed,
	onRetry,
	topInset,
	bottomInset,
	onOpen,
}: {
	/** What the conditions leave; null while that is not known yet. */
	found: readonly Found<FoundEntry>[] | null;
	filters: FinderFilters;
	/** The homes are in: until then the tiles are drawn without their figures. */
	counts: boolean;
	/** They could not be read. */
	failed: boolean;
	onRetry: () => void;
	/** Room for the search box that floats over the top. */
	topInset: number;
	bottomInset: number;
	/** A tile tapped: the whole result, and which of it. */
	onOpen: (result: readonly FoundEntry[], index: number) => void;
}) {
	const tiles = useFinderStore((s) => s.tiles);
	const setTiles = useFinderStore((s) => s.setTiles);
	/** The place last asked about, by its key. */
	const [requested, setRequested] = useState<string | null>(null);

	const shown = found ?? [];
	const big = tiles === "big";
	const communities = shown.filter((f) => !f.place.level).length;
	const homes = shown.reduce((n, f) => n + f.fit.length, 0);
	/** The one place chosen, when nothing in it has a video tour. */
	const [first] = shown;
	const alone =
		shown.length === 1 && first?.place.level && filters.where.length === 1
			? first.place
			: null;
	const open = (index: number) =>
		onOpen(
			shown.map((f) => f.place),
			index,
		);

	return (
		<View style={[styles.fill, { paddingTop: topInset }]}>
			<View style={styles.sum}>
				<Text style={styles.sumTxt} numberOfLines={1}>
					{counts && communities > 0
						? `${counted(communities, "community", "communities")} · ${counted(homes, "home", "homes")}`
						: ""}
				</Text>
				{shown.length > 0 && (
					<TileSizeButton
						tiles={tiles}
						onPress={() => setTiles(big ? "small" : "big")}
					/>
				)}
			</View>

			{found === null &&
				(failed ? (
					<View style={styles.state}>
						<Text style={styles.none}>The homes for sale didn’t load.</Text>
						<Pressable
							onPress={onRetry}
							style={styles.retry}
							accessibilityRole="button"
						>
							<Text style={styles.retryTxt}>Try again</Text>
						</Pressable>
					</View>
				) : (
					<ActivityIndicator style={styles.wait} color={colors.ink2} />
				))}
			{found?.length === 0 && (
				<Text style={styles.none}>
					No home for sale fits all of it. Take one off above.
				</Text>
			)}

			<FlatList
				// One across and two across are different lists to FlatList.
				key={tiles}
				style={styles.list}
				data={shown}
				keyExtractor={(f) => f.place.id}
				numColumns={big ? 1 : 2}
				{...(big ? {} : { columnWrapperStyle: styles.pair })}
				contentContainerStyle={[
					styles.grid,
					{ paddingBottom: bottomInset + 16 },
				]}
				renderItem={({ item: { place, homes: here, fit }, index }) =>
					place.level ? (
						<OwnTile entry={place} big={big} onPress={() => open(index)} />
					) : (
						<Tile
							entry={place}
							asking={askingRange(here)}
							{...(counts
								? { foot: homesWords({ homes: here, fit }, filters) }
								: {})}
							big={big}
							work={filters.commute?.to}
							onPress={() => open(index)}
						/>
					)
				}
				ListFooterComponent={
					alone ? (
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
	asking,
	foot,
	big,
	work,
	onPress,
}: {
	entry: FinderEntry;
	/** From the cheapest home for sale there to the dearest. */
	asking: { lo: number; hi: number } | null;
	/** "3 of 12 homes fit". */
	foot?: string;
	big: boolean;
	work: WorkPlace | undefined;
	onPress: () => void;
}) {
	const { card } = entry;
	const lines = communityLines(card);
	const price = asking ? rangeShort(asking) : undefined;
	const rush = work ? card.commute?.to[work]?.rush : undefined;
	const minutes = rush !== undefined ? `${rush} min` : undefined;
	return (
		<PhotoTile
			style={big ? styles.tileBig : styles.tile}
			// The small tile is the portrait card the site cuts; the large one
			// is the row's width, from the photograph itself.
			imageUrl={big ? card.heroUrl : coverCardUrl(card.heroUrl)}
			name={lines.name}
			{...(price ? { price } : {})}
			small={minutes ?? card.city}
			big={`${lines.where}${minutes ? ` · ${minutes} at rush hour` : ""}`}
			{...(foot ? { foot } : {})}
			size={big ? "big" : "small"}
			corner={<PlaceTag word="Community" />}
			onPress={onPress}
			accessibilityLabel={[
				lines.name,
				lines.where,
				price,
				foot,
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
	sum: {
		flexDirection: "row",
		alignItems: "center",
		height: 40,
		paddingHorizontal: GUTTER,
	},
	sumTxt: {
		...textStyles.footnote,
		fontSize: 14,
		flex: 1,
		color: colors.ink2,
	},
	none: {
		...textStyles.footnote,
		fontSize: 15,
		color: colors.ink2,
		textAlign: "center",
		paddingHorizontal: GUTTER,
		paddingVertical: 24,
	},
	wait: { paddingVertical: 40 },
	state: { alignItems: "center" },
	retry: {
		height: 44,
		borderRadius: 22,
		paddingHorizontal: 22,
		justifyContent: "center",
		backgroundColor: colors.accent,
	},
	retryTxt: { ...textStyles.headline, fontSize: 16, color: colors.surface },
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
