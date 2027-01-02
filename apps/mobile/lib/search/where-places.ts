/**
 * The places Search's box names (phase1602): every metro area and every city
 * with a card, of its film or of its photographs, wherever in the country; and
 * since phase1653 a community, a school district and a high school beside them
 * (`/demos/search-live-v2`: the place is chosen in the box, and nowhere else).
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
	type FinderPlace,
	areaKey,
	cityKey,
	partKey,
	whereLabel,
} from "@percho/shared/finder";
import { type LiveHomes, schoolsOf } from "@percho/shared/finder-homes";
import {
	ATLANTA_AREA,
	REGION_LABEL,
	type Region,
	regionOf,
} from "@percho/shared/regions";
import type { CommunityCardV3 } from "../feed/card-types";
import type { FeedPool } from "../feed/generate-feed";
import type { GeoUnit } from "../feed/geo-unit";
import { areaFeatures, communityFeatures } from "../feed/place-score";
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
	imageUrl?: string;
	/** A smaller one for a card on the map, where there is one. */
	thumbUrl?: string;
	/** Other names it is found by: a metro area's main cities and its states. */
	also: readonly string[];
	/** The states it is in: a metro area may be in several. */
	states: readonly string[];
}

export interface WherePlaces {
	/** Every metro area: Atlanta, then those with a film, then the largest first. */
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
		"features" | "filmed" | "point" | "imageUrl" | "thumbUrl"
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

const ofUnit = (level: "city" | "area", slug: string, u: GeoUnit) =>
	entryOf(
		level,
		{ ...u, slug },
		{
			features: areaFeatures(u),
			filmed: true,
			point: u.centroid,
			...(u.heroUrl ? { imageUrl: u.heroUrl } : {}),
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
	const filmed = (pool.areas ?? [])
		.flatMap((u) => (u.areaSlug ? [ofUnit("area", u.areaSlug, u)] : []))
		.sort(
			(a, b) =>
				Number(b.area === ATLANTA_AREA) - Number(a.area === ATLANTA_AREA),
		);
	return {
		areas: once([...filmed, ...basic.areas.map((a) => ofBasic("area", a))]),
		cities,
	};
}

// ─── To tap ──────────────────────────────────────────────────────────────────

/** The parts of Atlanta as they are tapped, under "Parts of Atlanta". */
const PARTS: readonly [Region, string][] = [
	["north", "North"],
	["northeast", "Northeast"],
	["northwest", "Northwest"],
	["intown", "Intown"],
	["east", "East"],
	["south", "South"],
	["west", "West"],
];
/** The cities offered before a word is typed. */
const CITIES = 12;

export interface WhereChip {
	key: string;
	label: string;
}

/** What can be tapped with nothing typed: the parts of Atlanta, and the cities with the most communities. */
export function whereChips(communities: readonly FinderPlace[]): {
	parts: WhereChip[];
	cities: WhereChip[];
} {
	const parts = new Set(communities.map((c) => regionOf(c.features)));
	const count = new Map<string, number>();
	for (const c of communities) {
		if (!c.state) continue;
		const key = cityKey(c.city, c.state);
		count.set(key, (count.get(key) ?? 0) + 1);
	}
	return {
		parts: PARTS.filter(([part]) => parts.has(part)).map(([part, label]) => ({
			key: partKey(part),
			label,
		})),
		cities: [...count]
			.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
			.slice(0, CITIES)
			.map(([key]) => ({ key, label: whereLabel(key) })),
	};
}

// ─── Typed ───────────────────────────────────────────────────────────────────

/** A community with its name, which Where's keys do without. */
export interface NamedPlace extends FinderPlace {
	name: string;
}

/** The pool's communities as Filters read them where an agent chooses, in the order given. */
export function namedPlaces(
	cards: readonly CommunityCardV3[],
	areas: FeedPool["areas"],
): NamedPlace[] {
	const areaOf = areaOfUnit(areas);
	return cards.map((card) => {
		const area = areaOf(card.geoUnitId);
		return {
			id: card.id,
			name: card.name,
			city: card.city,
			...(card.state ? { state: card.state } : {}),
			...(area ? { area } : {}),
			features: communityFeatures(card),
		};
	});
}

/** What the typed words name. */
export interface WhereRow {
	/** A community's own id, else its key. */
	id: string;
	name: string;
	/** "Metro area · Texas", "City · Georgia", "High school · Cobb County". */
	sub: string;
	/** What it puts in Where. A community has none: it is opened, or picked. */
	key?: string;
}

/** Most rows typed words bring back. */
const ROWS = 20;
const NONE = 9;

/** A metro area as its own city says it: "Los Angeles", "Washington, D.C.". */
const areaShort = (name: string): string =>
	name.replace(/^Greater /, "").replace(/, D\.C\. Area$/, ", D.C.");

/**
 * What the typed words name: a part of Atlanta, a city, a high school, a school
 * district, a metro area by its name, a main city of it or a state it is in
 * ("Miami", "Texas", "TX"), a community. A name that starts with the words
 * comes before one that has them further on; of equals, in that order.
 */
export function whereNamed(
	typed: string,
	{ areas, cities }: WherePlaces,
	communities: readonly NamedPlace[],
	live: LiveHomes | null,
): WhereRow[] {
	const q = fold(typed);
	if (!q) return [];
	const rank = (name: string) => {
		const n = fold(name);
		return n.startsWith(q) ? 0 : ` ${n}`.includes(` ${q}`) ? 1 : NONE;
	};
	const rows: { rank: number; row: WhereRow }[] = [];
	const add = (r: number, after: number, row: WhereRow) => {
		if (r < NONE) rows.push({ rank: r + after, row });
	};
	const placed = (key: string, name: string, sub: string) => ({
		id: key,
		key,
		name,
		sub,
	});

	const parts = new Set(communities.map((c) => regionOf(c.features)));
	for (const [part] of PARTS) {
		const name = REGION_LABEL[part];
		if (parts.has(part))
			add(rank(name), 0, placed(partKey(part), name, "Part of Atlanta"));
	}
	const seen = new Set<string>();
	const city = (name: string, state: string) => {
		const key = cityKey(name, state);
		if (seen.has(key.toLowerCase())) return;
		seen.add(key.toLowerCase());
		add(rank(name), 0, placed(key, name, `City · ${stateName(state)}`));
	};
	for (const c of cities) city(c.name, c.state);
	// A city with a community on film and no card of its own yet.
	for (const c of communities) if (c.state) city(c.city, c.state);

	const schools = schoolsOf(communities, live ?? new Map());
	for (const { key, name, county } of schools.high)
		add(rank(name), 0.1, placed(key, name, `High school · ${county} County`));
	for (const key of schools.districts) {
		const name = whereLabel(key);
		add(rank(name), 0.2, placed(key, name, "School district"));
	}
	for (const a of areas) {
		const state = Math.min(
			...a.states.map((s) => (fold(s) === q ? 0 : rank(stateName(s)))),
		);
		add(
			Math.min(
				...[a.name, areaShort(a.name), ...a.also].map(rank),
				state + 0.5,
			),
			0.3,
			placed(a.key, a.name, `Metro area · ${stateName(a.state)}`),
		);
	}
	for (const c of communities)
		add(rank(c.name), 0.4, {
			id: c.id,
			name: c.name,
			sub: `Community · ${c.city}`,
		});

	return rows
		.sort((a, b) => a.rank - b.rank)
		.slice(0, ROWS)
		.map((r) => r.row);
}
