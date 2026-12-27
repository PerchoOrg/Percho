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
	/** Its street address, which with its name finds it on Google (phase1338). */
	address?: string;
	/** The communities near it, nearest first (phase1338). */
	near?: NearCommunity[];
}

/** A community near a place: what its card says of it, and how far it is from the place. */
export interface NearCommunity {
	slug: string;
	name: string;
	lat: number;
	lng: number;
	photoUrl: string;
	/** The card's own figure, the median price: "$725K". */
	price?: string;
	distance: string;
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

/**
 * A place on Google: its photos, reviews, hours and the way there, on one page.
 *
 * The search page, not Google Maps' own: without the Maps app a link to that
 * one says "the address is invalid" in the app's browser, and "better on the
 * app" over the place in Safari (seen on iOS 26.5, 2026-12-26).
 */
export function googleUrl(p: Pick<AroundPlace, "name" | "address">): string {
	const q = [p.name, p.address].filter(Boolean).join(", ");
	return `https://www.google.com/search?q=${encodeURIComponent(q)}`;
}

const dollars = (price: string): number =>
	Number.parseFloat(price.replace(/[$,]/g, "")) *
	(price.endsWith("M") ? 1_000_000 : price.endsWith("K") ? 1_000 : 1);

/** "$555K – $1M": the least and the most of the communities' prices. */
export function priceSpan(near: readonly NearCommunity[]): string | null {
	const prices = near
		.flatMap((c) => (c.price ? [c.price] : []))
		.sort((a, b) => dollars(a) - dollars(b));
	const [low, high] = [prices[0], prices[prices.length - 1]];
	if (!low || !high) return null;
	return low === high ? low : `${low} – ${high}`;
}

/** No closer than this, in degrees of longitude a point: a few streets. */
const CLOSEST = 0.00006;

/**
 * The view that puts `points` in the part of the map that can be seen — under
 * the title, over the opened card — with `pad` points round them. A map's own
 * fit knows nothing of what lies over it.
 */
export function frameBetween(
	points: ReadonlyArray<{ lat: number; lng: number }>,
	map: { width: number; height: number; top: number; bottom: number },
	pad = 44,
): MapFrame | null {
	const box = frameOf(points, { lat: 1, lng: 1 }, 0);
	if (!box) return null;
	const squash = Math.cos((box.latitude * Math.PI) / 180);
	const wide = Math.max(1, map.width - pad * 2);
	const tall = Math.max(1, map.bottom - map.top - pad * 2);
	const perPoint = Math.max(
		CLOSEST,
		box.longitudeDelta / wide,
		box.latitudeDelta / squash / tall,
	);
	const above = map.height / 2 - (map.top + map.bottom) / 2;
	return {
		latitude: box.latitude - above * perPoint * squash,
		longitude: box.longitude,
		latitudeDelta: perPoint * squash * map.height,
		longitudeDelta: perPoint * map.width,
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

/** Where a city sits (phase714): its limits and what it is measured against. */
export interface CityRegion {
	/** The city limits, one ring; empty when the server has none. */
	limits: Array<{ lat: number; lng: number }>;
	anchors: AroundAnchor[];
}

/** The two views of a city's map: the city itself, and the metro round it. */
export type AroundLevel = "city" | "region";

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
	/** A city's limits and anchors, for its map. */
	region?: CityRegion;
	kinds: AroundKind[];
	/** Where the film's end card begins, 0..1 — where the card stops it (phase668). */
	endCardAt?: number;
	/** The same mark on the whole film, which the community's page plays (phase680). */
	wholeEndCardAt?: number;
	/** The Stream uid `endCardAt` is measured on — the cut without the end card (phase770). */
	bodyUid?: string;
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

/** The communities the places name, by slug; a malformed one is not there. */
function parseNearCommunities(
	raw: unknown,
): Map<string, Omit<NearCommunity, "distance">> {
	const out = new Map<string, Omit<NearCommunity, "distance">>();
	for (const c of Array.isArray(raw) ? raw : []) {
		const x = (c ?? {}) as Record<string, unknown>;
		if (!str(x.slug) || !str(x.name) || !num(x.lat) || !num(x.lng)) continue;
		if (!str(x.photoUrl)) continue;
		out.set(x.slug, {
			slug: x.slug,
			name: x.name,
			lat: x.lat,
			lng: x.lng,
			photoUrl: x.photoUrl,
			...(str(x.price) ? { price: x.price } : {}),
		});
	}
	return out;
}

function parsePlace(
	p: unknown,
	communities: ReadonlyMap<string, Omit<NearCommunity, "distance">>,
): AroundPlace[] {
	const x = (p ?? {}) as Record<string, unknown>;
	const near = (Array.isArray(x.near) ? x.near : []).flatMap((n) => {
		const { slug, distance } = (n ?? {}) as Record<string, unknown>;
		const c = str(slug) ? communities.get(slug) : undefined;
		return c && str(distance) ? [{ ...c, distance }] : [];
	});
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
					...(str(x.address) ? { address: x.address } : {}),
					...(near.length > 0 ? { near } : {}),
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
	const r = raw as { limits?: unknown; anchors?: unknown };
	const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
	const ring = list(r.limits).flatMap(parsePoint);
	const region: CityRegion = {
		// Fewer than three points enclose nothing.
		limits: ring.length >= 3 ? ring : [],
		anchors: list(r.anchors).flatMap(parseAnchor),
	};
	return region.limits.length + region.anchors.length > 0 ? region : null;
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
		bodyUid?: unknown;
		links?: unknown;
		filmPlaces?: unknown;
		nearCommunities?: unknown;
	};
	const communities = parseNearCommunities(r.nearCommunities);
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
		const places = kind.places.flatMap((p) => parsePlace(p, communities));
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
		? r.filmPlaces.flatMap((p) => parsePlace(p, communities))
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
		...(str(r.bodyUid) ? { bodyUid: r.bodyUid } : {}),
		...(links.length > 0 ? { links } : {}),
		...(filmPlaces.length > 0 ? { filmPlaces } : {}),
	};
}

/**
 * Where a deck card stops its film for the page (phase770). PURE.
 *
 * `endCardAt` is measured on the cut without the end card. A card the deck
 * loaded before its community's film gained the page still holds the whole
 * film; stopped at the body's mark, that film had shown its name card for
 * three seconds (owner 2026-12-07: 「我还是能在app里看到名字在结尾页」). So the
 * card's own URL decides: the body's uid in it → `endCardAt`, any other film →
 * `wholeEndCardAt`. An answer without `bodyUid` (a server from before) keeps
 * the old reading.
 */
export function aroundStopAt(
	around: Around | null | undefined,
	videoUrl: string | undefined,
): number | undefined {
	if (!around || around.kinds.length === 0) return undefined;
	if (!around.bodyUid) return around.endCardAt;
	return videoUrl?.includes(around.bodyUid)
		? around.endCardAt
		: (around.wholeEndCardAt ?? around.endCardAt);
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

/**
 * The map's frame: every place and the community, with a margin — and a
 * city's limits. Phase715 held a city's anchors in it too, and with downtown
 * Atlanta in view the city was a few points wide and its pins a pile; they
 * are the Region view's now (`regionFrame`, phase717).
 */
export function aroundRegion(around: Around): MapFrame | null {
	const pts = mapPlaces(around).map((p) => ({ lat: p.lat, lng: p.lng }));
	const { lat, lng } = around.community;
	if (lat !== undefined && lng !== undefined) pts.push({ lat, lng });
	if (around.scope === "city" && around.region)
		pts.push(...around.region.limits);
	return frameOf(pts, { lat: 1.35, lng: 1.35 }, 0.02);
}

/**
 * A city map's Region view: its limits and every anchor. Wider than tall in
 * its margin — the names hang beside their dots. Null without anchors: there
 * is then no second view to switch to.
 */
export function regionFrame(around: Around): MapFrame | null {
	const region = around.scope === "city" ? around.region : undefined;
	if (!region || region.anchors.length === 0) return null;
	return frameOf(
		[...region.limits, ...region.anchors],
		{ lat: 1.3, lng: 1.6 },
		0.05,
	);
}

/** How near, as shares of the frame, another dot is in a name's way. */
const LABEL_BAND = 0.08;
const LABEL_REACH = 0.3;

/**
 * Which side of its dot each anchor's name hangs on: the right, unless
 * another sits there and the left is clear — Perimeter Center and MARTA
 * Doraville are a few points apart on a phone.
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
