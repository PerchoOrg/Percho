/**
 * `useSavedEntries` — every save, resolved to what a tile or a shelf needs.
 *
 * Shared by the Saved tab and the Search map's saved layer (phase502), so the
 * two cannot describe one save two ways. The caller passes the pool's cities
 * and the county data it already holds: a saved AREA is a city card's unit,
 * which is pool data, and each tab has fetched its own.
 */
import type { Area } from "@percho/shared/lenses";
import { useCallback, useEffect, useMemo } from "react";
import { type AreasPayload, areasByKey } from "../lib/areas/areas-dto";
import { countyKeyForPoint } from "../lib/areas/locate";
import type { GeoUnit } from "../lib/feed/geo-unit";
import { LISTINGS_IN_APP } from "../lib/listings-in-app";
import { areaUnitId, glanceFact } from "../lib/saved/rows";
import type { ShelfEntry } from "../lib/saved/shelves";
import { type SavedItem, useSavedStore } from "../state/saved";
import { keepArea, useSavedRowsStore } from "../state/saved-rows";

/**
 * The saves this build shows. The communities-only build
 * (`lib/listings-in-app.ts`) shows no homes. A home saved by an earlier build
 * stays on the account; it is only not shown, so it comes back with the build
 * that shows homes again.
 */
export function useShownSavedItems(): readonly SavedItem[] {
	const allItems = useSavedStore((s) => s.items);
	return useMemo(
		() =>
			LISTINGS_IN_APP ? allItems : allItems.filter((i) => i.kind !== "listing"),
		[allItems],
	);
}

export function useSavedEntries(
	items: readonly SavedItem[],
	geoUnits: readonly GeoUnit[],
	areaData: AreasPayload,
): ShelfEntry[] {
	// What each save resolved to, kept across launches (`state/saved-rows.ts`).
	const rows = useSavedRowsStore((s) => s.rows);
	const keptAreas = useSavedRowsStore((s) => s.areas);

	// Lens metrics for the saved AREAS. A saved area is a city; the numbers are
	// per county, so each city is placed by its centroid — see `locate.ts` for
	// what that resolution is and is not good enough for.
	const metricsByCounty = useMemo(
		() => areasByKey(areaData.areas),
		[areaData.areas],
	);
	const countyOf = useCallback(
		(unitId: string): Area | undefined => {
			const unit = geoUnits.find((u) => u.id === unitId);
			if (!unit) return undefined;
			const key = countyKeyForPoint(
				unit.centroid.lat,
				unit.centroid.lng,
				areaData.shapes,
			);
			return key ? metricsByCounty.get(key) : undefined;
		},
		[geoUnits, areaData.shapes, metricsByCounty],
	);

	/**
	 * "Suwanee, GA · Gwinnett County" — the line above the city's feed card
	 * (phase404.24, owner: 「和卡保持一致 不要显示生活成本」). A city with no
	 * film has no card line; it is said the same way from the unit and the
	 * county its centre falls in.
	 */
	const placeLineFor = useCallback(
		(unitId: string): string | undefined => {
			const geo = geoUnits.find((u) => u.id === unitId);
			const place = geo?.glance?.place;
			if (place) return [place.lead, place.rest].filter(Boolean).join(" · ");
			const county = countyOf(unitId)?.name;
			const city = geo ? `${geo.name}, ${geo.state}` : undefined;
			const line = [city, county && `${county} County`].filter(Boolean);
			return line.length > 0 ? line.join(" · ") : undefined;
		},
		[geoUnits, countyOf],
	);

	/** Every save, flattened to what the shelf builder needs. */
	const entries = useMemo((): ShelfEntry[] => {
		return items.map((item): ShelfEntry => {
			if (item.kind === "area") {
				const unit = areaUnitId(item.id);
				const geo = geoUnits.find((u) => u.id === unit);
				const key = countyOf(unit)?.key;
				const placeLine = placeLineFor(unit);
				// The pool has not answered yet: what this area was last time.
				const kept = keptAreas[item.id];
				if (!geo && kept) return kept;
				const fact = glanceFact(geo?.glance);
				return {
					id: item.id,
					kind: "area",
					...(geo ? { place: geo.name, center: geo.centroid } : {}),
					...(placeLine ? { placeLine } : {}),
					...(key ? { areaKey: key } : {}),
					...(fact ? { fact } : {}),
					// The flat views draw an area as a tile: its photo, its page.
					...(geo?.heroUrl ? { thumbUrl: geo.heroUrl } : {}),
					...(geo?.citySlug ? { href: `/city/${geo.citySlug}` } : {}),
				};
			}
			const r = rows[item.id];
			if (r?.status !== "ready") return { id: item.id, kind: item.kind };
			return {
				id: item.id,
				kind: item.kind,
				place: r.place,
				title: r.title,
				sub: r.sub,
				...(r.thumbUrl ? { thumbUrl: r.thumbUrl } : {}),
				href: r.href,
				...(r.mlsNumber ? { mlsNumber: r.mlsNumber } : {}),
				...(r.fact ? { fact: r.fact } : {}),
				...(r.center ? { center: r.center } : {}),
			};
		});
	}, [items, rows, keptAreas, geoUnits, countyOf, placeLineFor]);

	useEffect(() => {
		for (const e of entries) {
			if (e.kind === "area" && e.place) keepArea(e);
		}
	}, [entries]);

	return entries;
}
