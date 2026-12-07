/**
 * The Saved tab's flat views (phase386): the grid and the list. Both draw
 * `SavedTile`s (`lib/saved/shelves.ts`) and leave what a tap means — open, or
 * pick for a comparison — to the tab, so Select works the same in every view.
 */
import { fmlsNumberLabel } from "@percho/shared/fmls";
import {
	Image,
	Pressable,
	type StyleProp,
	StyleSheet,
	Text,
	View,
	type ViewStyle,
	useWindowDimensions,
} from "react-native";
import type { SavedTile } from "../../lib/saved/shelves";
import { colors, radii } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { PlaceTile } from "../PlaceTile";

export interface SavedViewProps {
	tiles: readonly SavedTile[];
	selecting: boolean;
	picked: readonly string[];
	/** The kind the first pick locked the selection to. */
	lockedKind: SavedTile["kind"] | null;
	onPress: (tile: SavedTile) => void;
}

/** What a tile is, said once on it: the flat views mix towns and what is in them. */
export const KIND_TAG: Record<SavedTile["kind"], string> = {
	area: "City",
	community: "Community",
	listing: "Home",
};

/**
 * What a save is, as a tag (phase404.25, owner: 「city和community可以变成tag
 * 之类的吗」) — the same pill in every view. On a photograph it takes the
 * light glass fill a chip over a picture always has.
 */
export function KindTag({
	kind,
	onPhoto = false,
	style,
}: {
	kind: SavedTile["kind"];
	onPhoto?: boolean;
	style?: StyleProp<ViewStyle>;
}) {
	return (
		<View style={[styles.tag, onPhoto && styles.tagOnPhoto, style]}>
			<Text style={styles.tagTxt}>{KIND_TAG[kind]}</Text>
		</View>
	);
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

/** Kind, name, where and what its page found — for a screen reader. */
function spoken(tile: SavedTile): string {
	return [KIND_TAG[tile.kind], tile.title, tile.sub, tile.fact]
		.filter(Boolean)
		.join(", ");
}

/**
 * Two across, the Search finder's tile (phase772): the cover, the name under
 * it, where it is and the price. The kind sits on the cover; the rest of what
 * its page found is the List view's.
 */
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
						title={t.title}
						line={t.where}
						{...(t.price ? { price: t.price } : {})}
						{...(foot ? { foot } : {})}
						corner={<KindTag kind={t.kind} onPhoto />}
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

/** One compact row a save: a thumbnail, the name, where, what its page found. */
export function SavedList(props: SavedViewProps) {
	return (
		<View style={styles.list}>
			{props.tiles.map((t, i) => {
				const { on, dim } = pickState(t, props);
				return (
					<Pressable
						key={t.id}
						style={[styles.row, i > 0 && styles.rowRule, dim && styles.dim]}
						disabled={dim}
						onPress={() => props.onPress(t)}
						accessibilityRole={props.selecting ? "checkbox" : "button"}
						accessibilityState={props.selecting ? { checked: on } : undefined}
						accessibilityLabel={spoken(t)}
					>
						{t.thumbUrl ? (
							<Image source={{ uri: t.thumbUrl }} style={styles.rowPh} />
						) : (
							<View style={styles.rowPh} />
						)}
						<View style={styles.rowBody}>
							<KindTag kind={t.kind} />
							<Text style={styles.rowTitle} numberOfLines={1}>
								{t.title}
							</Text>
							{!!t.sub && (
								<Text style={styles.rowSub} numberOfLines={1}>
									{t.sub}
								</Text>
							)}
							{!!t.fact && (
								<Text style={styles.rowFact} numberOfLines={2}>
									{t.fact}
								</Text>
							)}
							{!!fmlsNumberLabel(t.mlsNumber) && (
								<Text style={styles.rowSub} numberOfLines={1}>
									{fmlsNumberLabel(t.mlsNumber)}
								</Text>
							)}
						</View>
						{props.selecting ? (
							<View style={[styles.tick, on && styles.tickOn]}>
								{on && <Text style={styles.tickMark}>✓</Text>}
							</View>
						) : (
							<Text style={styles.chevron}>›</Text>
						)}
					</Pressable>
				);
			})}
		</View>
	);
}

const styles = StyleSheet.create({
	dim: { opacity: 0.34 },

	tag: {
		alignSelf: "flex-start",
		paddingHorizontal: 7,
		paddingVertical: 2,
		borderRadius: 999,
		backgroundColor: colors.surface2,
	},
	tagOnPhoto: { backgroundColor: colors.glass },
	tagTxt: { ...textStyles.caption, fontSize: 12, color: colors.ink2 },

	grid: {
		flexDirection: "row",
		flexWrap: "wrap",
		columnGap: GRID_GAP,
		rowGap: 14,
		paddingHorizontal: PAGE_PAD,
	},

	list: {
		marginHorizontal: PAGE_PAD,
		backgroundColor: colors.surface,
		borderRadius: radii.tile,
		borderWidth: 1,
		borderColor: colors.border,
		paddingHorizontal: 10,
	},
	row: {
		flexDirection: "row",
		alignItems: "center",
		gap: 12,
		paddingVertical: 10,
	},
	rowRule: {
		borderTopWidth: StyleSheet.hairlineWidth,
		borderTopColor: colors.border,
	},
	rowPh: {
		width: 60,
		height: 60,
		borderRadius: 10,
		backgroundColor: colors.surface2,
	},
	rowBody: { flex: 1, gap: 1 },
	rowTitle: { ...textStyles.headline, color: colors.ink },
	rowSub: { ...textStyles.note, color: colors.ink2 },
	rowFact: { ...textStyles.note, fontWeight: "600", color: colors.ink },
	chevron: { ...textStyles.title2, fontWeight: "400", color: colors.ink3 },

	tick: {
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
