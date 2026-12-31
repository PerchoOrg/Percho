/**
 * Which places with a basic card the map draws (phase1566): the ones with no
 * video tour, as small green points among the photographs of the filmed.
 *
 * Owner, 2026-12-30: 「有没有办法在地图上也能显示基本卡 … 又不要污染了其他视频卡」,
 * then A of the four on `/demos/map-basic-v1`: far out the map is the films'
 * alone; closer in, points, and a card only when one is tapped. There are
 * thirteen times as many of these as of films, so a point is drawn only where
 * it stands clear of every filmed place and of the points before it; going in
 * brings out the rest. The places come with the most homes sold first.
 *
 * PURE.
 */
import type { MapRegion } from "../schools/school-pins";

type At = { lat: number; lng: number };
type Size = { w: number; h: number };

/** Screen points between a point and what it keeps clear of, middle to middle. */
interface Room {
	/** Another point like it. */
	each: number;
	/** The photograph of a filmed place. */
	film: number;
}
/** From the homes' band, a few; at street zoom, nearly all. */
export const ROOM_HOMES: Room = { each: 44, film: 40 };
export const ROOM_STREET: Room = { each: 22, film: 30 };
/** A city or a metro area, of which there are fewer and whose name is for finding the way: nearer to a film's. */
export const ROOM_PLACES: Room = { each: 28, film: 25 };
/** From a school's dot, which is out at street zoom. */
const CLEAR_SCHOOL = 18;

/** How far apart two places stand on the glass, in screen points. */
function apart(a: At, b: At, region: MapRegion, mapSize: Size): number {
	return Math.hypot(
		((a.lng - b.lng) / region.longitudeDelta) * mapSize.w,
		((a.lat - b.lat) / region.latitudeDelta) * mapSize.h,
	);
}

/**
 * The points there is room for, in the order given. `up` is the one whose card
 * was asked for: it stays, whatever has come beside it.
 */
export function pointsWithRoom<P extends At & { path: string }>(
	places: readonly P[],
	films: readonly At[],
	schools: readonly At[],
	region: MapRegion,
	mapSize: Size,
	room: Room,
	up: string | null,
): P[] {
	const near = (p: P, q: At, pt: number) => apart(p, q, region, mapSize) < pt;
	const out: P[] = places.filter((p) => p.path === up);
	for (const p of places) {
		if (p.path === up) continue;
		if (films.some((f) => near(p, f, room.film))) continue;
		if (schools.some((s) => near(p, s, CLEAR_SCHOOL))) continue;
		if (out.some((o) => near(p, o, room.each))) continue;
		out.push(p);
	}
	return out;
}

/** A tap this near a point, and nearer to it than to any filmed place, is for it. */
const REACH = 40;

/** The point a tap is for, or none: between a point and a film, the nearer, and the film when they are as near. */
export function pointAt<P extends At>(
	points: readonly P[],
	films: readonly At[],
	tap: { latitude: number; longitude: number },
	region: MapRegion,
	mapSize: Size,
): P | undefined {
	const at = { lat: tap.latitude, lng: tap.longitude };
	const nearest = <Q extends At>(of: readonly Q[]) => {
		let best: { q: Q; d: number } | undefined;
		for (const q of of) {
			const d = apart(q, at, region, mapSize);
			if (!best || d < best.d) best = { q, d };
		}
		return best;
	};
	const point = nearest(points);
	if (!point || point.d > REACH) return undefined;
	const film = nearest(films);
	return film && film.d <= point.d ? undefined : point.q;
}
