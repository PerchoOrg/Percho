/**
 * `useMapRow` — a map and the row of cards at its foot, the two going together
 * (phase1661.1; owner, 2027-01-01: 「地图和列表一个互相辉映的关系」, then of Send
 * picks' map and the agent's map of homes: 「当然要改」). As on Search
 * (`swipedTo` in `(tabs)/search.tsx`): a swipe to another card brings its place
 * to the middle of the map, as close in as it was.
 *
 * The row is held as it was meanwhile, or the places that come into view would
 * change it under the finger. Any other move of the map, and other conditions,
 * make a new one. A tap on a mark brings its card up and moves nothing.
 */
import { useRef, useState } from "react";
import type MapView from "react-native-maps";
import type { MapRegion } from "../lib/schools/school-pins";
import { regionCentredOn } from "../lib/search/map-places";

type Place = { id: string; lat: number; lng: number };

const FLY_MS = 500;
const SWIPE_MS = 400;

const shapeOf = (r: MapRegion) => r.longitudeDelta / r.latitudeDelta;

export function useMapRow<P extends Place>({
	asked,
	places,
	cardsFor,
	start,
	size,
	bottom,
}: {
	/** What the places were asked for. */
	asked: string;
	/** All that may have a card. */
	places: readonly P[];
	/** Those with a card when the map is here. */
	cardsFor: (region: MapRegion) => P[];
	/** Where the map opens, and with whose card up. */
	start: () => { region: MapRegion; up?: string | null };
	/** The map's, in points. */
	size: { w: number; h: number };
	/** How much of it the cards and the List button cover. */
	bottom: number;
}) {
	const map = useRef<MapView>(null);
	const [opened] = useState(start);
	const [region, settleOn] = useState<MapRegion>(opened.region);
	const [active, setActive] = useState<string | null>(opened.up ?? null);
	const [held, setHeld] = useState<{
		asked: string;
		ids: readonly string[];
	} | null>(null);
	/** The last touch of the map, and the last before the row moved it: while
	 *  they are one, the map is where the row took it. */
	const touch = useRef<object | null>(null);
	const touchBefore = useRef<object | null | undefined>(undefined);

	const row = held?.asked === asked ? held.ids : null;
	const cards = row
		? row.flatMap((id) => places.find((p) => p.id === id) ?? [])
		: cardsFor(region);
	/** One card is always up, and its mark ringed, so one says which the other is. */
	const up = cards.some((c) => c.id === active)
		? active
		: (cards[0]?.id ?? null);

	const moved = (to: MapRegion) => {
		touchBefore.current = undefined;
		setHeld(null);
		settleOn(to);
	};
	return {
		map,
		region,
		cards,
		up,
		flyTo: (to: MapRegion) => {
			map.current?.animateToRegion(to, FLY_MS);
			// As Search: the marks key off the region, and iOS does not reliably
			// say a flight of our own is over.
			moved(to);
		},
		/** A mark was tapped. */
		raise: (id: string) => {
			if (!cards.some((c) => c.id === id)) {
				// Not among the cards, which are those nearest the middle where
				// there are many, or a row held since: the row is those around it.
				const at = places.find((p) => p.id === id);
				const around = at
					? cardsFor({ ...region, latitude: at.lat, longitude: at.lng })
					: [];
				if (around.length === 0) return;
				setHeld({ asked, ids: around.map((c) => c.id) });
			}
			setActive(id);
		},
		/** The row was swiped to another card. */
		swipedTo: (id: string) => {
			setActive(id);
			const at = cards.find((c) => c.id === id);
			if (!at) return;
			setHeld({ asked, ids: cards.map((c) => c.id) });
			touchBefore.current = touch.current;
			const to = regionCentredOn(at, region, size, { top: 0, bottom });
			map.current?.animateToRegion(to, SWIPE_MS);
			settleOn(to);
		},
		onTouchStart: () => {
			touch.current = {};
		},
		onRegionChangeComplete: (to: MapRegion) => {
			if (touch.current !== touchBefore.current) return moved(to);
			// The row's own moves are known, and one cut short by the next swipe
			// would say a place between the two. But the map may have another
			// shape since: the foot of the page grows with the first tick.
			if (Math.abs(shapeOf(to) / shapeOf(region) - 1) > 0.03)
				settleOn((now) => ({
					...now,
					latitudeDelta: to.latitudeDelta,
					longitudeDelta: to.longitudeDelta,
				}));
		},
	};
}
