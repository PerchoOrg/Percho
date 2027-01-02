/**
 * `useMapRow` — the map an agent chooses on, and the row of cards at its foot
 * (phase1661.1; owner, 2027-01-01, of Send picks' map and the map of homes:
 * 「当然要改」). The map comes to the card it is swiped to as on Search
 * (`use-following-map.ts`); the row is the places in view, or those it was held
 * with. Other conditions make a new one. A tap on a mark brings its card up and
 * moves nothing.
 */
import { useRef, useState } from "react";
import type MapView from "react-native-maps";
import type { MapRegion } from "../lib/schools/school-pins";
import { useFollowingMap } from "./use-following-map";

type Place = { id: string; lat: number; lng: number };

const FLY_MS = 500;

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
	const [opened] = useState(start);
	const map = useRef<MapView>(null);
	const {
		region,
		setRegion,
		held,
		hold,
		follow,
		onTouchStart,
		onRegionChangeComplete,
	} = useFollowingMap<{ asked: string; ids: readonly string[] }>(
		map,
		opened.region,
	);
	const [active, setActive] = useState<string | null>(opened.up ?? null);

	const row = held?.asked === asked ? held.ids : null;
	const cards = row
		? row.flatMap((id) => places.find((p) => p.id === id) ?? [])
		: cardsFor(region);
	/** One card is always up, and its mark ringed, so one says which the other is. */
	const up = cards.some((c) => c.id === active)
		? active
		: (cards[0]?.id ?? null);
	const rowOf = (of: readonly P[]) => ({ asked, ids: of.map((c) => c.id) });

	return {
		map,
		region,
		cards,
		up,
		flyTo: (to: MapRegion) => {
			map.current?.animateToRegion(to, FLY_MS);
			// As Search: the marks key off the region, and iOS does not reliably
			// say a flight of our own is over.
			setRegion(to);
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
				hold(rowOf(around));
			}
			setActive(id);
		},
		/** The row was swiped to another card. */
		swipedTo: (id: string) => {
			setActive(id);
			const at = cards.find((c) => c.id === id);
			if (at) follow(at, rowOf(cards), size, { top: 0, bottom });
		},
		onTouchStart,
		onRegionChangeComplete,
	};
}
