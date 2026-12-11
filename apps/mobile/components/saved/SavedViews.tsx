/**
 * The Saved tab's flat views (phase386): the grid and the list. Both draw
 * `SavedTile`s (`lib/saved/shelves.ts`) and leave what a tap means — open, or
 * pick for a comparison — to the tab, so Select works the same in every view.
 *
 * Both write a save in the three lines of `lib/place/lines.ts` (phase958),
 * the same words in both (phase961, owner: 「saved list 和grid保持文字一致格
 * 式」): the grid as `PlaceTile`, the list as `PlaceRow` with the grid's 4:3
 * photograph beside the lines — the kind a word tag on the photograph in both.
 */
import { fmlsNumberLabel } from "@percho/shared/fmls";
import { StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { KIND_WORD, figuresLine, tileLines } from "../../lib/place/lines";
import type { SavedTile } from "../../lib/saved/shelves";
import { colors } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { PlaceRow } from "../PlaceRow";
import { PlaceTag, PlaceTile } from "../PlaceTile";

export interface SavedViewProps {
	tiles: readonly SavedTile[];
	selecting: boolean;
	picked: readonly string[];
	/** The kind the first pick locked the selection to. */
	lockedKind: SavedTile["kind"] | null;
	onPress: (tile: SavedTile) => void;
}

const PAGE_PAD = 20;
const GRID_GAP = 10;

/** The state a tile is drawn in while selecting. */
function pickState(tile: SavedTile, p: SavedViewProps) {
	return {
		on: p.picked.includes(tile.id),
		dim: p.selecting && p.lockedKind !== null && p.lockedKind !== tile.kind,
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
				return (
					<PlaceTile
						key={t.id}
						style={{ width: tileW }}
						{...(t.thumbUrl ? { imageUrl: t.thumbUrl } : {})}
						lines={tileLines(t.lines, t.kind)}
						{...(foot ? { foot } : {})}
						corner={<PlaceTag word={KIND_WORD[t.kind]} />}
						{...(props.selecting ? { picked: on } : {})}
						dim={dim}
						onPress={() => props.onPress(t)}
						accessibilityLabel={spoken(t)}
					/>
				);
			})}
		</View>
	);
}

/** One row a save: the grid's tile on its side — photograph and tag, then the same lines. */
export function SavedList(props: SavedViewProps) {
	return (
		<View style={styles.list}>
			{props.tiles.map((t, i) => {
				const { on, dim } = pickState(t, props);
				const foot = fmlsNumberLabel(t.mlsNumber);
				return (
					<PlaceRow
						key={t.id}
						{...(t.thumbUrl ? { imageUrl: t.thumbUrl } : {})}
						lines={tileLines(t.lines, t.kind)}
						corner={<PlaceTag word={KIND_WORD[t.kind]} />}
						{...(foot ? { foot } : {})}
						rule={i > 0}
						dim={dim}
						onPress={() => props.onPress(t)}
						accessibilityRole={props.selecting ? "checkbox" : "button"}
						{...(props.selecting
							? { accessibilityState: { checked: on } }
							: {})}
						{...(props.selecting
							? {
									right: (
										<View style={[styles.tick, on && styles.tickOn]}>
											{on && <Text style={styles.tickMark}>✓</Text>}
										</View>
									),
								}
							: {})}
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

	list: { marginHorizontal: PAGE_PAD },

	tick: {
		alignSelf: "center",
		width: 24,
		height: 24,
		borderRadius: 12,
		borderWidth: 1.5,
		borderColor: colors.border,
		alignItems: "center",
		justifyContent: "center",
	},
	tickOn: { backgroundColor: colors.accent, borderColor: colors.accent },
	tickMark: { ...textStyles.caption, color: colors.surface },
});
