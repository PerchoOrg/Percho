/**
 * The Saved tab's view (phase386): the grid. It draws `SavedTile`s
 * (`lib/saved/shelves.ts`) and leaves what a tap means — open, or pick for a
 * comparison — to the tab.
 *
 * A save is written in the three lines of `lib/place/lines.ts` (phase958), as
 * a `PlaceTile` with the kind a word tag on the photograph. A list of rows
 * saying the same words stood beside it until phase1083.
 *
 * Each tile carries its save's heart (phase1083): a tap takes the save off
 * and the tile stays, faded, for a second tap to put it back. While picking
 * for a comparison the tick has that corner, and a tile whose heart is off
 * cannot be picked.
 *
 * Since phase1095 every save is Search's small tile, the words on the
 * photograph — I told the owner on `/demos/search-saved-v1` that Saved's grid
 * would change with Search's, so the two write a place alike (phase961,
 * 「saved list 和grid保持文字一致格式」). A home kept the older tile for its
 * FMLS number until phase1096 (owner, 2026-12-21: 「homes也得是同样的卡片格式
 * saved里看到一个home和其他卡片不一样」): the number is the photo's last line.
 *
 * Large, one across and wide, where the buyer asked for large pictures, here
 * or in Search (phase1624; owner, 2026-12-31: 「要用那种横屏那种 一行只有一个
 * 卡片的那种形式」).
 */
import { fmlsNumberLabel } from "@percho/shared/fmls";
import { StyleSheet, View, useWindowDimensions } from "react-native";
import { coverCardUrl } from "../../lib/api/base";
import { KIND_WORD, figuresLine, tileLines } from "../../lib/place/lines";
import { pickKindOf } from "../../lib/saved/pick";
import type { SavedTile } from "../../lib/saved/shelves";
import type { TileSize } from "../../state/finder";
import { PhotoTile, PlaceTag } from "../PlaceTile";

export interface SavedViewProps {
	tiles: readonly SavedTile[];
	/** Small, two across, or big, one across. */
	size: TileSize;
	selecting: boolean;
	picked: readonly string[];
	/** Tiles kept on the page with their heart off (`lib/saved/lifted.ts`). */
	unsaved: ReadonlySet<string>;
	/**
	 * Tiles a tap cannot pick: a city with no page of its own, and what is not
	 * of the kind picked first.
	 */
	unpickable: ReadonlySet<string>;
	onPress: (tile: SavedTile) => void;
	/** The tile's heart: off if it is saved, back on if it is not. */
	onHeart: (tile: SavedTile) => void;
}

const PAGE_PAD = 20;
const GRID_GAP = 10;

/** The state a tile is drawn in while selecting. */
function pickState(tile: SavedTile, p: SavedViewProps) {
	return {
		on: p.picked.includes(tile.id),
		dim: p.selecting && (p.unsaved.has(tile.id) || p.unpickable.has(tile.id)),
	};
}

/** A metro area is saved as a city is, and says which it is, as its card does. */
const kindWord = (tile: SavedTile) =>
	pickKindOf(tile) === "metro" ? "Metro area" : KIND_WORD[tile.kind];

/** Kind, name, where and figures — for a screen reader. */
function spoken(tile: SavedTile): string {
	return [
		kindWord(tile),
		tile.lines.name,
		tile.lines.where,
		figuresLine(tile.lines),
	]
		.filter(Boolean)
		.join(", ");
}

/** The Search finder's tile (phase772), with the kind's tag. */
export function SavedGrid(props: SavedViewProps) {
	const { width } = useWindowDimensions();
	const big = props.size === "big";
	const row = width - PAGE_PAD * 2;
	const tileW = big ? row : Math.floor((row - GRID_GAP) / 2);
	return (
		<View style={styles.grid}>
			{props.tiles.map((t) => {
				const { on, dim } = pickState(t, props);
				const foot = fmlsNumberLabel(t.mlsNumber);
				const corner = <PlaceTag word={kindWord(t)} />;
				const pick = props.selecting
					? { picked: on }
					: {
							heart: {
								saved: !props.unsaved.has(t.id),
								onPress: () => props.onHeart(t),
							},
						};
				const lines = tileLines(t.lines, t.kind);
				return (
					<PhotoTile
						key={t.id}
						style={{ width: tileW }}
						// Large: the row's width, from the photograph itself, as Search's.
						{...(t.thumbUrl
							? { imageUrl: big ? t.thumbUrl : coverCardUrl(t.thumbUrl) }
							: {})}
						name={t.lines.name}
						{...(t.lines.price ? { price: t.lines.price } : {})}
						// A home: its beds and baths. A place: "Suwanee, GA" → "Suwanee";
						// a city's county, "Gwinnett County".
						small={
							t.kind === "listing"
								? lines.figures.join(" · ")
								: (t.lines.where.split(",")[0] ?? "")
						}
						big={
							t.kind === "listing"
								? [t.lines.where, ...lines.figures].join(" · ")
								: t.lines.where
						}
						{...(foot ? { foot } : {})}
						size={props.size}
						corner={corner}
						{...pick}
						dim={dim}
						onPress={() => props.onPress(t)}
						accessibilityLabel={spoken(t)}
					/>
				);
			})}
		</View>
	);
}

const styles = StyleSheet.create({
	grid: {
		flexDirection: "row",
		flexWrap: "wrap",
		columnGap: GRID_GAP,
		rowGap: 16,
		paddingHorizontal: PAGE_PAD,
	},
});
