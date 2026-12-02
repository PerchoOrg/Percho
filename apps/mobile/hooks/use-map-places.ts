/**
 * `useMapPlaces` — every live place as a point, read once per mount, for the
 * zoomed-out map (phase531; see `lib/search/map-places.ts`). A failed read
 * leaves the far-out map empty, as it was before; it is said, not swallowed.
 */
import { useEffect, useState } from "react";
import { mapPlacesUrl } from "../lib/api/base";
import { type MapPlace, parseMapPlaces } from "../lib/search/map-places";

export function useMapPlaces(): readonly MapPlace[] {
	const [places, setPlaces] = useState<readonly MapPlace[]>([]);
	useEffect(() => {
		let live = true;
		(async () => {
			try {
				const res = await fetch(mapPlacesUrl());
				if (!res.ok) throw new Error(`map places ${res.status}`);
				const parsed = parseMapPlaces(await res.json());
				if (live) setPlaces(parsed);
			} catch (err) {
				console.warn("[map] places read failed", err);
			}
		})();
		return () => {
			live = false;
		};
	}, []);
	return places;
}
