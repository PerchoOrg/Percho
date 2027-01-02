/**
 * `useFollowingMap` — a map that comes to the card its row is swiped to
 * (phase1661, one for every map with a row of cards since phase1661.2; owner,
 * 2027-01-01: 「先不说放大，就先居中」, 「地图和列表一个互相辉映的关系」). Search
 * has it, and by `use-map-row.ts` the two maps an agent chooses on.
 *
 * The place comes to the middle of what is clear of the map, as close in as it
 * was. The row is held as it was meanwhile, or the places that come into view
 * would change it under the finger; any other move of the map lets it go. What
 * is held, and what else ends it, is the screen's to say.
 */
import { type RefObject, useCallback, useRef, useState } from "react";
import type { GestureResponderEvent } from "react-native";
import type MapView from "react-native-maps";
import type { MapRegion } from "../lib/schools/school-pins";
import {
	type MapEdges,
	mapShape,
	regionCentredOn,
} from "../lib/search/map-places";

const SWIPE_MS = 400;

type Touch = { x: number; y: number };

export function useFollowingMap<Row extends object>(
	map: RefObject<MapView | null>,
	/** Where the map opens. */
	start: MapRegion,
) {
	/** What the map shows. It is written as a gesture ENDS, not through it. */
	const [region, settleOn] = useState<MapRegion>(start);
	/** The row being swiped along. */
	const [held, hold] = useState<Row | null>(null);
	/** Where the finger last came down on the map, in points of the page; a new
	 *  one each time. */
	const finger = useRef<Touch | null>(null);
	/** The last touch before the row moved the map: while there is none after
	 *  it, the map is where the row took it. Undefined once it was moved some
	 *  other way. */
	const fingerBefore = useRef<Touch | null | undefined>(undefined);
	const shape = useRef<number | null>(null);

	/** Where the map is now, by any move but the row's. */
	const setRegion = useCallback((to: MapRegion) => {
		fingerBefore.current = undefined;
		hold(null);
		settleOn(to);
	}, []);

	return {
		region,
		setRegion,
		held,
		hold,
		finger,
		/** The row was swiped to the card of the place `at`. */
		follow: (
			at: { lat: number; lng: number },
			row: Row,
			size: { w: number; h: number },
			edges: Pick<MapEdges, "top" | "bottom">,
		) => {
			hold(row);
			fingerBefore.current = finger.current;
			const to = regionCentredOn(at, region, size, edges);
			map.current?.animateToRegion(to, SWIPE_MS);
			// iOS does not reliably say a flight of our own is over.
			settleOn(to);
		},
		/** For a view that holds the map and not the cards over it. */
		onTouchStart: (e: GestureResponderEvent) => {
			finger.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY };
		},
		onRegionChangeComplete: (to: MapRegion) => {
			const was = shape.current;
			shape.current = mapShape(to);
			if (finger.current !== fingerBefore.current) return setRegion(to);
			// The row's own moves are known, and one cut short by the next swipe
			// would say a place between the two. But the map may have been made
			// longer or shorter since: an agent's page has a taller foot from the
			// first pick.
			if (was === null || Math.abs(shape.current / was - 1) > 0.03)
				settleOn((now) => ({
					...now,
					latitudeDelta: to.latitudeDelta,
					longitudeDelta: to.longitudeDelta,
				}));
		},
	};
}
