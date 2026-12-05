/**
 * The page after a community's film (phase663) — what
 * `/api/mobile/community/<id>/around` sends, read defensively: a malformed
 * place is dropped, never drawn half-filled.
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

export interface Around {
	community: { name: string; lat?: number; lng?: number };
	kinds: AroundKind[];
	/** Where the film's end card begins, 0..1 — where the card stops it (phase668). */
	endCardAt?: number;
	/** The same mark on the whole film, which the community's page plays (phase680). */
	wholeEndCardAt?: number;
	/** The community's Resources links, for the page's third tab (phase686). */
	links?: AroundLink[];
	/** The places the film shows — on the map, not in the page's count (phase706). */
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

export function parseAround(raw: unknown): Around | null {
	if (typeof raw !== "object" || raw === null) return null;
	const r = raw as {
		community?: unknown;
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
	return {
		community: {
			name: c.name,
			...(num(c.lat) && num(c.lng) ? { lat: c.lat, lng: c.lng } : {}),
		},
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

/** The map's frame: every place and the community, with a margin. */
export function aroundRegion(around: Around): {
	latitude: number;
	longitude: number;
	latitudeDelta: number;
	longitudeDelta: number;
} | null {
	const pts = mapPlaces(around).map((p) => ({ lat: p.lat, lng: p.lng }));
	const { lat, lng } = around.community;
	if (lat !== undefined && lng !== undefined) pts.push({ lat, lng });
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
		latitudeDelta: Math.max(0.02, (maxLat - minLat) * 1.35),
		longitudeDelta: Math.max(0.02, (maxLng - minLng) * 1.35),
	};
}
