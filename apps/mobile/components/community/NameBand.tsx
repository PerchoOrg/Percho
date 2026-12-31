/**
 * A place's name on its page's band (phase1111) — the community page's and the
 * city page's, which each drew their own until then.
 *
 *     Waterside                                    the name, alone on its line
 *     Peachtree Corners, GA     [7 homes for sale ›]
 *
 * A mark of the place's own stands right after the city, on its line (`mark`,
 * phase1246: a 55+ community's "55+" — `AgeMark`).
 *
 * The name shared one row with the city and Map, on one baseline (owner's
 * notes, 2026-09-05), and a name got what was left of the row: a word wider
 * than that was cut in two, "Watersid / e" (owner, 2026-12-21: 「重新设计这一
 * 块 同一个名字尽量不换行」). He then took C on `/demos/place-name-band-v2`:
 * the way into the place's deck in the band where Map was, and Map on the
 * film (`TourHero`'s `map`); the look and words on v3.
 *
 * The name is set by `bandNameFit`, from its width measured off screen at its
 * own size. Until that is known it is drawn as before, its own size on up to
 * two lines. The button (`deck`) sits at the right of the place's line, and
 * drops a line, still at the right, when the two do not fit beside each other.
 *
 * A community's Directions (`go`, phase1605) is a disc just before the button,
 * and drops with it; it stands there alone where there is no deck.
 *
 * The place is the way up (phase1609; owner, 2026-12-31, off
 * `/demos/places-lead-up-v1`: 「都会区换掉县名」): "Suwanee, GA ›" opens a
 * community's city, "Greater Atlanta ›" a city's metro area, in white where it
 * opens and in the band's grey where there is no page above.
 */
import { type ReactNode, useState } from "react";
import {
	type LayoutChangeEvent,
	Pressable,
	StyleSheet,
	View,
	useWindowDimensions,
} from "react-native";
import {
	type Destination,
	directionsLabel,
	openDirections,
} from "../../lib/directions";
import { bandNameFit } from "../../lib/place/band-name";
import { colors } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { DirectionsDisc } from "../DirectionsDisc";
import { Text } from "../Text";

/** The band's own padding at the sides; the line is the screen less both. */
const SIDE = 18;

export function NameBand({
	name,
	place,
	onPlace,
	mark,
	deck,
	go,
	onLayout,
}: {
	name: string;
	/** "Suwanee, GA" under a community's name; "Greater Atlanta" a city's, or its county. */
	place?: string;
	/** Opens that place, when it has a page. */
	onPlace?: () => void;
	/** What stands right after the place, on its line (`AgeMark`). */
	mark?: ReactNode;
	/** The way into the place's deck (`PlaceDeckLink`), when it has one. */
	deck?: ReactNode;
	/** Where Directions takes a buyer, when the place has somewhere to be driven to. */
	go?: Destination;
	/** Where the band ends, for the page's status bar on Android (`useStatusBacking`). */
	onLayout?: (e: LayoutChangeEvent) => void;
}) {
	const { width } = useWindowDimensions();
	const [measured, setMeasured] = useState<{
		name: string;
		width: number;
	} | null>(null);
	const fit =
		measured?.name === name
			? bandNameFit(measured.width, width - 2 * SIDE)
			: null;
	return (
		<View style={styles.band} onLayout={onLayout}>
			{/* The name on one line at its own size, never seen or read. */}
			<View
				style={styles.measure}
				pointerEvents="none"
				accessibilityElementsHidden
				importantForAccessibility="no-hide-descendants"
			>
				<Text
					style={styles.name}
					numberOfLines={1}
					onTextLayout={(e) => {
						const line = e.nativeEvent.lines[0];
						if (!line) return;
						// The same answer again is no reason to draw again.
						setMeasured((m) =>
							m?.name === name && m.width === line.width
								? m
								: { name, width: line.width },
						);
					}}
				>
					{name}
				</Text>
			</View>
			<Text
				style={[styles.name, fit && { fontSize: fit.size }]}
				numberOfLines={fit && !fit.wrap ? 1 : 2}
				accessibilityRole="header"
			>
				{name}
			</Text>
			{(!!place || !!deck || !!go) && (
				<View style={styles.line}>
					{!!place && (
						<View style={styles.placed}>
							{onPlace ? (
								<Pressable
									onPress={onPlace}
									hitSlop={{ top: 12, bottom: 12, left: SIDE, right: 8 }}
									style={({ pressed }) => pressed && styles.pressed}
									accessibilityRole="button"
									accessibilityLabel={place}
								>
									<Text style={[styles.place, styles.placeLink]}>
										{place} ›
									</Text>
								</Pressable>
							) : (
								<Text style={styles.place}>{place}</Text>
							)}
							{mark}
						</View>
					)}
					{go ? (
						<View style={styles.right}>
							<Pressable
								onPress={() => openDirections(go)}
								hitSlop={{ top: 10, bottom: 10, left: 12, right: 4 }}
								style={({ pressed }) => pressed && styles.pressed}
								accessibilityRole="button"
								accessibilityLabel={directionsLabel(go)}
							>
								<DirectionsDisc on="band" />
							</Pressable>
							{deck}
						</View>
					) : (
						deck
					)}
				</View>
			)}
		</View>
	);
}

const styles = StyleSheet.create({
	/**
	 * The film, then a block of the green with the name in white, then the
	 * page (phase492). Bled to the screen's edges out of the page body's
	 * padding, 18 and 20 on both pages.
	 */
	band: {
		marginHorizontal: -SIDE,
		marginTop: -20,
		paddingHorizontal: SIDE,
		paddingTop: 16,
		paddingBottom: 15,
		backgroundColor: colors.band,
	},
	measure: { position: "absolute", left: 0, top: 0, width: 2000, opacity: 0 },
	name: {
		...textStyles.title1,
		fontWeight: "800",
		color: colors.onBand,
	},
	line: {
		flexDirection: "row",
		flexWrap: "wrap",
		alignItems: "center",
		columnGap: 10,
		rowGap: 8,
		marginTop: 8,
	},
	/** Directions and the button, at the line's right together. */
	right: {
		flexDirection: "row",
		alignItems: "center",
		gap: 8,
		marginLeft: "auto",
	},
	pressed: { opacity: 0.7 },
	/** The place and its mark; what is left of the line lies between them and the button. */
	placed: {
		flexDirection: "row",
		alignItems: "center",
		columnGap: 8,
		flexGrow: 1,
	},
	place: {
		...textStyles.footnote,
		fontSize: 16,
		color: colors.onBandDim,
	},
	placeLink: { fontWeight: "600", color: colors.onBand },
});
