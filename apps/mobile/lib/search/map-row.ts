/**
 * What the row of cards under the Search map holds, past the marks in view
 * (phase1661; owner, 2027-01-01: 「列表的右边能多放一点东西？City 或者是
 * Community」, 「地图和列表一个互相辉映的关系」). PURE.
 */
import { citiesWithHomes } from "../feed/for-sale";
import type { FeedPool } from "../feed/generate-feed";
import { NORTH_CITIES, isNorthern, northFirst } from "../feed/north";
import type { MapRegion } from "../schools/school-pins";
import { nearestTo, placesInView } from "./map-places";
import type { SearchCommunity, SearchResult } from "./search-dto";

/**
 * The filmed cities in the order the feed deals them to someone new: those
 * with homes for sale first, the most sold first, a few of the north of
 * Atlanta before the mixing starts.
 */
export function citiesInTurn<C extends { slug: string }>(
	cities: readonly C[],
	pool: Pick<FeedPool, "geoUnits" | "communities">,
): C[] {
	const heat = new Map(
		pool.geoUnits.flatMap((u) =>
			u.citySlug ? [[u.citySlug, u.heat ?? 0]] : [],
		),
	);
	const withHomes = citiesWithHomes(pool.communities);
	const sells = (c: C) => withHomes.has(`city:${c.slug}`);
	return northFirst(
		[...cities].sort(
			(a, b) =>
				Number(sells(b)) - Number(sells(a)) ||
				(heat.get(b.slug) ?? 0) - (heat.get(a.slug) ?? 0),
		),
		{
			north: (c) => isNorthern(`city:${c.slug}`),
			start: NORTH_CITIES,
			group: (c) => String(sells(c)),
		},
	);
}

/** A row has this many cards at least, where there are places near enough. */
const ROW_LEAST = 8;
/** Near enough: within so many times what the map shows. */
const ROW_REACH = 6;

/**
 * What a row goes on to where few are in view: the nearest past the edges of
 * the map, which comes to each as the row is swiped. Nothing where the row is
 * long enough, nor where it is empty.
 */
export function nextAfter<P extends { path: string; lat: number; lng: number }>(
	row: readonly { path: string }[],
	places: readonly P[],
	region: MapRegion,
): P[] {
	if (row.length === 0 || row.length >= ROW_LEAST) return [];
	const has = new Set(row.map((c) => c.path));
	return nearestTo(
		placesInView(places, region, ROW_REACH).filter((p) => !has.has(p.path)),
		region,
		ROW_LEAST - row.length,
	);
}

/**
 * What the map was last told is in view, with the community whose card is up in
 * it too, out of those at hand. The map has gone to it, and the answer for
 * where it is now takes a moment to come.
 */
export function withKept(
	now: SearchResult | null,
	from: readonly (Omit<SearchCommunity, "state"> & { state?: string })[],
	path: string | null,
): SearchResult | null {
	const kept = from.find((c) => `/community/${c.slug}` === path);
	if (!now || !kept || now.communities.some((c) => c.id === kept.id)) {
		return now;
	}
	return {
		...now,
		communities: [...now.communities, { ...kept, state: kept.state ?? "" }],
	};
}
