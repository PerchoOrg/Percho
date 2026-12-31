/**
 * The marks a map draws communities with: the green dot with a count while
 * they are too many to tell apart, then each one's photograph in a green ring,
 * then its name under it. Search's own, moved here when Send picks got a map
 * (phase1132; owner, 2026-12-21: 「和search一致 显示名字 不要显示价格」), so the
 * two are the same drawing at the same zoom.
 */
import { useRef } from "react";
import { Image, Platform, StyleSheet, View } from "react-native";
import { type LatLng, type MapMarker, Marker } from "react-native-maps";
import { coverCardUrl } from "../../lib/api/base";
import {
	NAME_BESIDE_W,
	NAME_LINE,
	NAME_LINES,
	NAME_OFF,
	NAME_W,
	type NameSide,
	type PlaceCluster,
} from "../../lib/search/map-places";
import { colors } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { Text } from "../Text";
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
 * The community mark's geometry, in one place because the ANCHOR is derived
 * from it — the same discipline `SchoolMarker` keeps, and for the same
 * reason: react-native-maps places a custom marker by a FRACTION of the
 * child's own size, so the fraction that puts the dot on the coordinate has
 * to be computed from the box's real size rather than guessed.
 *
 * The name hangs off the pad, on the side there is room for it
 * (`namesThatFit`). An iPhone's mark is its pad alone, the dot's middle on the
 * place: a frame as wide as the name would take its neighbours' taps. Android
 * draws a mark as a picture of its whole box, so there the box is as much
 * larger than the pad as the name runs past it (`PAST`).
 */
const COMMUNITY_PAD = 36;
const HALF = COMMUNITY_PAD / 2;
const NAME_H = NAME_LINE * NAME_LINES;
const PAST_ENDS = NAME_W / 2 - HALF;
const PAST_MIDDLE = NAME_H / 2 - HALF;
const past = (top: number, right: number, bottom: number, left: number) => ({
	paddingTop: top,
	paddingRight: right,
	paddingBottom: bottom,
	paddingLeft: left,
});
const beside = NAME_OFF.right + NAME_BESIDE_W - HALF;
const PAST = {
	below: past(0, PAST_ENDS, NAME_OFF.below + NAME_H - HALF, PAST_ENDS),
	right: past(PAST_MIDDLE, beside, PAST_MIDDLE, 0),
	left: past(PAST_MIDDLE, 0, PAST_MIDDLE, beside),
	above: past(NAME_OFF.above + NAME_H - HALF, PAST_ENDS, 0, PAST_ENDS),
};
const communityAnchor = (side: NameSide) => {
	const p = PAST[side];
	return {
		x:
			(p.paddingLeft + HALF) / (p.paddingLeft + COMMUNITY_PAD + p.paddingRight),
		y: (p.paddingTop + HALF) / (p.paddingTop + COMMUNITY_PAD + p.paddingBottom),
	};
};
const NAME_ANCHOR = { x: 0.5, y: 0.5 };
/** A place with a basic card: its point, the box round it, and its name under. */
const BASIC_PAD = 24;
const BASIC_LABEL_GAP = -6;
const BASIC_LABEL_W = 108;
const BASIC_LABEL_H = 14 * NAME_LINES;
const BASIC_ANCHOR = {
	x: 0.5,
	y: BASIC_PAD / 2 / (BASIC_PAD + BASIC_LABEL_GAP + BASIC_LABEL_H),
};
/** The photo inside the 26pt dot's 2pt ring (`communityDot`). */
const COMMUNITY_PHOTO = 22;

/** A community is its own FACE — the cover photo in a green ring (owner,
 *  2026-09-13: "Use hero pic for communities, same circle size or little
 *  bit bigger"). The content gate (phase277.5) means every community the
 *  map draws has a cover; the initial is the fallback for a row from an
 *  older wire, not a common face. */
export function CommunityMark({
	coordinate,
	identifier,
	name,
	heroUrl,
	side,
	active,
	picked = false,
	onPress,
}: {
	coordinate: LatLng;
	identifier: string;
	name: string;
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
	return (
		// `anchor` puts the DOT on the community's point. Without it the
		// whole box — pad plus the name's room — is centred on the
		// coordinate, which drew the photo ~15pt north of the place it names
		// and, worse, 15pt away from what `claimTap` measures against: a tap
		// landing high on the photo fell outside the radius and did nothing
		// (owner, 2026-09-14). phase277.1 blamed `anchor` for lost taps and
		// removed it; that was the wrong culprit, and taps no longer come
		// through this marker anyway — the gesture handler owns them now.
		// Default view tracking stays: it is what lets the photo appear once
		// it loads.
		<Marker
			ref={mark}
			coordinate={coordinate}
			identifier={identifier}
			anchor={communityAnchor(side ?? "below")}
			// The mark whose card is up is drawn over its neighbours.
			zIndex={active ? 3 : picked ? 2 : 1}
			onPress={onPress}
		>
			{/* Not collapsable: a view that draws nothing is dropped, and Apple
			    Maps sizes a mark by the first view left. That was the 26pt dot,
			    41pt into its column: every photograph stood 41pt right of its
			    place and 5 below, and a tap on it was measured from there
			    (phase1468; seen on the owner's phone 2026-11-28). */}
			<View
				collapsable={false}
				style={communityBox(side)}
				accessibilityLabel={name}
			>
				{/* The pad is the real tap target — transparent, finger-sized. */}
				<View style={markStyles.markPad}>
					<View
						style={[
							markStyles.communityDot,
							picked && markStyles.communityDotPicked,
							active && markStyles.communityDotOn,
						]}
					>
						{picked ? (
							<Text style={markStyles.communityTick}>✓</Text>
						) : heroUrl ? (
							Platform.OS === "android" ? (
								// An `Image` in a mark never loads on Android, and
								// nothing draws the mark again when a photo comes.
								// The small copy: `MarkPhoto` decodes the whole file,
								// and forty originals are more than the phone allows.
								<MarkPhoto
									uri={coverCardUrl(heroUrl)}
									size={COMMUNITY_PHOTO}
									redraw={() => mark.current?.redraw()}
								/>
							) : (
								<Image
									resizeMethod="resize"
									source={{ uri: heroUrl }}
									style={markStyles.communityPhoto}
								/>
							)
						) : (
							<Text style={markStyles.communityInitial}>
								{name.trim().charAt(0).toUpperCase()}
							</Text>
						)}
					</View>
					{side ? <CommunityName name={name} side={side} /> : null}
				</View>
			</View>
		</Marker>
	);
}

/** The mark's box: its pad, and on Android as much past it as its name takes. */
const communityBox = (side: NameSide = "below") =>
	Platform.OS === "android" ? PAST[side] : markStyles.communityBox;

/**
 * A community's name on one side of its pad. It wraps rather than running into
 * its neighbours, and is never cut (owner, 2026-09-14: "a lot of truncated"):
 * the longest live name takes three lines.
 */
function CommunityName({ name, side }: { name: string; side: NameSide }) {
	return (
		<View style={[markStyles.nameBox, NAME_AT[side]]} pointerEvents="none">
			<Text
				style={[
					markStyles.communityName,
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

/**
 * A place with no film, at its point (phase1500): a community that was asked
 * for by name and has no tour, in a dashed ring where a filmed one wears its
 * photograph. Solid for the one meant: a house looked up by its address, or
 * the community chosen among several. The same box as `CommunityMark`, so it
 * stands on its point as that one does.
 */
export function PointMark({
	coordinate,
	name,
	solid = false,
	onPress,
}: {
	coordinate: LatLng;
	name: string;
	solid?: boolean;
	onPress?: () => void;
}) {
	return (
		<Marker
			coordinate={coordinate}
			anchor={communityAnchor("below")}
			zIndex={4}
			{...(onPress ? { onPress } : { tappable: false })}
		>
			<View
				collapsable={false}
				style={communityBox()}
				accessibilityLabel={name}
			>
				<View style={markStyles.markPad}>
					<View
						style={[markStyles.pointDot, solid && markStyles.pointDotSolid]}
					/>
					<CommunityName name={name} side="below" />
				</View>
			</View>
		</Marker>
	);
}

/**
 * A place with a basic card (phase1566; owner, 2026-12-30: A of
 * `/demos/map-basic-v1`): a small green point, with no photograph, under
 * every place that has a film. A tap brings its card up. A city's or a metro
 * area's says its name always, in the type a city's name has on this map.
 */
export function BasicMark({
	coordinate,
	name,
	labelled,
	place = false,
	active,
	onPress,
}: {
	coordinate: LatLng;
	name: string;
	labelled: boolean;
	/** A city or a metro area, not a community. */
	place?: boolean;
	/** Its card is the one up on the rail. */
	active: boolean;
	onPress: () => void;
}) {
	return (
		<Marker
			// Not tracked, so a change of drawing is a new mark.
			key={`${active}-${labelled}`}
			coordinate={coordinate}
			anchor={BASIC_ANCHOR}
			zIndex={active ? 3 : 0}
			tracksViewChanges={STATIC_MARK_TRACKS}
			onPress={onPress}
		>
			<View
				collapsable={false}
				style={markStyles.basicBox}
				accessibilityLabel={name}
			>
				<View style={markStyles.basicPad}>
					<View
						style={[markStyles.basicDot, active && markStyles.basicDotOn]}
					/>
				</View>
				<View style={[markStyles.basicLabel, markStyles.basicLabelBox]}>
					{labelled || active ? (
						<Text
							style={[
								place ? markStyles.basicPlaceName : markStyles.basicName,
								active && markStyles.basicNameOn,
							]}
							numberOfLines={NAME_LINES}
						>
							{name}
						</Text>
					) : null}
				</View>
			</View>
		</Marker>
	);
}

/** Several communities as one green dot with how many; a tap flies in to it. */
export function CountMark({
	cluster,
	named = false,
	onPress,
}: {
	cluster: PlaceCluster;
	/** A dot that is one place says which. */
	named?: boolean;
	onPress?: () => void;
}) {
	return (
		<Marker
			coordinate={{ latitude: cluster.lat, longitude: cluster.lng }}
			tracksViewChanges={STATIC_MARK_TRACKS}
			{...(onPress ? { onPress } : {})}
		>
			<View style={markStyles.placeMark}>
				<View style={markStyles.placeDot}>
					<Text style={markStyles.placeCount}>{cluster.count}</Text>
				</View>
				{cluster.name && named ? (
					<Text style={markStyles.placeName} numberOfLines={1}>
						{cluster.name}
					</Text>
				) : null}
			</View>
		</Marker>
	);
}

/**
 * A city's name, or a metro area's, that opens (phase1468). Owner, 2026-12-29:
 * 「点放大后击不了城市或者都会区」. A tap brings its card up, as a community's
 * mark does. On a label of its own, where a name that is only geography is grey
 * type: it says it can be tapped, and it lies over communities' photographs,
 * which bare type cannot be read on.
 */
export function PlaceNameMark({
	coordinate,
	name,
	active,
	onPress,
}: {
	coordinate: LatLng;
	name: string;
	/** Its card is the one up on the rail. */
	active: boolean;
	onPress: () => void;
}) {
	return (
		<Marker
			// Not tracked, so a change of drawing is a new mark.
			key={active ? "on" : "off"}
			coordinate={coordinate}
			// The middle, on Android too: taps are measured from it (`offName`).
			anchor={NAME_ANCHOR}
			zIndex={active ? 3 : 2}
			tracksViewChanges={STATIC_MARK_TRACKS}
			onPress={onPress}
		>
			<View style={[markStyles.openLabel, active && markStyles.openLabelOn]}>
				<Text
					style={[markStyles.openName, active && markStyles.openNameOn]}
					numberOfLines={1}
				>
					{name}
				</Text>
			</View>
		</Marker>
	);
}

const NAME_AT = StyleSheet.create({
	below: {
		top: HALF + NAME_OFF.below,
		left: -PAST_ENDS,
		width: NAME_W,
		alignItems: "center",
	},
	right: {
		top: -PAST_MIDDLE,
		left: HALF + NAME_OFF.right,
		width: NAME_BESIDE_W,
		alignItems: "flex-start",
		justifyContent: "center",
	},
	left: {
		top: -PAST_MIDDLE,
		right: HALF + NAME_OFF.left,
		width: NAME_BESIDE_W,
		alignItems: "flex-end",
		justifyContent: "center",
	},
	above: {
		bottom: HALF + NAME_OFF.above,
		left: -PAST_ENDS,
		width: NAME_W,
		alignItems: "center",
		justifyContent: "flex-end",
	},
});

export const markStyles = StyleSheet.create({
	// ── Mini marks: community photo dots & home price chips ───────────────────
	// The owner's pick after seeing tiles and teardrops on the phone
	// (2026-09-13): small solid marks in the layer colours, words only past
	// `MARK_LABEL_DELTA`. Shared anatomy — a pad, the mark in its middle.
	markWrap: { alignItems: "center" },
	// Finger-sized and transparent — the tap target around a small mark.
	markPad: {
		width: COMMUNITY_PAD,
		height: COMMUNITY_PAD,
		alignItems: "center",
		justifyContent: "center",
	},
	communityBox: { width: COMMUNITY_PAD, height: COMMUNITY_PAD },
	// The room of the longest name, whatever the name: where it stands does not
	// hang on how its letters come out.
	nameBox: { position: "absolute", height: NAME_H },
	nameFromLeft: { textAlign: "left" },
	nameFromRight: { textAlign: "right" },
	// The cover photo in a green ring, a step up from the 18px solid dot it
	// replaced (owner asked for "same size or little bit bigger"). The ring
	// is what still says "community" at a glance when the photos differ.
	communityDot: {
		width: 26,
		height: 26,
		borderRadius: 13,
		backgroundColor: colors.surface2,
		borderWidth: 2,
		borderColor: colors.pos,
		overflow: "hidden",
		alignItems: "center",
		justifyContent: "center",
		shadowColor: "#000",
		shadowOpacity: 0.25,
		shadowRadius: 2,
		shadowOffset: { width: 0, height: 1 },
	},
	// Same size as the rest — the anchor above is computed from it — in the ink
	// the rail's active card is outlined in.
	communityDotOn: { borderWidth: 3, borderColor: colors.ink },
	communityDotPicked: {
		backgroundColor: colors.accent,
		borderColor: colors.surface,
	},
	pointDot: {
		width: 26,
		height: 26,
		borderRadius: 13,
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
	// On an iPhone the box is the point's alone and the name hangs below, as a
	// community's does (`communityBox`).
	basicBox:
		Platform.OS === "ios"
			? { width: BASIC_PAD, height: BASIC_PAD }
			: { alignItems: "center" },
	basicPad: {
		width: BASIC_PAD,
		height: BASIC_PAD,
		alignItems: "center",
		justifyContent: "center",
	},
	basicDot: {
		width: 12,
		height: 12,
		borderRadius: 6,
		borderWidth: 1.5,
		borderColor: colors.surface,
		backgroundColor: withAlpha(colors.pos, 0.55),
	},
	basicDotOn: {
		width: 16,
		height: 16,
		borderRadius: 8,
		borderWidth: 3,
		borderColor: colors.ink,
	},
	basicLabel: {
		width: BASIC_LABEL_W,
		height: BASIC_LABEL_H,
		alignItems: "center",
		marginTop: BASIC_LABEL_GAP,
	},
	basicLabelBox:
		Platform.OS === "ios"
			? {
					position: "absolute",
					top: BASIC_PAD,
					left: (BASIC_PAD - BASIC_LABEL_W) / 2,
				}
			: {},
	// Lighter and a size under a filmed community's.
	basicName: {
		...textStyles.caption,
		fontSize: 12,
		lineHeight: 14,
		letterSpacing: 0,
		textTransform: "none",
		textAlign: "center",
		color: colors.ink2,
		textShadowColor: colors.surface,
		textShadowRadius: 3,
	},
	basicPlaceName: {
		...textStyles.caption,
		lineHeight: 14,
		fontWeight: "700",
		textAlign: "center",
		color: withAlpha(colors.ink, 0.78),
		textShadowColor: colors.surface,
		textShadowRadius: 3,
	},
	basicNameOn: { color: colors.ink, fontWeight: "700" },
	communityTick: {
		...textStyles.caption,
		fontSize: 13,
		fontWeight: "700",
		letterSpacing: 0,
		color: colors.surface,
	},
	communityPhoto: { width: "100%", height: "100%" },
	communityInitial: {
		...textStyles.caption,
		fontSize: 12,
		fontWeight: "700",
		color: colors.pos,
	},
	// No box — the cartographer's answer, and the one the city labels on this
	// same map already use: ink type carrying a white halo, so the basemap
	// runs under the letters instead of behind a row of white tiles (owner,
	// 2026-09-14: "have white background doesn't look good"). Small letters
	// since phase1573 (owner, 2026-12-30: A1 of `/demos/map-names-v1`): tracked
	// capitals run 1.4 times as wide for a smaller letter. `namesThatFit`
	// reckons with this size.
	communityName: {
		...textStyles.caption,
		fontSize: 13,
		lineHeight: NAME_LINE,
		letterSpacing: 0,
		textTransform: "none",
		textAlign: "center",
		color: colors.ink,
		textShadowColor: colors.surface,
		textShadowRadius: 3,
	},
	placeMark: { alignItems: "center" },
	// 22 since phase1468; it was 28 (owner, 2026-12-29: 「感觉那个绿色的点…
	// 有点大」). The reach of a tap is `clusterAt`'s, not the dot's.
	placeDot: {
		minWidth: 22,
		height: 22,
		paddingHorizontal: 5,
		borderRadius: 11,
		backgroundColor: colors.accent,
		borderWidth: 1.5,
		borderColor: colors.surface,
		alignItems: "center",
		justifyContent: "center",
	},
	placeCount: {
		...textStyles.caption,
		fontSize: 12,
		fontWeight: "700",
		letterSpacing: 0,
		color: colors.surface,
	},
	// Its size is what `offName` measures a tap by.
	openLabel: {
		height: 22,
		paddingHorizontal: 7,
		borderRadius: 11,
		borderWidth: 1,
		borderColor: colors.pos,
		backgroundColor: colors.surface,
		alignItems: "center",
		justifyContent: "center",
	},
	openLabelOn: { borderColor: colors.ink },
	openName: { ...textStyles.caption, fontWeight: "700", color: colors.pos },
	openNameOn: { color: colors.ink },
	placeName: {
		...textStyles.caption,
		marginTop: 2,
		maxWidth: 140,
		fontWeight: "700",
		color: colors.accent,
		textShadowColor: withAlpha(colors.surface, 0.9),
		textShadowRadius: 2,
	},
});
