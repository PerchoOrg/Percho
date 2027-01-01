/**
 * A metro area's card (phase1461): "Greater Atlanta", "Greater Seattle".
 *
 * It is a geo unit of level "area" with `areaSlug`, sent in the pool's `areas`
 * and never in `geoUnits` — every reader of `geoUnits` takes a unit for a
 * city (the search map, the ranking, the score's anchors). Its card is a
 * city's card in every way a buyer sees, bar the kind word; what differs is
 * where things lead: its own page (`/area/<slug>`) and its own share link
 * (`/watch/area/<slug>`, phase1470), no page after the film, and a deck of its
 * cities' cards where a city's is of its communities (`areaCities`,
 * `place-deck.ts`) — from its page and, since phase1523, from its card.
 *
 * PURE.
 */
import type { AreaCardV3 } from "./card-types";
import type { FeedPool } from "./generate-feed";
import type { GeoUnit } from "./geo-unit";

export function isMetroArea(unit: Pick<GeoUnit, "areaSlug">): boolean {
	return unit.areaSlug !== undefined;
}

/** The card a metro area is dealt as: a city's shape, under the same id rule. */
export function metroAreaCard(unit: GeoUnit): AreaCardV3 {
	return { kind: "area", id: `area-${unit.id}`, unit };
}

/** A unit by its id, a city's or a metro area's — what a saved card is looked up by. */
export function unitInPool(
	pool: Pick<FeedPool, "geoUnits" | "areas">,
	unitId: string,
): GeoUnit | undefined {
	return (
		pool.geoUnits.find((u) => u.id === unitId) ??
		pool.areas?.find((u) => u.id === unitId)
	);
}

/** The page a unit's card, save or tile opens; undefined for a unit with none. */
export function unitHref(
	unit: Pick<GeoUnit, "citySlug" | "areaSlug"> | undefined,
): string | undefined {
	if (unit?.areaSlug) return `/area/${unit.areaSlug}`;
	if (unit?.citySlug) return `/city/${unit.citySlug}`;
	return undefined;
}
