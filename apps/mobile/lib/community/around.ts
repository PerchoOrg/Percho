/**
 * The page after a community's film (phase663) — what
 * `/api/mobile/community/<id>/around` sends, read defensively: a malformed
 * place is dropped, never drawn half-filled. A city's film ends on the same
 * page (phase714): `/api/mobile/city/<slug>/around` sends the same answer with
 * `scope: "city"` and the city's `region`.
 */

export interface AroundPlace {
	id: string;
	name: string;
	distance: string;
	lat: number;
	lng: number;
	photoUrl: string;
	/** The places inside this one — a centre's shops and restaurants (phase673). */
	alsoHere?: string[];
	/** What it is, in words — "Supermarket" (phase676). */
	type?: string;
	rating?: number;
	reviews?: number;
	/** Google's own one-line description, when it has one. */
	summary?: string;
}

/**
 * "★ 4.5 on Google reviews" — the rating line under a picked place. Whose
 * rating it is, and no count: the reviews themselves are not shown (owner
 * 2026-12-05: 「写清楚Google review 去掉xx reviews since we dont show them」).
 */
export function ratingLine(p: Pick<AroundPlace, "rating">): string | null {
	if (!p.rating) return null;
	return `★ ${p.rating.toFixed(1)} on Google reviews`;
}

/**
 * The view that holds the community and one place, with room round them and
 * the pair sitting above the card at the map's foot (phase698). A map opened
 * on the place alone showed a dot and "0.7 mi" with nothing to measure from
 * (owner: 「是单独的一个点 不够直观 下面的距离数据是相对community的」).
 */
export function pairRegion(
	a: { lat: number; lng: number },
	b: { lat: number; lng: number },
): {
	latitude: number;
	longitude: number;
	latitudeDelta: number;
	longitudeDelta: number;
} {
	const latitudeDelta = Math.max(0.012, Math.abs(a.lat - b.lat) * 2.4);
	const longitudeDelta = Math.max(0.012, Math.abs(a.lng - b.lng) * 1.8);
	return {
		// South of the midpoint, so the pair is in the upper part of the map.
		latitude: (a.lat + b.lat) / 2 - latitudeDelta * 0.14,
		longitude: (a.lng + b.lng) / 2,
		latitudeDelta,
		longitudeDelta,
	};
}

/** "Regal Avalon, Rumi's Kitchen +1" — what a centre holds, in one short line. */
export function alsoHereLine(
	names: readonly string[] | undefined,
	shown = 2,
): string | null {
	if (!names?.length) return null;
	const head = names.slice(0, shown).join(", ");
	return names.length > shown ? `${head} +${names.length - shown}` : head;
}

export interface AroundKind {
	key: string;
	label: string;
	places: AroundPlace[];
}

/** A place a city is measured against: Downtown Atlanta, the airport. */
export interface AroundAnchor {
	name: string;
	lat: number;
	lng: number;
	miles?: number;
	/** The drive, in minutes: on clear roads, then at rush hour. */
	minutes?: { min: number; max: number };
}

/** Where a city sits (phase714): its limits and what is around it. */
export interface CityRegion {
	/** The city limits, one ring; empty when the server has none. */
	limits: Array<{ lat: number; lng: number }>;
	anchors: AroundAnchor[];
	/** Nearby cities. */
	neighbours: Array<{ name: string; lat: number; lng: number }>;
}

/** The two levels of a city's map: the metro round it, and the city itself. */
export type AroundLevel = "region" | "city";

export interface MapFrame {
	latitude: number;
	longitude: number;
	latitudeDelta: number;
	longitudeDelta: number;
}

export interface Around {
	/** The place the page is about — a community, or a city under `scope`. */
	community: { name: string; lat?: number; lng?: number };
	/** Set when the place is a city; a community's answer has none. */
	scope?: "city";
	/** A city's limits, anchors and neighbours, for its map's Region level. */
	region?: CityRegion;
	kinds: AroundKind[];
	/** Where the film's end card begins, 0..1 — where the card stops it (phase668). */
	endCardAt?: number;
	/** The same mark on the whole film, which the community's page plays (phase680). */
	wholeEndCardAt?: number;
	/** The community's Resources links, for the page's third tab (phase686). */
	links?: AroundLink[];
	/**
	 * The film's places that are in no kind — on the map only. Since phase714
	 * the kinds hold the film's other places themselves.
	 */
	filmPlaces?: AroundPlace[];
}

export interface AroundLink {
	label: string;
	url: string;
	group?: string;
}

const str = (v: unknown): v is string => typeof v === "string" && v.length > 0;
const num = (v: unknown): v is number =>
	typeof v === "number" && Number.isFinite(v);

function parsePlace(p: unknown): AroundPlace[] {
	const x = (p ?? {}) as Record<string, unknown>;
	return str(x.id) &&
		str(x.name) &&
		str(x.distance) &&
		num(x.lat) &&
		num(x.lng) &&
		str(x.photoUrl)
		? [
				{
					id: x.id,
					name: x.name,
					distance: x.distance,
					lat: x.lat,
					lng: x.lng,
					photoUrl: x.photoUrl,
					...(Array.isArray(x.alsoHere) && x.alsoHere.every(str)
						? { alsoHere: x.alsoHere as string[] }
						: {}),
					...(str(x.type) ? { type: x.type } : {}),
					...(num(x.rating) ? { rating: x.rating } : {}),
					...(num(x.reviews) ? { reviews: x.reviews } : {}),
					...(str(x.summary) ? { summary: x.summary } : {}),
				},
			]
		: [];
}

function parsePoint(p: unknown): Array<{ lat: number; lng: number }> {
	const x = (p ?? {}) as { lat?: unknown; lng?: unknown };
	return num(x.lat) && num(x.lng) ? [{ lat: x.lat, lng: x.lng }] : [];
}

function parseNamed(
	p: unknown,
): Array<{ name: string; lat: number; lng: number }> {
	const name = ((p ?? {}) as { name?: unknown }).name;
	return str(name) ? parsePoint(p).map((at) => ({ name, ...at })) : [];
}

function parseAnchor(p: unknown): AroundAnchor[] {
	const x = (p ?? {}) as { miles?: unknown; minutes?: unknown };
	const m = (x.minutes ?? {}) as { min?: unknown; max?: unknown };
	return parseNamed(p).map((at) => ({
		...at,
		...(num(x.miles) && x.miles >= 0 ? { miles: x.miles } : {}),
		...(num(m.min) && num(m.max) && m.min > 0 && m.max >= m.min
			? { minutes: { min: m.min, max: m.max } }
			: {}),
	}));
}

/** Null when there is nothing in it to draw. */
function parseRegion(raw: unknown): CityRegion | null {
	if (typeof raw !== "object" || raw === null) return null;
	const r = raw as {
		limits?: unknown;
		anchors?: unknown;
		neighbours?: unknown;
	};
	const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
	const ring = list(r.limits).flatMap(parsePoint);
	const region: CityRegion = {
		// Fewer than three points enclose nothing.
		limits: ring.length >= 3 ? ring : [],
		anchors: list(r.anchors).flatMap(parseAnchor),
		neighbours: list(r.neighbours).flatMap(parseNamed),
	};
	return region.limits.length +
		region.anchors.length +
		region.neighbours.length >
		0
		? region
		: null;
}

export function parseAround(raw: unknown): Around | null {
	if (typeof raw !== "object" || raw === null) return null;
	const r = raw as {
		community?: unknown;
		scope?: unknown;
		region?: unknown;
		kinds?: unknown;
		endCardAt?: unknown;
		wholeEndCardAt?: unknown;
		links?: unknown;
		filmPlaces?: unknown;
	};
	const c = (r.community ?? {}) as {
		name?: unknown;
		lat?: unknown;
		lng?: unknown;
	};
	if (!str(c.name) || !Array.isArray(r.kinds)) return null;
	const kinds: AroundKind[] = [];
	for (const k of r.kinds) {
		const kind = (k ?? {}) as {
			key?: unknown;
			label?: unknown;
			places?: unknown;
		};
		if (!str(kind.key) || !str(kind.label) || !Array.isArray(kind.places))
			continue;
		const places = kind.places.flatMap(parsePlace);
		if (places.length) kinds.push({ key: kind.key, label: kind.label, places });
	}
	const links: AroundLink[] = [];
	for (const raw of Array.isArray(r.links) ? r.links : []) {
		const l = (raw ?? {}) as {
			label?: unknown;
			url?: unknown;
			group?: unknown;
		};
		// https only, as the Explore page's own links are.
		if (!str(l.label) || !str(l.url) || !l.url.startsWith("https://")) continue;
		links.push({
			label: l.label,
			url: l.url,
			...(str(l.group) ? { group: l.group } : {}),
		});
	}
	const filmPlaces = Array.isArray(r.filmPlaces)
		? r.filmPlaces.flatMap(parsePlace)
		: [];
	const region = r.scope === "city" ? parseRegion(r.region) : null;
	return {
		community: {
			name: c.name,
			...(num(c.lat) && num(c.lng) ? { lat: c.lat, lng: c.lng } : {}),
		},
		...(r.scope === "city" ? { scope: "city" as const } : {}),
		...(region ? { region } : {}),
		kinds,
		...(num(r.endCardAt) && r.endCardAt > 0 && r.endCardAt < 1
			? { endCardAt: r.endCardAt }
			: {}),
		...(num(r.wholeEndCardAt) && r.wholeEndCardAt > 0 && r.wholeEndCardAt < 1
			? { wholeEndCardAt: r.wholeEndCardAt }
			: {}),
		...(links.length > 0 ? { links } : {}),
		...(filmPlaces.length > 0 ? { filmPlaces } : {}),
	};
}

/** Every place, numbered in page order — the map's pins and its list agree. */
export function numberedPlaces(
	around: Around,
): Array<AroundPlace & { n: number; kind: string }> {
	let n = 0;
	return around.kinds.flatMap((k) =>
		k.places.map((p) => ({ ...p, kind: k.label, n: ++n })),
	);
}

/**
 * The page's title: "25 places nearby", or "25 places in Suwanee" for a city.
 * No "more" since phase714 — the count holds the film's own places too.
 */
export function aroundTitle(around: Around): string {
	const n = numberedPlaces(around).length;
	const places = `${n} ${n === 1 ? "place" : "places"}`;
	return around.scope === "city"
		? `${places} in ${around.community.name}`
		: `${places} nearby`;
}

/**
 * What a place's distance is measured from, for its card: "0.7 mi from
 * Avensong"; a city's are from its centre, "1.1 mi from downtown Suwanee".
 */
export function distanceFrom(
	around: Pick<Around, "community" | "scope">,
): string {
	return around.scope === "city"
		? `downtown ${around.community.name}`
		: around.community.name;
}

/** "49–74 min" beside an anchor: clear roads, then rush hour. */
export function driveLabel(minutes: { min: number; max: number }): string {
	return minutes.min === minutes.max
		? `${minutes.min} min`
		: `${minutes.min}–${minutes.max} min`;
}

/**
 * Every place the map draws: the page's, then the film's own (phase706; owner:
 * the film's places on the map too, drawn like the rest).
 */
export function mapPlaces(
	around: Around,
): Array<AroundPlace & { kind?: string }> {
	const shown = numberedPlaces(around);
	const ids = new Set(shown.map((p) => p.id));
	return [...shown, ...(around.filmPlaces ?? []).filter((p) => !ids.has(p.id))];
}

/** The view that holds every point, grown by `pad` and never under `min`. */
function frameOf(
	pts: ReadonlyArray<{ lat: number; lng: number }>,
	pad: { lat: number; lng: number },
	min: number,
): MapFrame | null {
	if (pts.length === 0) return null;
	const lats = pts.map((p) => p.lat);
	const lngs = pts.map((p) => p.lng);
	const minLat = Math.min(...lats);
	const maxLat = Math.max(...lats);
	const minLng = Math.min(...lngs);
	const maxLng = Math.max(...lngs);
	return {
		latitude: (minLat + maxLat) / 2,
		longitude: (minLng + maxLng) / 2,
		latitudeDelta: Math.max(min, (maxLat - minLat) * pad.lat),
		longitudeDelta: Math.max(min, (maxLng - minLng) * pad.lng),
	};
}

/** The map's frame: every place and the community, with a margin. */
export function aroundRegion(around: Around): MapFrame | null {
	const pts = mapPlaces(around).map((p) => ({ lat: p.lat, lng: p.lng }));
	const { lat, lng } = around.community;
	if (lat !== undefined && lng !== undefined) pts.push({ lat, lng });
	return frameOf(pts, { lat: 1.35, lng: 1.35 }, 0.02);
}

/**
 * A city map's Region level: the city — its centre and limits — and every
 * anchor. Wider than tall in its margin: the names hang beside their dots.
 */
export function regionFrame(around: Around): MapFrame | null {
	const region = around.region;
	if (!region) return null;
	const pts = [...region.limits, ...region.anchors];
	const { lat, lng } = around.community;
	if (lat !== undefined && lng !== undefined) pts.push({ lat, lng });
	return frameOf(pts, { lat: 1.3, lng: 1.6 }, 0.05);
}

/** A city map's own level: its limits. Null for a city without them. */
export function limitsFrame(region: CityRegion): MapFrame | null {
	return frameOf(region.limits, { lat: 1.2, lng: 1.2 }, 0.02);
}

/** How near, as shares of the frame, another dot is in a name's way. */
const LABEL_BAND = 0.08;
const LABEL_REACH = 0.3;

/**
 * Which side of its dot each point's name hangs on at the Region level: the
 * right, unless another point sits there and the left is clear — Perimeter
 * Center and MARTA Doraville are a few points apart on a phone.
 */
export function labelSides(
	points: ReadonlyArray<{ lat: number; lng: number }>,
	frame: MapFrame,
): Array<"left" | "right"> {
	const band = frame.latitudeDelta * LABEL_BAND;
	const reach = frame.longitudeDelta * LABEL_REACH;
	return points.map((p, i) => {
		const beside = points.filter(
			(q, j) => j !== i && Math.abs(q.lat - p.lat) < band,
		);
		const east = beside.some((q) => q.lng > p.lng && q.lng - p.lng < reach);
		const west = beside.some((q) => q.lng < p.lng && p.lng - q.lng < reach);
		return east && !west ? "left" : "right";
	});
}
