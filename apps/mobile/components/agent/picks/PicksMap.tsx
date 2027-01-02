/**
 * Send picks' communities on a map (phase1132; owner, 2026-12-21: 「可以支持地图
 * 模式添加community吗」, then of the prices drawn on `/demos/picks-map-v1`:
 * 「和search一致 显示名字 不要显示价格」). Search's map as it is: the same marks
 * (`map-marks.tsx`) — green dots with a count, then photographs with their
 * names — and the same cards along the foot once the photographs are out.
 *
 *   · it draws what the filters leave, and what is picked whether it passes or
 *     not: a green tick, never folded into a count.
 *   · a tap on a mark brings its card up; the card opens the community and its
 *     circle picks it (phase1676; the whole card picked until then). Marks
 *     stand close and a tap can land beside its mark (`MARK_TAP_RADIUS_PX`),
 *     so a mark does not pick by itself.
 *   · a swipe to another card brings its place to the middle of the map
 *     (`use-map-row.ts`, phase1661.1).
 *   · other filters, another place: it flies to fit what they leave. A tick
 *     moves nothing, nor does a home that sells meanwhile.
 *
 * A city's film is not a point, and stays in the list.
 */
import { type RefObject, useEffect, useMemo, useRef, useState } from "react";
import {
	ActivityIndicator,
	Keyboard,
	StyleSheet,
	Text,
	View,
	useWindowDimensions,
} from "react-native";
import MapView, { type LatLng } from "react-native-maps";
import { useMapRow } from "../../../hooks/use-map-row";
import type { PickTile } from "../../../lib/agent/api";
import { coverCardUrl } from "../../../lib/api/base";
import type { MapRegion } from "../../../lib/schools/school-pins";
import { LOOKS } from "../../../lib/search/map-looks";
import {
	clusterAt,
	clusterPlaces,
	countsBeside,
	nameOver,
	namesThatFit,
	nearestTo,
	placesInView,
	regionAround,
	zoomRegionFor,
} from "../../../lib/search/map-places";
import { colors } from "../../../theme/tokens";
import { textStyles } from "../../../theme/typography";
import { androidMap } from "../../map/android";
import { MapRail, type MapRailCard } from "../../search/MapRail";
import { VIEW_SWITCH_HEIGHT, ViewSwitch } from "../../search/ViewSwitch";
import {
	CITY_DELTA,
	CountMark,
	MARK_TAP_RADIUS_PX,
	PlaceMark,
	bandDelta,
} from "../../search/map-marks";
import type { PickSays } from "./steps";

/** Where the map was and whose card was up, for coming back to it from the photographs. */
export type KeptMap = { asked: string; region: MapRegion; up: string | null };

/** The List button over the foot of the map, and clear of the cards. */
const SWITCH_FOOT = 16;
const RAIL_CLEARANCE = 118;
/** The cards are drawn all at once: past this many, the ones nearest the middle. */
const RAIL_MAX = 40;
/** How far outside a name a tap is still for it. */
const NAME_REACH = 4;

export function PicksMap({
	places,
	asked,
	count,
	chosen,
	full,
	saysOf,
	note,
	waiting,
	kept,
	onOpen,
	onToggle,
	onList,
}: {
	/** What the filters leave. */
	places: readonly PickTile[];
	/** What was asked for: the map moves when this changes, not as a home sells. */
	asked: string;
	/** How many pass, on the List button, once something is asked. */
	count?: number | undefined;
	/** What is picked, passing or not. */
	chosen: readonly PickTile[];
	/** As many are picked as can be. */
	full: boolean;
	/** The prices asked there and how many of its homes fit. */
	saysOf: (place: PickTile) => PickSays;
	note: string | null;
	waiting: boolean;
	kept: RefObject<KeptMap | null>;
	onOpen: (place: PickTile) => void;
	onToggle: (id: string) => void;
	onList: () => void;
}) {
	const window = useWindowDimensions();
	const [size, setSize] = useState({ w: window.width, h: window.height / 2 });

	const passing = useMemo(() => pointsOf(places), [places]);
	const picked = useMemo(() => pointsOf(chosen), [chosen]);
	const drawn = useMemo(() => {
		const ids = new Set(picked.map((p) => p.id));
		return [...picked, ...passing.filter((p) => !ids.has(p.id))];
	}, [passing, picked]);
	const pickedIds = new Set(picked.map((p) => p.id));

	const isApart = (r: MapRegion) =>
		bandDelta(r.latitudeDelta, size.h) <= CITY_DELTA;
	const {
		map,
		region,
		cards,
		up,
		flyTo,
		raise,
		swipedTo,
		onTouchStart,
		onRegionChangeComplete,
	} = useMapRow({
		asked,
		places: drawn,
		cardsFor: (r) =>
			isApart(r)
				? nearestTo(placesInView(drawn, r), r, RAIL_MAX).sort(
						(a, b) => a.lng - b.lng,
					)
				: [],
		start: () => {
			const was = kept.current;
			return was?.asked === asked
				? { region: was.region, up: was.up }
				: { region: regionAround(passing) };
		},
		size,
		bottom: RAIL_CLEARANCE + VIEW_SWITCH_HEIGHT,
	});
	const empty = passing.length === 0;
	/** What the map last fitted; nothing is not flown to. */
	const fitted = useRef(empty ? "" : asked);
	// biome-ignore lint/correctness/useExhaustiveDependencies: once for what was asked
	useEffect(() => {
		if (asked === fitted.current || empty) return;
		fitted.current = asked;
		flyTo(regionAround(passing));
	}, [asked, empty]);
	useEffect(() => {
		kept.current = { asked: fitted.current, region, up };
	}, [kept, region, up]);

	const apart = isApart(region);
	const clusters = useMemo(
		() =>
			apart
				? []
				: countsBeside(
						clusterPlaces(
							drawn.filter((p) => !picked.includes(p)),
							region,
							size,
						),
						picked,
						region,
						size,
					),
		[apart, drawn, picked, region, size],
	);
	const marks = apart ? placesInView(drawn, region, 1.2) : picked;

	/**
	 * Names where there is room for them — sooner than on Search, whose names
	 * wait for the street: here the name is what the agent chooses by. The
	 * picked are first in `drawn`, and so first to be named.
	 */
	const names = useMemo(
		() =>
			namesThatFit(
				apart ? placesInView(drawn, region, 1.2) : [],
				region,
				size,
				{ up },
			),
		[apart, drawn, region, size, up],
	);

	const lastZoom = useRef(0);
	const zoomTo = (c: Parameters<typeof zoomRegionFor>[0]) => {
		// One tap can arrive twice, from the mark and from the map.
		if (Date.now() - lastZoom.current < 800) return;
		lastZoom.current = Date.now();
		// Down to where the photographs are, 0.2 on Search's map, and no closer.
		flyTo(zoomRegionFor(c, region, 0.2 / bandDelta(1, size.h)));
	};
	/**
	 * A tap, read off the map itself: `onPress` is the one event that has always
	 * arrived on the owner's phone (phase417's log); a mark's own often has not.
	 */
	const onTap = (at: LatLng) => {
		Keyboard.dismiss();
		if (apart) {
			// On a photograph, on a name, else near one: a name written beside its
			// photograph can end nearer to another.
			const id =
				clusterAt(marks, at, region, size, LOOKS.community.r)?.id ??
				nameOver(
					names,
					{ lat: at.latitude, lng: at.longitude },
					region,
					size,
					NAME_REACH,
				) ??
				clusterAt(marks, at, region, size, MARK_TAP_RADIUS_PX)?.id;
			if (id) raise(id);
			return;
		}
		const alone = clusterAt(picked, at, region, size);
		const hit = clusterAt(
			[...clusters, ...(alone ? [asCluster(alone)] : [])],
			at,
			region,
			size,
		);
		if (hit) zoomTo(hit);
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
			{/* The touches of the map alone: the cards lie over it. */}
			<View style={StyleSheet.absoluteFill} onTouchStart={onTouchStart}>
				<MapView
					ref={map}
					style={StyleSheet.absoluteFill}
					mapType="mutedStandard"
					{...androidMap}
					showsPointsOfInterests={false}
					showsCompass={false}
					initialRegion={region}
					onRegionChangeComplete={onRegionChangeComplete}
					onPress={(e) => onTap(e.nativeEvent.coordinate)}
				>
					{clusters.map((c) => (
						<CountMark
							key={`${c.key}-${c.count}`}
							cluster={c}
							onPress={() => zoomTo(c)}
						/>
					))}
					{marks.map((p) => (
						<PlaceMark
							look="community"
							key={p.id}
							identifier={p.id}
							coordinate={{ latitude: p.lat, longitude: p.lng }}
							name={p.name}
							heroUrl={coverCardUrl(p.place.cover)}
							side={names.get(p.id)?.side}
							active={p.id === up}
							picked={pickedIds.has(p.id)}
							onPress={() => (apart ? raise(p.id) : zoomTo(asCluster(p)))}
						/>
					))}
				</MapView>
			</View>

			{waiting || note ? (
				<View style={styles.note} pointerEvents="none">
					{waiting ? (
						<ActivityIndicator size="small" color={colors.ink2} />
					) : (
						<Text style={styles.noteTxt}>{note}</Text>
					)}
				</View>
			) : null}

			{cards.length > 0 ? (
				<View style={styles.rail}>
					<MapRail
						cards={cards.map((p): MapRailCard => {
							const on = pickedIds.has(p.id);
							const { price, foot, minutes } = saysOf(p.place);
							return {
								path: p.id,
								lines: {
									name: p.name,
									where: p.place.place,
									...(price ? { price } : {}),
									figures: minutes ? [minutes] : [],
								},
								thumbUrl: coverCardUrl(p.place.cover),
								...(foot ? { foot } : {}),
								picked: on,
								blocked: full && !on,
							};
						})}
						active={up}
						onActive={swipedTo}
						onOpen={(id) => {
							const card = cards.find((p) => p.id === id);
							if (card) onOpen(card.place);
						}}
						onPick={onToggle}
					/>
				</View>
			) : null}

			<ViewSwitch
				to="list"
				{...(count ? { count } : {})}
				bottom={cards.length > 0 ? RAIL_CLEARANCE : SWITCH_FOOT}
				onPress={onList}
			/>
		</View>
	);
}

type Point = {
	id: string;
	name: string;
	lat: number;
	lng: number;
	place: PickTile;
};

/** Those with a point; a city's film has none, nor a tile an older build kept. */
const pointsOf = (places: readonly PickTile[]): Point[] =>
	places.flatMap((place) =>
		place.kind !== "city" && place.at
			? [{ id: place.id, name: place.name, ...place.at, place }]
			: [],
	);

const asCluster = (p: Point) => ({
	key: p.id,
	lat: p.lat,
	lng: p.lng,
	count: 1,
	spanLat: 0,
	spanLng: 0,
});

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
	noteTxt: { ...textStyles.footnote, fontSize: 14, color: colors.ink },
});
