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
 * Since phase1095 a community and a city are Search's small tile, the words
 * on the photograph — I told the owner on `/demos/search-saved-v1` that
 * Saved's grid would change with Search's, so the two write a place alike
 * (phase961, 「saved list 和grid保持文字一致格式」). A home keeps the tile
 * with its words under the photograph: its FMLS number goes with it.
 */
import { fmlsNumberLabel } from "@percho/shared/fmls";
import { StyleSheet, View, useWindowDimensions } from "react-native";
import { KIND_WORD, figuresLine, tileLines } from "../../lib/place/lines";
import type { SavedTile } from "../../lib/saved/shelves";
import { PhotoTile, PlaceTag, PlaceTile } from "../PlaceTile";

export interface SavedViewProps {
	tiles: readonly SavedTile[];
	selecting: boolean;
	picked: readonly string[];
	/** The kind the first pick locked the selection to. */
	lockedKind: SavedTile["kind"] | null;
	/** Tiles kept on the page with their heart off (`lib/saved/lifted.ts`). */
	unsaved: ReadonlySet<string>;
	/** Tiles that open no comparison: a city with no page of its own. */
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
		dim:
			p.selecting &&
			((p.lockedKind !== null && p.lockedKind !== tile.kind) ||
				p.unsaved.has(tile.id) ||
				p.unpickable.has(tile.id)),
	};
}

/** Kind, name, where and figures — for a screen reader. */
function spoken(tile: SavedTile): string {
	return [
		KIND_WORD[tile.kind],
		tile.lines.name,
		tile.lines.where,
		figuresLine(tile.lines),
	]
		.filter(Boolean)
		.join(", ");
}

/** Two across, the Search finder's tile (phase772), with the kind's tag. */
export function SavedGrid(props: SavedViewProps) {
	const { width } = useWindowDimensions();
	const tileW = Math.floor((width - PAGE_PAD * 2 - GRID_GAP) / 2);
	return (
		<View style={styles.grid}>
			{props.tiles.map((t) => {
				const { on, dim } = pickState(t, props);
				const foot = fmlsNumberLabel(t.mlsNumber);
				const corner = <PlaceTag word={KIND_WORD[t.kind]} />;
				const pick = props.selecting
					? { picked: on }
					: {
							heart: {
								saved: !props.unsaved.has(t.id),
								onPress: () => props.onHeart(t),
							},
						};
				if (t.kind !== "listing") {
					return (
						<PhotoTile
							key={t.id}
							style={{ width: tileW }}
							{...(t.thumbUrl ? { imageUrl: t.thumbUrl } : {})}
							name={t.lines.name}
							{...(t.lines.price ? { price: t.lines.price } : {})}
							// "Suwanee, GA" → "Suwanee"; a city's county, "Gwinnett County".
							small={t.lines.where.split(",")[0] ?? ""}
							big={t.lines.where}
							size="small"
							corner={corner}
							{...pick}
							dim={dim}
							onPress={() => props.onPress(t)}
							accessibilityLabel={spoken(t)}
						/>
					);
				}
				return (
					<PlaceTile
						key={t.id}
						style={{ width: tileW }}
						{...(t.thumbUrl ? { imageUrl: t.thumbUrl } : {})}
						lines={tileLines(t.lines, t.kind)}
						{...(foot ? { foot } : {})}
						corner={<PlaceTag word={KIND_WORD[t.kind]} />}
						{...(props.selecting
							? { picked: on }
							: {
									heart: {
										saved: !props.unsaved.has(t.id),
										onPress: () => props.onHeart(t),
									},
								})}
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
