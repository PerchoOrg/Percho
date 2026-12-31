/**
 * `useBasicNames` — every city and metro area with a basic card, read once
 * per mount for the map (phase1566), as `useMapPlaces` reads the filmed ones.
 * A failed read leaves the map with its films; it is said, not swallowed.
 */
import { useEffect, useState } from "react";
import { mapBasicUrl } from "../lib/api/base";
import {
	type SearchArea,
	type SearchCity,
	parseSearchResult,
} from "../lib/search/search-dto";

interface BasicNames {
	cities: readonly SearchCity[];
	areas: readonly SearchArea[];
}

export function useBasicNames(): BasicNames {
	const [names, setNames] = useState<BasicNames>({ cities: [], areas: [] });
	useEffect(() => {
		let live = true;
		(async () => {
			try {
				const res = await fetch(mapBasicUrl());
				if (!res.ok) throw new Error(`map basic ${res.status}`);
				const { cities, areas } = parseSearchResult(await res.json());
				if (live) setNames({ cities, areas });
			} catch (err) {
				console.warn("[map] basic names read failed", err);
			}
		})();
		return () => {
			live = false;
		};
	}, []);
	return names;
}
