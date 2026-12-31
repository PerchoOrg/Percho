/**
 * The places Search's Where names (phase1602): every metro area and every city
 * with a card, of its film or of its photographs, wherever in the country.
 *
 * Owner, 2026-12-31: 「在哪里filtering 全是亚特兰大 这不对 / 要侧重亚特兰大 但是整体
 * 要open to all」, then "A" off `/demos/where-v1`. Until then Where was made of
 * the filmed communities' own cities, and those are Atlanta's.
 *
 * The filmed come with the pool, the rest from `/api/mobile/map/basic`
 * (`useBasicNames`). Each is an entry of the result too, `FinderPlace` with a
 * `level`: chosen, it comes before the communities in it. A metro area with no
 * community of its own is found with its cities.
 *
 * PURE: no react / expo imports.
 */
import {
	type FinderFilters,
	type FinderPlace,
	areaKey,
	cityKey,
	commuteWords,
	partKey,
	whereLabel,
} from "@percho/shared/finder";
import {
	ATLANTA_AREA,
	REGION_LABEL,
	type Region,
	isRegion,
	regionOf,
} from "@percho/shared/regions";
import type { FeedPool } from "../feed/generate-feed";
import type { GeoUnit } from "../feed/geo-unit";
import { areaFeatures } from "../feed/place-score";
import { type PlaceLines, cityLines, moneyShort } from "../place/lines";
import type { SearchArea, SearchCity } from "./search-dto";
import { stateName } from "./states";
import { fold } from "./typed";

/** A city or a metro area as Where offers it, and as the result draws it. */
export interface PlaceEntry extends FinderPlace {
	level: "city" | "area";
	name: string;
	state: string;
	/** Its page, which is how a list knows a place (`openPlace`). */
	path: string;
	/** What choosing it puts in `FinderFilters.where`. */
	key: string;
	filmed: boolean;
	lines: PlaceLines;
	point?: { lat: number; lng: number };
	/** Small, for a row; and for a tile. */
	thumbUrl?: string;
	imageUrl?: string;
	/** Other names it is found by: a metro area's main cities and its states. */
	also: readonly string[];
	/** The states it is in: a metro area may be in several. */
	states: readonly string[];
}

/** A metro area with more to choose inside: Atlanta's parts, or its cities. */
export interface OpenArea {
	area: PlaceEntry;
	/** Those with a page, nearest its centre first; Atlanta is chosen by part. */
	cities: readonly PlaceEntry[];
}

export interface WherePlaces {
	/** Atlanta first. */
	open: readonly OpenArea[];
	/** Every metro area: the open ones, then the largest first. */
	areas: readonly PlaceEntry[];
	/** Every city with a card: the filmed, then the most homes sold first. */
	cities: readonly PlaceEntry[];
}

/** "Miami-Fort Lauderdale-West Palm Beach, FL": its cities, and its states. */
function censusName(name: string | undefined): {
	cities: string[];
	states: string[];
} {
	const [cities = "", states = ""] = (name ?? "").split(/,\s*/);
	return {
		cities: cities.split("-").filter(Boolean),
		states: states.split("-").filter(Boolean),
	};
}

function entryOf(
	level: "city" | "area",
	p: {
		slug: string;
		name: string;
		state: string;
		county?: string;
		glance?: GeoUnit["glance"];
		also?: string;
		price?: number;
	},
	rest: Pick<
		PlaceEntry,
		"features" | "filmed" | "point" | "thumbUrl" | "imageUrl"
	>,
): PlaceEntry {
	const lines = cityLines(p);
	const census = censusName(p.also);
	return {
		...rest,
		id: `${level}:${p.slug}`,
		level,
		city: level === "city" ? p.name : "",
		name: p.name,
		state: p.state,
		path: `/${level}/${p.slug}`,
		key: level === "city" ? cityKey(p.name, p.state) : areaKey(p.name, p.slug),
		lines: {
			...lines,
			...(level === "area" ? { where: p.state } : {}),
			...(p.price ? { price: moneyShort(p.price) } : {}),
		},
		...(level === "area" ? { area: p.slug } : {}),
		also: census.cities,
		states: [...new Set([p.state, ...census.states])],
	};
}

/** A film's frame cut for a row: a tenth of the whole one's weight. */
const frameSmall = (url: string): string =>
	/\/thumbnails\/thumbnail\.jpg\?/.test(url)
		? `${url}&width=160&height=160&fit=crop`
		: url;

const ofUnit = (level: "city" | "area", slug: string, u: GeoUnit) =>
	entryOf(
		level,
		{ ...u, slug },
		{
			features: areaFeatures(u),
			filmed: true,
			point: u.centroid,
			...(u.heroUrl
				? { thumbUrl: frameSmall(u.heroUrl), imageUrl: u.heroUrl }
				: {}),
		},
	);

function ofBasic(level: "city" | "area", p: SearchCity & SearchArea) {
	const { lat, lng, posterUrl, price } = p;
	const point =
		lat !== undefined && lng !== undefined ? { lat, lng } : undefined;
	const id = `area-${level}:${p.slug}`;
	return entryOf(level, p, {
		features: {
			id,
			kind: "area",
			unitId: `${level}:${p.slug}`,
			tags: [],
			...(point ? { point } : {}),
			...(price ? { price } : {}),
		},
		filmed: false,
		...(point ? { point } : {}),
		...(posterUrl
			? {
					thumbUrl: posterUrl,
					// The list's photograph is a small square.
					imageUrl: posterUrl.replace("/photo/square/", "/photo/full/"),
				}
			: {}),
	});
}

/** The metro area a city is in, by its unit's id; Atlanta's apart (`FinderPlace.area`). */
export function areaOfUnit(
	areas: FeedPool["areas"],
): (unitId: string | undefined) => string | undefined {
	const byUnit = new Map<string, string>();
	for (const { areaSlug, citySlugs = [] } of areas ?? []) {
		if (!areaSlug || areaSlug === ATLANTA_AREA) continue;
		for (const s of citySlugs) byUnit.set(`city:${s}`, areaSlug);
	}
	return (unitId) => (unitId ? byUnit.get(unitId) : undefined);
}

export function wherePlaces(
	pool: Pick<FeedPool, "communities" | "geoUnits" | "areas">,
	basic: { cities: readonly SearchCity[]; areas: readonly SearchArea[] },
): WherePlaces {
	const once = (list: PlaceEntry[]) => {
		const seen = new Set<string>();
		return list.filter((p) => !seen.has(p.path) && seen.add(p.path));
	};
	const areaOf = areaOfUnit(pool.areas);
	const withCommunities = new Set(
		pool.communities.map((c) => areaOf(c.geoUnitId)),
	);
	const cities = once([
		...pool.geoUnits.flatMap((u) =>
			u.citySlug ? [ofUnit("city", u.citySlug, u)] : [],
		),
		...basic.cities.map((c) => ofBasic("city", c)),
	]).map((c) => {
		// A metro area with no community of its own is found with its cities.
		const area = areaOf(c.id);
		return area && !withCommunities.has(area) ? { ...c, area } : c;
	});
	const byPath = new Map<string, PlaceEntry>(cities.map((c) => [c.path, c]));
	const open = (pool.areas ?? [])
		.flatMap((u): OpenArea[] => {
			if (!u.areaSlug) return [];
			const inside = (u.citySlugs ?? []).flatMap(
				(s) => byPath.get(`/city/${s}`) ?? [],
			);
			return [{ area: ofUnit("area", u.areaSlug, u), cities: inside }];
		})
		.sort(
			(a, b) =>
				Number(b.area.area === ATLANTA_AREA) -
				Number(a.area.area === ATLANTA_AREA),
		);
	return {
		open: open.filter((o) => o.area.area === ATLANTA_AREA || o.cities.length),
		areas: once([
			...open.map((o) => o.area),
			...basic.areas.map((a) => ofBasic("area", a)),
		]),
		cities,
	};
}

// ─── What Where says ─────────────────────────────────────────────────────────

/** A metro area as a cell says it: "Los Angeles", "Washington, D.C.". */
export const areaShort = (name: string): string =>
	name.replace(/^Greater /, "").replace(/, D\.C\. Area$/, ", D.C.");

/** Which of the chosen keys are inside a metro area, as its own page shows them. */
export function chosenInside(
	{ area, cities }: OpenArea,
	where: readonly string[],
): string[] {
	const own = new Set([area.key, ...cities.map((c) => c.key)]);
	return where.filter((key) =>
		area.area === ATLANTA_AREA
			? key === area.key || isRegion(key.slice(key.indexOf("|") + 1))
			: own.has(key),
	);
}

/** What is chosen inside a metro area, as its row says it; null for nothing. */
export function insideWords(
	open: OpenArea,
	filters: Pick<FinderFilters, "where" | "commute">,
): string | null {
	const chosen = chosenInside(open, filters.where);
	const drive =
		open.area.area === ATLANTA_AREA ? commuteWords(filters.commute) : null;
	const words = chosen.includes(open.area.key)
		? ["All of it"]
		: [...new Set(chosen.map(whereLabel))];
	return [...words, ...(drive ? [drive] : [])].join(", ") || null;
}

/** The metro areas by state, A to Z. */
export function areasByState(
	areas: readonly PlaceEntry[],
): { state: string; areas: PlaceEntry[] }[] {
	const by = new Map<string, PlaceEntry[]>();
	for (const a of areas) by.set(a.state, [...(by.get(a.state) ?? []), a]);
	return [...by]
		.map(([code, list]) => ({ state: stateName(code), areas: list }))
		.sort((a, b) => a.state.localeCompare(b.state));
}

// ─── Typed ───────────────────────────────────────────────────────────────────

/** A place the typed words name. */
export interface WhereRow {
	key: string;
	name: string;
	/** "Metro area · Texas", "City · Georgia". */
	sub: string;
	thumbUrl?: string;
}

/** Most rows typed words bring back. */
const ROWS = 30;
const NONE = 9;

/**
 * What the typed words name: a metro area by its name, a main city of it or a
 * state it is in ("Miami", "Texas", "TX"), a part of Atlanta, a city. A name
 * that starts with the words comes before one that has them further on; of
 * equals the metro area comes first.
 */
export function whereNamed(
	typed: string,
	{ areas, cities }: WherePlaces,
	communities: readonly FinderPlace[],
): WhereRow[] {
	const q = fold(typed);
	if (!q) return [];
	const rank = (name: string) => {
		const n = fold(name);
		return n.startsWith(q) ? 0 : ` ${n}`.includes(` ${q}`) ? 1 : NONE;
	};
	const rows: { rank: number; row: WhereRow }[] = [];
	const add = (r: number, row: WhereRow) => {
		if (r < NONE) rows.push({ rank: r, row });
	};
	for (const a of areas) {
		const state = Math.min(
			...a.states.map((s) => (fold(s) === q ? 0 : rank(stateName(s)))),
		);
		add(
			Math.min(
				...[a.name, areaShort(a.name), ...a.also].map(rank),
				state + 0.5,
			),
			{
				key: a.key,
				name: a.name,
				sub: `Metro area · ${stateName(a.state)}`,
				...(a.thumbUrl ? { thumbUrl: a.thumbUrl } : {}),
			},
		);
	}
	const parts = new Set(communities.map((c) => regionOf(c.features)));
	for (const [part, label] of Object.entries(REGION_LABEL)) {
		if (parts.has(part as Region)) {
			add(rank(label), {
				key: partKey(part as Region),
				name: label,
				sub: "Part of Greater Atlanta",
			});
		}
	}
	const seen = new Set<string>();
	const city = (name: string, state: string, thumbUrl?: string) => {
		const key = cityKey(name, state);
		if (seen.has(key.toLowerCase())) return;
		seen.add(key.toLowerCase());
		add(rank(name), {
			key,
			name,
			sub: `City · ${stateName(state)}`,
			...(thumbUrl ? { thumbUrl } : {}),
		});
	};
	for (const c of cities) city(c.name, c.state, c.thumbUrl);
	// A city with a community on film and no card of its own yet.
	for (const c of communities) if (c.state) city(c.city, c.state);
	return rows
		.sort((a, b) => a.rank - b.rank)
		.slice(0, ROWS)
		.map((r) => r.row);
}
