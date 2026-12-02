/**
 * The zoomed-out map's live places (phase531) — mirrors `mapPlaces` in
 * `apps/web/lib/listings/search.ts`.
 *
 * Owner, 2026-12-02: 「地图缩小以后 应该能看到全美哪些地方有已经 activated 的
 * community 或者 city 然后你可以 zoom in to see more」. Past the metro the
 * county names are gone (phase528), and what the map shows instead is where
 * Percho has films: one green mark per cluster of places, with the count.
 *
 * A tap on a mark flies the map in to it (owner, 2026-12-02: 「做点一下圆点
 * 就自动放大到那」, phase536) — the one exception to "a tap never re-frames
 * the map": these marks exist only to say "zoom in here".
 *
 * Clustered on a grid anchored to the WORLD, not to the screen, so a pan
 * does not reshuffle which places share a mark; the cell is sized in degrees
 * from the current zoom so it stays `cellPx` on the glass.
 */
import type { MapRegion } from "../schools/school-pins";

export interface MapPlace {
	kind: "community" | "city";
	slug: string;
	name: string;
	lat: number;
	lng: number;
}

export interface PlaceCluster {
	/** Stable across renders at the same zoom: the grid cell. */
	key: string;
	lat: number;
	lng: number;
	count: number;
	/** The place's name when the mark is one place; absent for a group. */
	name?: string;
	/** The members' extent, in degrees — what a tap zooms to. */
	spanLat: number;
	spanLng: number;
}

export function parseMapPlaces(raw: unknown): MapPlace[] {
	if (typeof raw !== "object" || raw === null) return [];
	const list = (raw as { places?: unknown }).places;
	if (!Array.isArray(list)) return [];
	const out: MapPlace[] = [];
	for (const p of list) {
		if (typeof p !== "object" || p === null) continue;
		const r = p as Record<string, unknown>;
		const { kind, slug, name, lat, lng } = r;
		if (kind !== "community" && kind !== "city") continue;
		if (typeof slug !== "string" || typeof name !== "string") continue;
		if (typeof lat !== "number" || !Number.isFinite(lat)) continue;
		if (typeof lng !== "number" || !Number.isFinite(lng)) continue;
		out.push({ kind, slug, name, lat, lng });
	}
	return out;
}

export function clusterPlaces(
	places: readonly MapPlace[],
	region: MapRegion,
	mapSize: { w: number; h: number },
	cellPx = 72,
): PlaceCluster[] {
	if (mapSize.w <= 0 || mapSize.h <= 0) return [];
	const cellLat = (region.latitudeDelta * cellPx) / mapSize.h;
	const cellLng = (region.longitudeDelta * cellPx) / mapSize.w;
	const cells = new Map<string, MapPlace[]>();
	for (const p of places) {
		const key = `${Math.floor(p.lat / cellLat)}:${Math.floor(p.lng / cellLng)}`;
		const cell = cells.get(key);
		if (cell) cell.push(p);
		else cells.set(key, [p]);
	}
	return [...cells].map(([key, members]) => {
		const lat = members.reduce((s, p) => s + p.lat, 0) / members.length;
		const lng = members.reduce((s, p) => s + p.lng, 0) / members.length;
		const only = members.length === 1 ? members[0] : undefined;
		const lats = members.map((p) => p.lat);
		const lngs = members.map((p) => p.lng);
		return {
			key,
			lat,
			lng,
			count: members.length,
			spanLat: Math.max(...lats) - Math.min(...lats),
			spanLng: Math.max(...lngs) - Math.min(...lngs),
			...(only ? { name: only.name } : {}),
		};
	});
}

/** The mark nearest a tap, within `radiusPt` screen points, or none. */
export function clusterAt(
	clusters: readonly PlaceCluster[],
	tap: { latitude: number; longitude: number },
	region: MapRegion,
	mapSize: { w: number; h: number },
	radiusPt = 44,
): PlaceCluster | undefined {
	let best: { c: PlaceCluster; d: number } | undefined;
	for (const c of clusters) {
		const d = Math.hypot(
			((c.lng - tap.longitude) / region.longitudeDelta) * mapSize.w,
			((c.lat - tap.latitude) / region.latitudeDelta) * mapSize.h,
		);
		if (d <= radiusPt && (!best || d < best.d)) best = { c, d };
	}
	return best?.c;
}

/**
 * Where a tap on a mark takes the map: its members with room around them,
 * but always at least `minStep`× closer than now (a tight group still opens
 * up) and never closer than `floorDelta` — the city band, where the
 * community dots themselves are drawn. Keeps the current aspect.
 */
export function zoomRegionFor(
	c: PlaceCluster,
	current: MapRegion,
	floorDelta = 0.2,
	minStep = 3,
): MapRegion {
	const aspect = current.longitudeDelta / current.latitudeDelta;
	const fit = Math.max(c.spanLat, c.spanLng / aspect) * 1.6;
	const latitudeDelta = Math.max(
		floorDelta,
		Math.min(fit, current.latitudeDelta / minStep),
	);
	return {
		latitude: c.lat,
		longitude: c.lng,
		latitudeDelta,
		longitudeDelta: latitudeDelta * aspect,
	};
}
