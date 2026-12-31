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
	/** A city's alone, for its card (phase1468); absent from an older server. */
	state?: string;
	county?: string;
	posterUrl?: string;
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
		const { state, county, posterUrl } = r;
		out.push({
			kind,
			slug,
			name,
			lat,
			lng,
			...(typeof state === "string" ? { state } : {}),
			...(typeof county === "string" ? { county } : {}),
			...(typeof posterUrl === "string" ? { posterUrl } : {}),
		});
	}
	return out;
}

/** What a mark is made from: a place with a point. */
type Placed = Pick<MapPlace, "name" | "lat" | "lng">;

export function clusterPlaces(
	places: readonly Placed[],
	region: MapRegion,
	mapSize: { w: number; h: number },
	cellPx = 72,
): PlaceCluster[] {
	if (mapSize.w <= 0 || mapSize.h <= 0) return [];
	const cellLat = (region.latitudeDelta * cellPx) / mapSize.h;
	const cellLng = (region.longitudeDelta * cellPx) / mapSize.w;
	const cells = new Map<string, Placed[]>();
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
export function clusterAt<C extends { lat: number; lng: number }>(
	clusters: readonly C[],
	tap: { latitude: number; longitude: number },
	region: MapRegion,
	mapSize: { w: number; h: number },
	radiusPt = 44,
): C | undefined {
	let best: { c: C; d: number } | undefined;
	for (const c of clusters) {
		const d = Math.hypot(
			((c.lng - tap.longitude) / region.longitudeDelta) * mapSize.w,
			((c.lat - tap.latitude) / region.latitudeDelta) * mapSize.h,
		);
		if (d <= radiusPt && (!best || d < best.d)) best = { c, d };
	}
	return best?.c;
}

/** The label of a name that opens (`PlaceNameMark`): half its height, a tracked capital's width, and what is left at each end. */
const LABEL_HALF_H = 11;
const LABEL_LETTER = 9;
const LABEL_END = 8;

/**
 * How far a tap fell from the label of a name that opens, in screen points: 0
 * on it, else the way to its edge. A label is a long thin thing: measured from
 * its middle, as a mark is, a tap on the end of "Peachtree Corners" would be 80
 * points off.
 */
export function offName(
	at: { name: string; lat: number; lng: number },
	tap: { latitude: number; longitude: number },
	region: MapRegion,
	mapSize: { w: number; h: number },
): number {
	const dx =
		(Math.abs(at.lng - tap.longitude) / region.longitudeDelta) * mapSize.w;
	const dy =
		(Math.abs(at.lat - tap.latitude) / region.latitudeDelta) * mapSize.h;
	return Math.hypot(
		Math.max(0, dx - (at.name.length * LABEL_LETTER) / 2 - LABEL_END),
		Math.max(0, dy - LABEL_HALF_H),
	);
}

/** Whether a name written at its point would run into the label of one that opens. */
export function runsInto(
	name: { name: string; lat: number; lng: number },
	label: { name: string; lat: number; lng: number },
	region: MapRegion,
	mapSize: { w: number; h: number },
): boolean {
	// Half of each: a label as long as the two together, to the name's middle.
	const both = { ...label, name: label.name + name.name };
	return (
		offName(
			both,
			{ latitude: name.lat, longitude: name.lng },
			region,
			mapSize,
		) < 8
	);
}

/** From the middle of a count's dot to the middle of a label under it, and further where the dot's own name is between. */
const UNDER_DOT = 24;
const UNDER_NAMED = 40;

/**
 * Where a metro area's name is written while the map shows counts: under the
 * count nearest its middle, which it would otherwise lie across. Its own point
 * when no count is near.
 */
export function underNearestCount(
	at: { lat: number; lng: number },
	clusters: readonly PlaceCluster[],
	region: MapRegion,
	mapSize: { w: number; h: number },
	/** A dot that is one place has its name under it (`CountMark`). */
	named: boolean,
): { lat: number; lng: number } {
	const near = clusterAt(
		clusters,
		{ latitude: at.lat, longitude: at.lng },
		region,
		mapSize,
		72,
	);
	if (!near) return { lat: at.lat, lng: at.lng };
	const down = named && near.name ? UNDER_NAMED : UNDER_DOT;
	return {
		lat: near.lat - (down * region.latitudeDelta) / mapSize.h,
		lng: near.lng,
	};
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

/** Greater Atlanta, about a hundred miles across. */
const ATLANTA = { lat: 33.9, lng: -84.3, spanLat: 1.6, spanLng: 1.9 };
/** The closest a map opens on one place, and the room left around several. */
const AROUND_MIN = 0.08;
const AROUND_ROOM = 1.25;

/**
 * The region that holds these places (phase1132, Send picks' map). Atlanta's
 * alone when any is there: one community filmed on the coast would open the
 * map on half of two states. With none, Atlanta.
 */
export function regionAround(
	places: readonly { lat: number; lng: number }[],
): MapRegion {
	const here = places.filter(
		(p) =>
			Math.abs(p.lat - ATLANTA.lat) <= ATLANTA.spanLat / 2 &&
			Math.abs(p.lng - ATLANTA.lng) <= ATLANTA.spanLng / 2,
	);
	const of = here.length > 0 ? here : places;
	if (of.length === 0) {
		return {
			latitude: ATLANTA.lat,
			longitude: ATLANTA.lng,
			latitudeDelta: ATLANTA.spanLat / 2,
			longitudeDelta: ATLANTA.spanLng / 2,
		};
	}
	const lats = of.map((p) => p.lat);
	const lngs = of.map((p) => p.lng);
	const [south, north] = [Math.min(...lats), Math.max(...lats)];
	const [west, east] = [Math.min(...lngs), Math.max(...lngs)];
	return {
		latitude: (south + north) / 2,
		longitude: (west + east) / 2,
		latitudeDelta: Math.max(AROUND_MIN, (north - south) * AROUND_ROOM),
		longitudeDelta: Math.max(AROUND_MIN, (east - west) * AROUND_ROOM),
	};
}

/** What lies over the edges of the map, in points: no place is put under it. */
export interface MapEdges {
	top: number;
	right: number;
	bottom: number;
	left: number;
}

/** The closest a map goes in on one found place: a few streets around it. */
const HOLD_MIN = 0.05;
/** And on a found metro area: its point is a downtown, not a street (phase1554). */
export const HOLD_AREA = 0.55;

/**
 * The region that puts these points inside a map of `mapSize`, clear of what
 * lies over its edges (phase1500). Null for none. Reckoned here and not by
 * `fitToCoordinates`: what the map shows next is read off the region, and the
 * map does not always say where a move of ours ended.
 */
export function regionHolding(
	points: readonly { lat: number; lng: number }[],
	mapSize: { w: number; h: number },
	edges: MapEdges,
	closest: number = HOLD_MIN,
): MapRegion | null {
	const clearW = mapSize.w - edges.left - edges.right;
	const clearH = mapSize.h - edges.top - edges.bottom;
	if (points.length === 0 || clearW <= 0 || clearH <= 0) return null;
	const lats = points.map((p) => p.lat);
	const lngs = points.map((p) => p.lng);
	const [south, north] = [Math.min(...lats), Math.max(...lats)];
	const [west, east] = [Math.min(...lngs), Math.max(...lngs)];
	const midLat = (south + north) / 2;
	// A degree of longitude is this much of a degree of latitude here.
	const squeeze = Math.cos((midLat * Math.PI) / 180);
	/** Degrees of latitude to a point of the screen, the larger of the two ways. */
	const perPt = Math.max(
		(north - south) / clearH,
		((east - west) * squeeze) / clearW,
		closest / mapSize.h,
	);
	return {
		latitude: midLat + ((edges.top - edges.bottom) / 2) * perPt,
		longitude:
			(west + east) / 2 + (((edges.right - edges.left) / 2) * perPt) / squeeze,
		latitudeDelta: perPt * mapSize.h,
		longitudeDelta: (perPt * mapSize.w) / squeeze,
	};
}

/**
 * Found places as the map draws them (phase1500): each on its own where it has
 * room, and those that would lie over each other as one count. The one whose
 * card is up always stands alone.
 */
export function standingApart<P extends Placed>(
	places: readonly P[],
	region: MapRegion,
	mapSize: { w: number; h: number },
	up?: (p: P) => boolean,
): { alone: P[]; groups: PlaceCluster[] } {
	const held = up ? places.filter(up) : [];
	const rest = up ? places.filter((p) => !up(p)) : places;
	const clusters = clusterPlaces(rest, region, mapSize, 30);
	const single = new Set(
		clusters.flatMap((c) => (c.count === 1 ? [`${c.lat},${c.lng}`] : [])),
	);
	return {
		alone: [...held, ...rest.filter((p) => single.has(`${p.lat},${p.lng}`))],
		groups: clusters.filter((c) => c.count > 1),
	};
}

/** The places on the glass; `reach` past 1 takes some beyond its edges. */
export function placesInView<P extends { lat: number; lng: number }>(
	places: readonly P[],
	region: MapRegion,
	reach = 1,
): P[] {
	return places.filter(
		(p) =>
			Math.abs(p.lat - region.latitude) <= (region.latitudeDelta / 2) * reach &&
			Math.abs(p.lng - region.longitude) <= (region.longitudeDelta / 2) * reach,
	);
}

/** The `n` places nearest the middle of the map, nearest first. */
export function nearestTo<P extends { lat: number; lng: number }>(
	places: readonly P[],
	region: MapRegion,
	n: number,
): P[] {
	const off = (p: P) =>
		Math.hypot(
			(p.lat - region.latitude) / region.latitudeDelta,
			(p.lng - region.longitude) / region.longitudeDelta,
		);
	return [...places].sort((a, b) => off(a) - off(b)).slice(0, n);
}

/** Which side of its dot a name stands on. */
export type NameSide = "below" | "right" | "left" | "above";

/**
 * A filmed community's name, in small letters of 13 pt (`CommunityMark`): the
 * widest it runs under or over its photograph and beside it, a line of it, the
 * most lines (the longest live name takes three: none is cut), and how far from
 * the middle of the photograph it stands.
 */
export const NAME_W = 108;
export const NAME_BESIDE_W = 100;
export const NAME_LINE = 15;
export const NAME_LINES = 3;
export const NAME_OFF: Record<NameSide, number> = {
	below: 16,
	right: 17,
	left: 17,
	above: 15,
};
/** Between two names: nearer than this one under the other, they read as one. */
const NAME_AIR = 6;
/** How near the middle of a dot a name may run: a photograph's, and a small dot's, which a name's halo is carried over. */
const PHOTO_KEEP = 12;
const DOT_KEEP = 9;
/**
 * What else a mark may be (phase1566): a community with no film, a small point
 * with its name in small letters nearer under it; a city or metro area with
 * none, the same in capitals (`BasicMark`); a school, whose name is to the
 * right of its dot; the label of a name that opens (`PlaceNameMark`).
 */
type DrawnAs = "photo" | "point" | "place" | "school" | "label";
/** What gives way to what: no name of a film's is moved by a school, nor a school's by a point. */
const RANK: Record<DrawnAs, number> = {
	photo: 0,
	label: 0,
	place: 0,
	school: 1,
	point: 2,
};
const BASIC_R = 6;
const BASIC_W = 108;
const BASIC_LINE = 14;
const BASIC_SIZE = 12;
/** A tracked capital, 12 pt. */
const CAPITAL = 9.2;
/** A school's name: how far right of its dot it begins, and the most it runs (`SchoolMarker`). */
const BESIDE = 10;
const BESIDE_W = 96;

/** How wide a letter is in the phone's face, 13 pt semibold: these, a capital, any other. */
const LETTERS: readonly [string, number][] = [
	[" ijlI|.,'’/", 3.7],
	["frt-()", 5.2],
	["mwMW", 11.7],
];
const letterW = (c: string): number =>
	LETTERS.find(([of]) => of.includes(c))?.[1] ?? (/[A-Z&]/.test(c) ? 9.3 : 7.7);

/**
 * A name as it is broken into lines no wider than `max`: its widest line, and
 * how many. The letters are only reckoned, so a name that comes out near `max`
 * may break or may not: it is given the room of both.
 */
function laid(
	name: string,
	max: number,
	size = 13,
): { w: number; lines: number } {
	const wide = (t: string) =>
		([...t].reduce((sum, c) => sum + letterW(c), 0) * size) / 13;
	const inLines = (room: number) => {
		const lines: string[] = [];
		for (const word of name.split(" ")) {
			const line = lines.length > 0 ? `${lines.at(-1)} ${word}` : word;
			if (lines.length > 0 && wide(line) <= room)
				lines[lines.length - 1] = line;
			else lines.push(word);
		}
		return lines;
	};
	const either = [inLines(max * 0.96), inLines(max * 1.05)];
	return {
		w: Math.min(max, Math.max(...either.flat().map(wide))),
		lines: Math.min(NAME_LINES, Math.max(...either.map((l) => l.length))),
	};
}

type Box = { l: number; r: number; t: number; b: number };
/** How much of one lies on the other, in square points. */
const shared = (a: Box, b: Box): number =>
	Math.max(0, Math.min(a.r, b.r) - Math.max(a.l, b.l)) *
	Math.max(0, Math.min(a.b, b.b) - Math.max(a.t, b.t));
const over = (a: Box, b: Box) => shared(a, b) > 0;
/** Two names with too little between them. */
const near = (a: Box, b: Box) =>
	over(
		{
			l: a.l - NAME_AIR,
			r: a.r + NAME_AIR,
			t: a.t - NAME_AIR,
			b: a.b + NAME_AIR,
		},
		b,
	);
const boxAt = (l: number, t: number, w: number, h: number): Box => ({
	l,
	r: l + w,
	t,
	b: t + h,
});

/** A name the map writes: its side, and the room it takes, in the map's own points. */
export interface WrittenName {
	side: NameSide;
	box: Box;
}

/** The places a name may stand, the best first. */
function standings(
	name: string,
	as: DrawnAs,
	x: number,
	y: number,
): [WrittenName, ...WrittenName[]] {
	if (as === "photo") {
		const under = laid(name, NAME_W);
		const beside = laid(name, NAME_BESIDE_W);
		const at = (side: NameSide): WrittenName => {
			const { w, lines } =
				side === "below" || side === "above" ? under : beside;
			const h = lines * NAME_LINE;
			const off = NAME_OFF[side];
			const l =
				side === "right" ? x + off : side === "left" ? x - off - w : x - w / 2;
			const t =
				side === "below" ? y + off : side === "above" ? y - off - h : y - h / 2;
			// A little air at its ends; the letters do not fill their line.
			return { side, box: boxAt(l - 1, t + 1, w + 2, h - 2) };
		};
		return [at("below"), at("right"), at("left"), at("above")];
	}
	if (as === "school") {
		const { w, lines } = laid(name, BESIDE_W, BASIC_SIZE);
		const h = lines * BASIC_LINE;
		return [{ side: "right", box: boxAt(x, y - h / 2, BESIDE + w, h) }];
	}
	if (as === "point") {
		const { w, lines } = laid(name, BASIC_W, BASIC_SIZE);
		return [
			{
				side: "below",
				box: boxAt(x - w / 2, y + BASIC_R, w, lines * BASIC_LINE),
			},
		];
	}
	const long = name.length * CAPITAL;
	if (as === "label") {
		const w = long + LABEL_END * 2;
		return [
			{
				side: "below",
				box: boxAt(x - w / 2, y - LABEL_HALF_H, w, LABEL_HALF_H * 2),
			},
		];
	}
	const w = Math.min(long, BASIC_W);
	const h = BASIC_LINE * (long > BASIC_W ? 2 : 1);
	return [{ side: "below", box: boxAt(x - w / 2, y + BASIC_R, w, h) }];
}

/** A place in the map's own points: from the world's corner, not the screen's, so a pan changes none. */
const onMap = (
	p: { lat: number; lng: number },
	region: MapRegion,
	mapSize: { w: number; h: number },
) => ({
	x: (p.lng / region.longitudeDelta) * mapSize.w,
	y: (-p.lat / region.latitudeDelta) * mapSize.h,
});

/**
 * Whose names there is room for, and on which side of the dot (phase1132; the
 * sides, phase1573: A of `/demos/map-names-v1`). A name is written when it lies
 * over no other dot's middle and no name already written: under its dot, else
 * right of it, left, above, else not at all. In the order given, so what
 * matters most comes first; the same places at the same zoom give the same
 * names, so a pan does not reshuffle them.
 *
 * A dot of a lower rank is in no name's way: where a name comes to lie on it,
 * it is not to be drawn (`nameOver`).
 */
export function namesThatFit(
	places: readonly {
		id: string;
		name: string;
		lat: number;
		lng: number;
		/** What it is drawn as; a photograph when not said. */
		as?: DrawnAs;
	}[],
	region: MapRegion,
	mapSize: { w: number; h: number },
	{
		always = 0,
		nameless = true,
		up = null,
	}: {
		/** The first so many are drawn whatever lies under them: their room is taken. */
		always?: number;
		/** False where a place with no room for its name is not drawn at all: then its dot is in no name's way. */
		nameless?: boolean;
		/** The one whose card is up has its name always: where there is no room, those in its way give theirs up. */
		up?: string | null;
	} = {},
): Map<string, WrittenName> {
	const at = places.map((p) => {
		const as = p.as ?? "photo";
		const { x, y } = onMap(p, region, mapSize);
		const keep = as === "photo" ? PHOTO_KEEP : DOT_KEEP;
		const dot = boxAt(x - keep, y - keep, keep * 2, keep * 2);
		return { id: p.id, name: p.name, as, rank: RANK[as], x, y, dot };
	});
	type Mark = (typeof at)[number];
	const clash = nameless ? near : over;
	const written: { rank: number; box: Box }[] = [];
	const out = new Map<string, WrittenName>();
	/** Under a name of a higher rank: not to be drawn. */
	const covered = (m: Mark) =>
		written.some((w) => w.rank < m.rank && over(w.box, m.dot));
	/** How much of the dots it must keep off a name would lie on. */
	const onDots = (box: Box, m: Mark): number =>
		at.reduce(
			(sum, o) =>
				o.id !== m.id &&
				o.rank <= m.rank &&
				(nameless || out.has(o.id)) &&
				over(o.dot, box) &&
				!covered(o)
					? sum + shared(o.dot, box)
					: sum,
			0,
		);
	for (const [i, m] of at.entries()) {
		if (!m.name || covered(m)) continue;
		const sides = standings(m.name, m.as, m.x, m.y);
		const put =
			i < always
				? sides[0]
				: sides.find(
						({ box }) =>
							!written.some(
								(w) => clash(w.box, box) || (!nameless && over(w.box, m.dot)),
							) && onDots(box, m) === 0,
					);
		if (!put) continue;
		written.push({ rank: m.rank, box: put.box });
		out.set(m.id, put);
	}
	const asked =
		up === null || out.has(up) ? undefined : at.find((m) => m.id === up);
	if (asked?.name) {
		const sides = standings(asked.name, asked.as, asked.x, asked.y);
		const [below, ...others] = sides;
		const put = others.reduce(
			(best, n) => (onDots(n.box, asked) < onDots(best.box, asked) ? n : best),
			below,
		);
		const first = new Set(places.slice(0, always).map((p) => p.id));
		for (const [id, n] of out) {
			if (first.has(id)) continue;
			if (clash(n.box, put.box) || over(n.box, asked.dot)) out.delete(id);
		}
		out.set(asked.id, put);
	}
	return out;
}

/**
 * Whose name lies on a point of the map, or within `reach` of it, the nearest;
 * a place's own is not looked at when it is given as `but`.
 */
export function nameOver(
	names: ReadonlyMap<string, WrittenName>,
	at: { lat: number; lng: number },
	region: MapRegion,
	mapSize: { w: number; h: number },
	reach: number,
	but?: string,
): string | undefined {
	const { x, y } = onMap(at, region, mapSize);
	let best: { id: string; d: number } | undefined;
	for (const [id, { box }] of names) {
		if (id === but) continue;
		const d = Math.hypot(
			Math.max(0, box.l - x, x - box.r),
			Math.max(0, box.t - y, y - box.b),
		);
		if (d <= reach && (!best || d < best.d)) best = { id, d };
	}
	return best?.id;
}

/** How far apart a count and a tick stand, middle to middle. */
const TICK_CLEAR = 32;

/** The counts moved aside, east or west, where a picked place's tick would cover them. */
export function clearOfTicks<C extends { lat: number; lng: number }>(
	counts: readonly C[],
	ticks: readonly { lat: number; lng: number }[],
	region: MapRegion,
	mapSize: { w: number; h: number },
): C[] {
	const ptLng = region.longitudeDelta / mapSize.w;
	const ptLat = region.latitudeDelta / mapSize.h;
	return counts.map((c) => {
		const t = ticks.find(
			(k) =>
				Math.abs(k.lng - c.lng) < TICK_CLEAR * ptLng &&
				Math.abs(k.lat - c.lat) < 26 * ptLat,
		);
		if (!t) return c;
		const side = c.lng < t.lng ? -1 : 1;
		return { ...c, lng: t.lng + side * TICK_CLEAR * ptLng };
	});
}
