/**
 * The saves on the Search tab's map: where they are, relative to each other —
 * the one thing the Saved tab's shelves, grid and list cannot show.
 *
 * This was the Saved tab's own Map view (phase386), a second map in a box. It
 * moved here in phase502 (owner: 「saved里的map view其实可以移到search tab里
 * 可以一边看地图 一边在下面看到preview 再点开」): the Search map draws a mark per
 * save, and a rail of the same saves sits along its foot.
 *
 * The RAIL is how a save is opened; swiping it flies the map to that save,
 * and tapping a mark brings its card up. Opening never depends on a tap
 * landing on a small marker — `(tabs)/search.tsx` records how unreliable
 * that is.
 *
 * A save with no point (a community read from an API older than phase386)
 * keeps its card and simply has no mark.
 */
import { fmlsNumberLabel } from "@percho/shared/fmls";
import { useEffect, useRef } from "react";
import {
	Image,
	type NativeScrollEvent,
	type NativeSyntheticEvent,
	Pressable,
	ScrollView,
	StyleSheet,
	Text,
	View,
} from "react-native";
import { type LatLng, Marker } from "react-native-maps";
import type { SavedTile } from "../../lib/saved/shelves";
import { colors, radii } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { KIND_TAG, KindTag } from "./SavedViews";

const CARD_W = 248;
const CARD_GAP = 10;
const RAIL_PAD = 16;

export const savedCoord = (t: SavedTile): LatLng | null =>
	t.center ? { latitude: t.center.lat, longitude: t.center.lng } : null;

/** One save's mark: its photograph in a ring, larger while its card is up. */
export function SavedMark({
	tile,
	coordinate,
	active,
	onPress,
}: {
	tile: SavedTile;
	coordinate: LatLng;
	active: boolean;
	onPress: () => void;
}) {
	return (
		<Marker
			coordinate={coordinate}
			anchor={{ x: 0.5, y: 0.5 }}
			// The save the rail is on is drawn over its neighbours.
			zIndex={active ? 2 : 1}
			onPress={onPress}
		>
			<View style={styles.markPad} accessibilityLabel={tile.title}>
				<View style={[styles.mark, active && styles.markOn]}>
					{tile.thumbUrl ? (
						<Image source={{ uri: tile.thumbUrl }} style={styles.markPhoto} />
					) : (
						<Text style={styles.markInitial}>
							{tile.title.trim().charAt(0).toUpperCase()}
						</Text>
					)}
				</View>
			</View>
		</Marker>
	);
}

/** The saves as cards along the foot of the map. */
export function SavedRail({
	tiles,
	active,
	onActive,
	onOpen,
}: {
	tiles: readonly SavedTile[];
	/** The save whose card is up — set by a swipe here or by a mark tap. */
	active: string | null;
	/** The rail settled on another save. */
	onActive: (tile: SavedTile) => void;
	onOpen: (tile: SavedTile) => void;
}) {
	const railRef = useRef<ScrollView>(null);
	/** Where the rail last settled, so a swipe is not answered with a scroll. */
	const settled = useRef<string | null>(tiles[0]?.id ?? null);

	// A mark tap changes `active` from outside: bring that card up.
	useEffect(() => {
		if (!active || active === settled.current) return;
		const i = tiles.findIndex((t) => t.id === active);
		if (i < 0) return;
		settled.current = active;
		railRef.current?.scrollTo({ x: i * (CARD_W + CARD_GAP), animated: true });
	}, [active, tiles]);

	const onRailSettled = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
		const i = Math.round(e.nativeEvent.contentOffset.x / (CARD_W + CARD_GAP));
		const tile = tiles[Math.max(0, Math.min(tiles.length - 1, i))];
		if (!tile || tile.id === settled.current) return;
		settled.current = tile.id;
		onActive(tile);
	};

	return (
		<ScrollView
			ref={railRef}
			horizontal
			showsHorizontalScrollIndicator={false}
			snapToInterval={CARD_W + CARD_GAP}
			decelerationRate="fast"
			onMomentumScrollEnd={onRailSettled}
			contentContainerStyle={styles.rail}
			style={styles.railBox}
		>
			{tiles.map((t) => (
				<Pressable
					key={t.id}
					style={[styles.card, t.id === active && styles.cardActive]}
					onPress={() => onOpen(t)}
					accessibilityRole="button"
					accessibilityLabel={`${KIND_TAG[t.kind]}, ${t.title}`}
				>
					{t.thumbUrl ? (
						<Image source={{ uri: t.thumbUrl }} style={styles.cardPh} />
					) : (
						<View style={styles.cardPh} />
					)}
					<View style={styles.cardBody}>
						<KindTag kind={t.kind} />
						<Text style={styles.cardTitle} numberOfLines={1}>
							{t.title}
						</Text>
						{!!t.sub && (
							<Text style={styles.cardSub} numberOfLines={1}>
								{t.sub}
							</Text>
						)}
						{!!t.fact && (
							<Text style={styles.cardFact} numberOfLines={2}>
								{t.fact}
							</Text>
						)}
						{!!fmlsNumberLabel(t.mlsNumber) && (
							<Text style={styles.cardSub} numberOfLines={1}>
								{fmlsNumberLabel(t.mlsNumber)}
							</Text>
						)}
					</View>
					<Text style={styles.cardChevron}>›</Text>
				</Pressable>
			))}
		</ScrollView>
	);
}

const MARK = 38;

const styles = StyleSheet.create({
	// Finger-sized and transparent around the mark.
	markPad: {
		width: MARK + 12,
		height: MARK + 12,
		alignItems: "center",
		justifyContent: "center",
	},
	mark: {
		width: MARK - 8,
		height: MARK - 8,
		borderRadius: MARK / 2,
		backgroundColor: colors.surface2,
		borderWidth: 2,
		borderColor: colors.surface,
		overflow: "hidden",
		alignItems: "center",
		justifyContent: "center",
	},
	markOn: {
		width: MARK,
		height: MARK,
		borderWidth: 3,
		borderColor: colors.ink,
	},
	markPhoto: { width: "100%", height: "100%" },
	markInitial: { ...textStyles.headline, color: colors.ink2 },

	railBox: { flexGrow: 0 },
	rail: { gap: CARD_GAP, paddingHorizontal: RAIL_PAD },
	card: {
		width: CARD_W,
		flexDirection: "row",
		alignItems: "center",
		gap: 10,
		padding: 8,
		backgroundColor: colors.surface,
		borderRadius: radii.tile,
		borderWidth: 1,
		borderColor: colors.border,
		shadowColor: "#000",
		shadowOpacity: 0.1,
		shadowRadius: 10,
		shadowOffset: { width: 0, height: 2 },
	},
	cardActive: { borderColor: colors.ink },
	cardPh: {
		width: 64,
		height: 64,
		borderRadius: 10,
		backgroundColor: colors.surface2,
	},
	cardBody: { flex: 1, gap: 1 },
	cardTitle: { ...textStyles.headline, color: colors.ink },
	cardSub: { ...textStyles.note, color: colors.ink2 },
	cardFact: { ...textStyles.note, fontWeight: "600", color: colors.ink },
	cardChevron: { ...textStyles.headline, color: colors.ink3 },
});
