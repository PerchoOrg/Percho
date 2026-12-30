/**
 * The homes an agent may send, on a map (phase1177; owner, of searching them:
 * 「有没有别的办法搜比如加filtering 和 map等」; `/demos/client-chat-v3`, "点 Map").
 *
 * Made as Send picks' map of communities is (`picks/PicksMap.tsx`), with what
 * that one learned: homes that stand close are one green dot with their count,
 * and a tap on it flies in; a home alone is its price, with a heart where it
 * is in a community the client put a heart on. A tap is read off the map
 * itself — the one event that has always arrived on the owner's phone — and
 * brings a home's card up along the foot; a tap on the CARD ticks it.
 *
 * Homes stand far closer than communities, so nothing here turns on a zoom
 * band: the same grid groups them at every zoom, and a group of one is drawn
 * as the home.
 */
import type { ClientHome } from "@percho/shared/messages";
import { useEffect, useMemo, useRef, useState } from "react";
import {
	Keyboard,
	StyleSheet,
	Text,
	View,
	useWindowDimensions,
} from "react-native";
import MapView, { type LatLng, Marker } from "react-native-maps";
import { homeLines, moneyShort } from "../../lib/place/lines";
import type { MapRegion } from "../../lib/schools/school-pins";
import {
	type PlaceCluster,
	clusterAt,
	clusterPlaces,
	nearestTo,
	placesInView,
	regionAround,
	zoomRegionFor,
} from "../../lib/search/map-places";
import { colors, redline } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";
import { Hint } from "../Hint";
import { STATIC_MARK_TRACKS, androidMap } from "../map/android";
import { MapRail, type MapRailCard } from "../search/MapRail";
import { ViewSwitch } from "../search/ViewSwitch";
import { CountMark, MARK_TAP_RADIUS_PX } from "../search/map-marks";

/** The List button over the foot of the map, and clear of the cards. */
const SWITCH_FOOT = 16;
const RAIL_CLEARANCE = 118;
/** The cards are drawn all at once: past this many, the ones nearest the middle. */
const RAIL_MAX = 40;
/** Cards come up once the homes in view are this few: before that the map is for finding the place. */
const RAIL_FROM = 60;
const FLY_MS = 500;
/** A tap on a dot flies no closer than a few streets. */
const CLOSEST = 0.004;

type Point = {
	id: string;
	name: string;
	lat: number;
	lng: number;
	home: ClientHome;
};

const pointsOf = (homes: readonly ClientHome[]): Point[] =>
	homes.flatMap((home) =>
		home.lat !== null && home.lng !== null
			? [{ id: home.id, name: home.id, lat: home.lat, lng: home.lng, home }]
			: [],
	);

export function HomesMap({
	homes,
	fitKey,
	ticked,
	full,
	onToggle,
	onList,
}: {
	/** What the filters and the box leave. */
	homes: readonly ClientHome[];
	/** Changes when the filters or the box do: the map then flies to what is left. */
	fitKey: string;
	ticked: readonly string[];
	/** As many are ticked as can be sent. */
	full: boolean;
	onToggle: (home: ClientHome) => void;
	onList: () => void;
}) {
	const window = useWindowDimensions();
	const map = useRef<MapView>(null);
	const [size, setSize] = useState({ w: window.width, h: window.height / 2 });
	const points = useMemo(() => pointsOf(homes), [homes]);
	/** It opens on the hearted communities' homes when there are any. */
	const start = () => {
		const liked = points.filter((p) => p.home.liked);
		return regionAround(liked.length > 0 ? liked : points);
	};
	const [region, setRegion] = useState<MapRegion>(start);
	const flyTo = (r: MapRegion) => {
		map.current?.animateToRegion(r, FLY_MS);
		// As Search: the marks key off the region, and iOS does not reliably
		// say a flight of our own is over.
		setRegion(r);
	};
	const fitted = useRef(fitKey);
	// biome-ignore lint/correctness/useExhaustiveDependencies: once per set of conditions
	useEffect(() => {
		if (fitKey === fitted.current || points.length === 0) return;
		fitted.current = fitKey;
		flyTo(regionAround(points));
	}, [fitKey]);

	const clusters = useMemo(
		() => clusterPlaces(placesInView(points, region, 1.2), region, size),
		[points, region, size],
	);
	const byId = useMemo(() => new Map(points.map((p) => [p.id, p])), [points]);
	/** A group of one is the home itself: its name is the home's id. */
	const homeOf = (c: PlaceCluster) =>
		c.count === 1 && c.name ? byId.get(c.name) : undefined;

	const inView = placesInView(points, region);
	const cards =
		inView.length <= RAIL_FROM
			? nearestTo(inView, region, RAIL_MAX).sort((a, b) => a.lng - b.lng)
			: [];
	const [active, setActive] = useState<string | null>(null);
	/** One card is always up, and its mark dark, so one says which the other is. */
	const up = cards.some((c) => c.id === active)
		? active
		: (cards[0]?.id ?? null);

	const lastZoom = useRef(0);
	const zoomTo = (c: PlaceCluster) => {
		// One tap can arrive twice, from the mark and from the map.
		if (Date.now() - lastZoom.current < 800) return;
		lastZoom.current = Date.now();
		flyTo(zoomRegionFor(c, region, CLOSEST));
	};
	const tapped = (c: PlaceCluster) => {
		const home = homeOf(c);
		if (home) setActive(home.id);
		else zoomTo(c);
	};
	const onTap = (at: LatLng) => {
		Keyboard.dismiss();
		const hit = clusterAt(clusters, at, region, size, MARK_TAP_RADIUS_PX);
		if (hit) tapped(hit);
	};

	return (
		<View
			style={styles.fill}
			onLayout={(e) =>
				setSize({
					w: e.nativeEvent.layout.width,
					h: e.nativeEvent.layout.height,
				})
			}
		>
			<MapView
				ref={map}
				style={StyleSheet.absoluteFill}
				mapType="mutedStandard"
				{...androidMap}
				showsPointsOfInterests={false}
				showsCompass={false}
				initialRegion={region}
				onRegionChangeComplete={setRegion}
				onPress={(e) => onTap(e.nativeEvent.coordinate)}
			>
				{clusters.map((c) => {
					const one = homeOf(c);
					if (!one)
						return (
							<CountMark
								key={`${c.key}-${c.count}`}
								cluster={c}
								onPress={() => zoomTo(c)}
							/>
						);
					const on = ticked.includes(one.id);
					return (
						<PriceMark
							// Drawn once and kept: a new look is a new mark.
							key={`${one.id}-${on}-${one.id === up}`}
							home={one.home}
							ticked={on}
							active={one.id === up}
							onPress={() => setActive(one.id)}
						/>
					);
				})}
			</MapView>

			{points.length === 0 || (cards.length === 0 && inView.length > 0) ? (
				points.length === 0 ? (
					<View style={styles.note} pointerEvents="none">
						<Text style={styles.noteTxt}>No homes to show here.</Text>
					</View>
				) : (
					<View style={styles.hint} pointerEvents="none">
						<Hint line="Tap a green dot to zoom in" on="page" low />
					</View>
				)
			) : null}

			{cards.length > 0 ? (
				<View style={styles.rail}>
					<MapRail
						cards={cards.map((p): MapRailCard => {
							const on = ticked.includes(p.id);
							const h = p.home;
							return {
								path: p.id,
								lines: homeLines({
									address: h.address ?? "",
									city: h.community ?? h.city ?? "",
									...(h.price ? { price: h.price } : {}),
									...(h.beds ? { beds: h.beds } : {}),
									...(h.baths ? { baths: h.baths } : {}),
									...(h.sqft ? { sqft: h.sqft } : {}),
								}),
								...(h.photo ? { thumbUrl: h.photo } : {}),
								...(h.mls ? { mlsNumber: h.mls } : {}),
								picked: on,
								dim: full && !on,
							};
						})}
						active={up}
						onActive={setActive}
						onOpen={(id) => {
							const p = byId.get(id);
							if (p) onToggle(p.home);
						}}
					/>
				</View>
			) : null}

			<ViewSwitch
				to="list"
				bottom={cards.length > 0 ? RAIL_CLEARANCE : SWITCH_FOOT}
				onPress={onList}
			/>
		</View>
	);
}

/** One home as its price; a heart where the client put one on its community, a tick once it is chosen. */
function PriceMark({
	home,
	ticked,
	active,
	onPress,
}: {
	home: ClientHome;
	ticked: boolean;
	active: boolean;
	onPress: () => void;
}) {
	return (
		<Marker
			coordinate={{ latitude: home.lat ?? 0, longitude: home.lng ?? 0 }}
			tracksViewChanges={STATIC_MARK_TRACKS}
			zIndex={active ? 3 : ticked ? 2 : 1}
			onPress={onPress}
		>
			<View
				style={[
					styles.price,
					ticked && styles.priceTicked,
					active && styles.priceActive,
				]}
			>
				<Text
					style={[styles.priceTxt, (ticked || active) && styles.priceTxtOn]}
				>
					{ticked ? "✓ " : ""}
					{home.price ? moneyShort(home.price) : "Home"}
				</Text>
				{home.liked ? (
					<Text style={[styles.heart, (ticked || active) && styles.priceTxtOn]}>
						♥
					</Text>
				) : null}
			</View>
		</Marker>
	);
}

const styles = StyleSheet.create({
	fill: { flex: 1, overflow: "hidden", backgroundColor: colors.surface2 },
	rail: { position: "absolute", left: 0, right: 0, bottom: 12 },
	note: {
		position: "absolute",
		top: 12,
		alignSelf: "center",
		maxWidth: "88%",
		paddingHorizontal: 14,
		paddingVertical: 7,
		borderRadius: 16,
		backgroundColor: colors.surface,
		shadowColor: "#000",
		shadowOpacity: 0.14,
		shadowRadius: 6,
		shadowOffset: { width: 0, height: 2 },
		elevation: 3,
	},
	hint: {
		position: "absolute",
		top: 12,
		left: 0,
		right: 0,
		alignItems: "center",
	},
	noteTxt: { ...textStyles.footnote, fontSize: 14, color: colors.ink },
	price: {
		flexDirection: "row",
		alignItems: "center",
		gap: 3,
		height: 28,
		borderRadius: 14,
		paddingHorizontal: 9,
		backgroundColor: colors.surface,
		borderWidth: 1,
		borderColor: colors.border,
		shadowColor: "#000",
		shadowOpacity: 0.2,
		shadowRadius: 2,
		shadowOffset: { width: 0, height: 1 },
	},
	priceTicked: { backgroundColor: colors.accent, borderColor: colors.accent },
	priceActive: { backgroundColor: colors.ink, borderColor: colors.ink },
	priceTxt: {
		...textStyles.footnote,
		fontSize: 13,
		fontWeight: "700",
		color: colors.ink,
	},
	priceTxtOn: { color: colors.onCard },
	heart: { fontSize: 11, color: redline.saved },
});
