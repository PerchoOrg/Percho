/**
 * The marks a map draws places with: the green dot with a count while they are
 * too many to tell apart, then each one by itself, then its name. A metro area,
 * a city and a community are one drawing in three sizes, and so are those with
 * no film (`lib/search/map-looks.ts`). Search's own, moved here when Send picks
 * got a map (phase1132; owner, 2026-12-21: 「和search一致 显示名字 不要显示价格」),
 * so the two are the same drawing at the same zoom.
 */
import { useRef, useState } from "react";
import { Platform, StyleSheet, View, type ViewStyle } from "react-native";
import { type LatLng, type MapMarker, Marker } from "react-native-maps";
import { coverMarkUrl, coverWideUrl } from "../../lib/api/base";
import {
	LOOKS,
	type LookName,
	NAME_LINES,
	type NameSide,
	type PlaceLook,
	UP,
	anchorOf,
	isFilm,
	nameAt,
	pastPad,
} from "../../lib/search/map-looks";
import type { PlaceCluster } from "../../lib/search/map-places";
import { colors, kindLine } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { Text } from "../Text";
import { TimedImage } from "../TimedImage";
import { MarkPhoto } from "../map/MarkPhoto";
import { STATIC_MARK_TRACKS } from "../map/android";

/** How close (screen points) a tap must land to a mark to count as
 *  a tap on it. Generous on purpose: it has to cover the whole 26pt photo dot
 *  AND the name under it, because a buyer aims at the name as readily as
 *  at the picture. Two marks this close to each other are separated by
 *  nearest-wins, not by the radius.
 *
 *  64 since phase418; it was 36. The owner's taps, logged on his phone
 *  (2026-11-28, `tapLog`): of ten aimed at a mark, six measured 42–48pt from
 *  the community's point and two 56–60 — every one arrived, and every one
 *  was turned away by the radius. So the mark is being drawn, or the tap
 *  measured, about 46pt from where this file thinks the mark is, and which
 *  way is not yet known (the log now says). Until the drawing is put right
 *  the reach covers the gap; Search's hit squares are sized by this too. */
export const MARK_TAP_RADIUS_PX = 64;

/** The zoom bands (see Search's header). Each is a `latitudeDelta` ceiling on
 *  Search's map: CITY turns the community dots on, and `MARK_LABEL_DELTA` —
 *  kept from phase277.9, and aligned with the school layer's finest
 *  `levelsForZoom` step — puts their names on (and Search's schools out). */
export const CITY_DELTA = 0.3;
export const MARK_LABEL_DELTA = 0.06;
/**
 * A `latitudeDelta` as Search's map would have it at the same scale. The bands
 * were set on a map the height of the screen; on a shorter one the same span
 * is drawn smaller, and the names would come out while the dots still crowd.
 */
const BANDS_MAP_H = 760;
export const bandDelta = (latitudeDelta: number, mapH: number): number =>
	(latitudeDelta * BANDS_MAP_H) / Math.max(1, mapH);

/** `#rrggbb` + alpha → the `#rrggbbaa` react-native-maps accepts. */
export function withAlpha(hex: string, alpha: number): string {
	const a = Math.round(Math.max(0, Math.min(1, alpha)) * 255)
		.toString(16)
		.padStart(2, "0");
	return `${hex}${a}`;
}

/**
 * A mark's geometry, in one place because the ANCHOR is derived from it — the
 * same discipline `SchoolMarker` keeps, and for the same reason:
 * react-native-maps places a custom marker by a FRACTION of the child's own
 * size, so the fraction that puts the mark on the coordinate has to be computed
 * from the box's real size rather than guessed.
 *
 * The name hangs off the pad, on the side there is room for it
 * (`namesThatFit`). An iPhone's mark is its pad alone, the mark's middle on the
 * place: a frame as wide as the name would take its neighbours' taps. Android
 * draws a mark as a picture of its whole box, so there the box is as much
 * larger than the pad as the name runs past it (`pastPad`).
 */
const padOf = (look: LookName): ViewStyle => ({
	width: LOOKS[look].pad,
	height: LOOKS[look].pad,
});
/** The mark's box: its pad, and on Android as much past it as its name takes. */
const boxOf = (look: LookName, side: NameSide = "below"): ViewStyle =>
	Platform.OS === "android" ? pastPad(look, side) : padOf(look);

/** Which marks are drawn over which: the larger over the smaller, a film's over the rest. */
const OVER: Record<PlaceLook, number> = {
	area: 3,
	city: 2,
	community: 1,
	basicArea: 0,
	basicCity: 0,
	basicCommunity: 0,
};

/**
 * What a place is, in the ring or the dot too (phase1652): its tag's colour
 * everywhere else, as a line (`kindLine`).
 */
const TONE: Record<PlaceLook, string> = {
	area: kindLine["Metro area"],
	city: kindLine.City,
	community: kindLine.Community,
	basicArea: kindLine["Metro area"],
	basicCity: kindLine.City,
	basicCommunity: kindLine.Community,
};

/**
 * A place with a film is its own FACE — the cover photo in a ring (owner,
 * 2026-09-13: "Use hero pic for communities, same circle size or little bit
 * bigger"), and a city's and a metro area's larger (phase1577). The initial is
 * the fallback for a row with no cover, not a common face. One with no film is
 * a small dot (phase1566; owner, 2026-12-30: A of `/demos/map-basic-v1`).
 * A tap on either brings its card up.
 */
export function PlaceMark({
	coordinate,
	identifier,
	name,
	look,
	heroUrl,
	side,
	active,
	picked = false,
	onPress,
}: {
	coordinate: LatLng;
	identifier?: string;
	name: string;
	look: PlaceLook;
	heroUrl?: string;
	/** Which side of it its name is written on; none where there is no room. */
	side: NameSide | undefined;
	/** Its card is the one up on the rail. */
	active: boolean;
	/** Chosen, where the map is for choosing (Send picks): a green tick for its face. */
	picked?: boolean;
	onPress: () => void;
}) {
	const mark = useRef<MapMarker>(null);
	const film = isFilm(look);
	return (
		// `anchor` puts the MARK on the place's point. Without it the
		// whole box — pad plus the name's room — is centred on the
		// coordinate, which drew the photo ~15pt north of the place it names
		// and, worse, 15pt away from what `claimTap` measures against: a tap
		// landing high on the photo fell outside the radius and did nothing
		// (owner, 2026-09-14). phase277.1 blamed `anchor` for lost taps and
		// removed it; that was the wrong culprit, and taps no longer come
		// through this marker anyway — the gesture handler owns them now.
		// A photograph's default view tracking stays: it is what lets it
		// appear once it loads. A dot is not tracked, so a change of its
		// drawing is a new mark.
		<Marker
			ref={mark}
			key={film ? "film" : `${active}-${side}`}
			coordinate={coordinate}
			{...(identifier ? { identifier } : {})}
			anchor={anchorOf(look, side)}
			// The mark whose card is up is drawn over its neighbours.
			zIndex={active ? 5 : picked ? 4 : OVER[look]}
			{...(film ? {} : { tracksViewChanges: STATIC_MARK_TRACKS })}
			onPress={onPress}
		>
			{/* Not collapsable: a view that draws nothing is dropped, and Apple
			    Maps sizes a mark by the first view left. That was the 26pt dot,
			    41pt into its column: every photograph stood 41pt right of its
			    place and 5 below, and a tap on it was measured from there
			    (phase1468; seen on the owner's phone 2026-11-28). */}
			<View
				collapsable={false}
				style={boxOf(look, side)}
				accessibilityLabel={name}
			>
				{/* The pad is the real tap target — transparent, finger-sized. */}
				<View style={[markStyles.pad, padOf(look)]}>
					{active ? (
						<View
							style={[markStyles.rim, round(LOOKS[look].r + UP.more + UP.rim)]}
						/>
					) : null}
					{film ? (
						<Face
							look={look}
							name={name}
							{...(heroUrl ? { heroUrl } : {})}
							active={active}
							picked={picked}
							redraw={() => mark.current?.redraw()}
						/>
					) : (
						<View
							style={[
								markStyles.basicDot,
								round(LOOKS[look].r + (active ? UP.more : 0)),
								{ backgroundColor: withAlpha(TONE[look], 0.55) },
								active && { borderWidth: UP.ring, borderColor: TONE[look] },
							]}
						/>
					)}
					{side ? <PlaceName name={name} look={look} side={side} /> : null}
				</View>
			</View>
		</Marker>
	);
}

const round = (r: number): ViewStyle => ({
	width: r * 2,
	height: r * 2,
	borderRadius: r,
});

/** A cover's own small file for the map; where it has none, the site's copy. */
function MarkImage({ heroUrl }: { heroUrl: string }) {
	const [none, setNone] = useState(false);
	return (
		<TimedImage
			source={{ uri: none ? coverWideUrl(heroUrl) : coverMarkUrl(heroUrl) }}
			onError={() => setNone(true)}
			style={markStyles.photo}
		/>
	);
}

/** A filmed place's photograph in its ring, or the tick of one that is picked. */
function Face({
	look,
	name,
	heroUrl,
	active,
	picked,
	redraw,
}: {
	look: PlaceLook;
	name: string;
	heroUrl?: string;
	active: boolean;
	picked: boolean;
	redraw: () => void;
}) {
	const { r, size } = LOOKS[look];
	return (
		<View
			style={[
				markStyles.face,
				round(r + (active ? UP.more : 0)),
				{ borderColor: TONE[look] },
				picked && markStyles.facePicked,
				active && { borderWidth: UP.ring, borderColor: TONE[look] },
			]}
		>
			{picked ? (
				<Text style={markStyles.tick}>✓</Text>
			) : heroUrl ? (
				Platform.OS === "android" ? (
					// An `Image` in a mark never loads on Android, and
					// nothing draws the mark again when a photo comes.
					// The small copy: `MarkPhoto` decodes the whole file,
					// and forty originals are more than the phone allows.
					<MarkPhoto
						uri={coverWideUrl(heroUrl)}
						// As wide as the ring of the one that is up leaves, always:
						// the ring clips it, and another size would be another load.
						size={(r + UP.more - UP.ring) * 2}
						redraw={redraw}
					/>
				) : (
					<MarkImage key={heroUrl} heroUrl={heroUrl} />
				)
			) : (
				<Text
					style={[
						markStyles.initial,
						{ fontSize: size - 1, color: TONE[look] },
					]}
				>
					{name.trim().charAt(0).toUpperCase()}
				</Text>
			)}
		</View>
	);
}

/**
 * A name on one side of its mark's pad. It wraps rather than running into its
 * neighbours, and is never cut (owner, 2026-09-14: "a lot of truncated"): the
 * longest live name takes three lines.
 */
function PlaceName({
	name,
	look,
	side,
}: {
	name: string;
	look: LookName;
	side: NameSide;
}) {
	const { size, line } = LOOKS[look];
	return (
		<View
			style={[markStyles.nameBox, AT_SIDE[side], nameAt(look, side)]}
			pointerEvents="none"
		>
			<Text
				style={[
					markStyles.name,
					{ fontSize: size, lineHeight: line },
					look !== "count" && !isFilm(look) && markStyles.nameBasic,
					side === "right" && markStyles.nameFromLeft,
					side === "left" && markStyles.nameFromRight,
				]}
				numberOfLines={NAME_LINES}
			>
				{name}
			</Text>
		</View>
	);
}

const AT_SIDE = StyleSheet.create({
	below: { alignItems: "center" },
	above: { alignItems: "center", justifyContent: "flex-end" },
	right: { alignItems: "flex-start", justifyContent: "center" },
	left: { alignItems: "flex-end", justifyContent: "center" },
});

/**
 * A place with no card, at its point (phase1500): a community that was asked
 * for by name, in a dashed ring where a filmed one wears its photograph. Solid
 * for the one meant: a house looked up by its address, or the community chosen
 * among several. The same box as a filmed community's, so it stands on its
 * point as that one does.
 */
export function PointMark({
	coordinate,
	name,
	side = "below",
	solid = false,
	onPress,
}: {
	coordinate: LatLng;
	name: string;
	side?: NameSide | undefined;
	solid?: boolean;
	onPress?: () => void;
}) {
	return (
		<Marker
			coordinate={coordinate}
			anchor={anchorOf("community", side)}
			zIndex={6}
			{...(onPress ? { onPress } : { tappable: false })}
		>
			<View
				collapsable={false}
				style={boxOf("community", side)}
				accessibilityLabel={name}
			>
				<View style={[markStyles.pad, padOf("community")]}>
					<View
						style={[
							markStyles.pointDot,
							round(LOOKS.community.r),
							solid && markStyles.pointDotSolid,
						]}
					/>
					<PlaceName name={name} look="community" side={side} />
				</View>
			</View>
		</Marker>
	);
}

/** Said outright: the dot is wider than its pad, which would cut the number. */
const countWidth = (count: number): ViewStyle => ({
	width: Math.max(LOOKS.count.r * 2, 14 + 8 * String(count).length),
});

/** Several communities as one green dot with how many; a tap flies in to it. */
export function CountMark({
	cluster,
	side,
	onPress,
}: {
	cluster: PlaceCluster;
	/** A dot that is one place says which, where there is room. */
	side?: NameSide | undefined;
	onPress?: () => void;
}) {
	return (
		<Marker
			// Not tracked: its name on another side is a new mark.
			key={side ?? "bare"}
			coordinate={{ latitude: cluster.lat, longitude: cluster.lng }}
			anchor={anchorOf("count", side)}
			tracksViewChanges={STATIC_MARK_TRACKS}
			{...(onPress ? { onPress } : {})}
		>
			<View collapsable={false} style={boxOf("count", side)}>
				<View style={[markStyles.pad, padOf("count")]}>
					<View style={[markStyles.countDot, countWidth(cluster.count)]}>
						<Text style={markStyles.countNo}>{cluster.count}</Text>
					</View>
					{cluster.name && side ? (
						<PlaceName name={cluster.name} look="count" side={side} />
					) : null}
				</View>
			</View>
		</Marker>
	);
}

export const markStyles = StyleSheet.create({
	markWrap: { alignItems: "center" },
	// Finger-sized and transparent — the tap target around a small mark.
	pad: { alignItems: "center", justifyContent: "center" },
	nameBox: { position: "absolute" },
	nameFromLeft: { textAlign: "left" },
	nameFromRight: { textAlign: "right" },
	// The cover photo in a ring, in its kind's colour (`TONE`). The ring is what
	// still says "a film" at a glance when the photos differ.
	face: {
		backgroundColor: colors.surface2,
		borderWidth: 2,
		overflow: "hidden",
		alignItems: "center",
		justifyContent: "center",
		shadowColor: "#000",
		shadowOpacity: 0.25,
		shadowRadius: 2,
		shadowOffset: { width: 0, height: 1 },
	},
	// Under the mark whose card is up, and clear of its neighbours.
	rim: { position: "absolute", backgroundColor: colors.surface },
	facePicked: {
		backgroundColor: colors.accent,
		borderColor: colors.surface,
	},
	photo: { width: "100%", height: "100%" },
	initial: {
		...textStyles.caption,
		fontWeight: "700",
	},
	tick: {
		...textStyles.caption,
		fontSize: 13,
		fontWeight: "700",
		letterSpacing: 0,
		color: colors.surface,
	},
	pointDot: {
		backgroundColor: colors.surface,
		borderWidth: 2,
		borderStyle: "dashed",
		borderColor: colors.pos,
	},
	pointDotSolid: {
		borderStyle: "solid",
		borderWidth: 3,
		borderColor: colors.surface,
		backgroundColor: colors.cta,
	},
	basicDot: {
		borderWidth: 1.5,
		borderColor: colors.surface,
	},
	// No box — the cartographer's answer: ink type carrying a white halo, so the
	// basemap runs under the letters instead of behind a row of white tiles
	// (owner, 2026-09-14: "have white background doesn't look good"). Small
	// letters since phase1573 (owner, 2026-12-30: A1 of `/demos/map-names-v1`):
	// tracked capitals run 1.4 times as wide for a smaller letter. Its size is
	// the look's, which `namesThatFit` reckons with.
	name: {
		...textStyles.caption,
		letterSpacing: 0,
		textTransform: "none",
		textAlign: "center",
		color: colors.ink,
		textShadowColor: colors.surface,
		textShadowRadius: 3,
	},
	nameBasic: { color: colors.ink2 },
	// 22 since phase1468; it was 28 (owner, 2026-12-29: 「感觉那个绿色的点…
	// 有点大」). The reach of a tap is `clusterAt`'s, not the dot's.
	countDot: {
		height: LOOKS.count.r * 2,
		borderRadius: LOOKS.count.r,
		backgroundColor: colors.accent,
		borderWidth: 1.5,
		borderColor: colors.surface,
		alignItems: "center",
		justifyContent: "center",
	},
	countNo: {
		...textStyles.caption,
		fontSize: 12,
		fontWeight: "700",
		letterSpacing: 0,
		color: colors.surface,
	},
});
