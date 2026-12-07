/**
 * The Search tab's finder (phase742): communities found by what a buyer can
 * say about them — where, what they cost, what kind of home, and the rest —
 * instead of one film at a time.
 *
 * Owner, 2026-12-06: 「主feed现在需要一个一个滑动看community 太多了 … 我们需要
 * 加一些filtering」, and of the four ways drawn on `/demos/community-filter-v2`:
 * 「用版本四」 — the feed untouched, Search the place to find. Design:
 * `docs/design/community-finder.md` §2.
 *
 * Everything here reads a community as the score does (`ItemFeatures` — its
 * card's price, grade and highway minutes, and `homeFacts`, what the homes
 * sold there are, from FMLS closed sales). A community whose sales were not
 * counted has no home facts and passes none of the conditions that ask for
 * them; where, price, grade and minutes still find it.
 *
 * Pure: the caller hands over the places.
 */
import {
	HOME_AMENITIES,
	type HomeAmenity,
	type HomeKind,
} from "@percho/shared/community-profile";
import { SCHOOL_GRADES } from "@percho/shared/glance";
import type { ItemFeatures } from "@percho/shared/recommend";

/** A community as the finder reads it. */
export interface FinderPlace {
	id: string;
	city: string;
	features: ItemFeatures;
}

/** When the homes were built, by the middle sale: the thirds the filmed places fall into. */
export type BuiltBand = "new" | "mid" | "old";
/** Home size by the middle sale, sq ft. */
export type SizeBand = "small" | "mid" | "large";
/** The association's dues by the month. */
export type DuesBand = "low" | "mid" | "high";

export interface FinderFilters {
	/** City names; any of them. */
	where: readonly string[];
	/** Dollars, either end open. */
	price: readonly [number | null, number | null] | null;
	/** Any of them. */
	kinds: readonly HomeKind[];
	/** The worst school grade taken, as an index into `SCHOOL_GRADES`. */
	grade: number | null;
	/** Minutes to the highway, at most. */
	minutes: number | null;
	/** All of them. */
	amenities: readonly HomeAmenity[];
	built: readonly BuiltBand[];
	size: readonly SizeBand[];
	dues: readonly DuesBand[];
}

export const NO_FILTERS: FinderFilters = {
	where: [],
	price: null,
	kinds: [],
	grade: null,
	minutes: null,
	amenities: [],
	built: [],
	size: [],
	dues: [],
};

export type FilterGroup = keyof FinderFilters;
/** The groups that hold several values. */
export type SeveralGroup =
	| "where"
	| "kinds"
	| "amenities"
	| "built"
	| "size"
	| "dues";

export const builtBand = (year: number): BuiltBand =>
	year >= 2020 ? "new" : year >= 2005 ? "mid" : "old";
export const sizeBand = (sqft: number): SizeBand =>
	sqft < 2500 ? "small" : sqft < 3500 ? "mid" : "large";
export const duesBand = (monthly: number): DuesBand =>
	monthly < 100 ? "low" : monthly < 200 ? "mid" : "high";

/** A lot this large, by the middle sale, is a "big lot": a third of an acre. */
const BIG_LOT_ACRES = 0.33;

/** One test per group; a group with nothing chosen passes everything. */
const TESTS: {
	[G in FilterGroup]: (
		p: FinderPlace,
		v: NonNullable<FinderFilters[G]>,
	) => boolean;
} = {
	where: (p, v) => v.includes(p.city),
	price: (p, [lo, hi]) => {
		const price = p.features.price;
		if (price === undefined) return false;
		return (lo === null || price >= lo) && (hi === null || price <= hi);
	},
	kinds: (p, v) => v.some((k) => p.features.homeKinds?.includes(k) ?? false),
	grade: (p, v) => p.features.grade !== undefined && p.features.grade <= v,
	minutes: (p, v) =>
		p.features.minutes !== undefined && p.features.minutes <= v,
	amenities: (p, v) =>
		v.every((a) => p.features.amenities?.includes(a) ?? false),
	built: (p, v) =>
		p.features.built !== undefined && v.includes(builtBand(p.features.built)),
	size: (p, v) =>
		p.features.homeSqft !== undefined &&
		v.includes(sizeBand(p.features.homeSqft)),
	dues: (p, v) =>
		p.features.dues !== undefined && v.includes(duesBand(p.features.dues)),
};

const GROUPS = Object.keys(TESTS) as FilterGroup[];

function isSet(value: FinderFilters[FilterGroup]): boolean {
	return value !== null && !(Array.isArray(value) && value.length === 0);
}

/** The groups a buyer has chosen something in. */
export function groupsOn(filters: FinderFilters): FilterGroup[] {
	return GROUPS.filter((g) => isSet(filters[g]));
}

/** How many of the chosen groups a place fails. */
export function misses(place: FinderPlace, filters: FinderFilters): number {
	let n = 0;
	for (const g of GROUPS) {
		const v = filters[g];
		if (!isSet(v)) continue;
		// Each group's test takes its own group's value; the map above pairs them.
		const test = TESTS[g] as (p: FinderPlace, v: unknown) => boolean;
		if (!test(place, v)) n += 1;
	}
	return n;
}

// ─── Kinds ───────────────────────────────────────────────────────────────────

/**
 * A kind of community: one word a buyer browses by, laid over the conditions.
 * Each is a fact about the homes sold there or what the association shares.
 */
export const FINDER_KINDS = [
	{ key: "all", label: "All" },
	{ key: "new", label: "New" },
	{ key: "swim", label: "Swim & tennis" },
	{ key: "golf", label: "Golf" },
	{ key: "gated", label: "Gated" },
	{ key: "lake", label: "On a lake" },
	{ key: "townhomes", label: "Townhomes" },
	{ key: "lots", label: "Big lots" },
	{ key: "dues", label: "Low dues" },
] as const;
export type FinderKind = (typeof FINDER_KINDS)[number]["key"];

const has = (p: FinderPlace, a: HomeAmenity) =>
	p.features.amenities?.includes(a) ?? false;

const KIND_TESTS: Record<FinderKind, (p: FinderPlace) => boolean> = {
	all: () => true,
	new: (p) =>
		p.features.built !== undefined && builtBand(p.features.built) === "new",
	swim: (p) => has(p, "pool") && has(p, "tennis"),
	golf: (p) => has(p, "golf"),
	gated: (p) => has(p, "gated"),
	lake: (p) => has(p, "lake"),
	townhomes: (p) => p.features.homeKinds?.includes("townhome") ?? false,
	lots: (p) =>
		p.features.lotAcres !== undefined && p.features.lotAcres >= BIG_LOT_ACRES,
	dues: (p) =>
		p.features.dues !== undefined && duesBand(p.features.dues) === "low",
};

// ─── Results ─────────────────────────────────────────────────────────────────

/** The places that pass every chosen condition and are of the kind, in the order given. */
export function findPlaces<P extends FinderPlace>(
	places: readonly P[],
	filters: FinderFilters,
	kind: FinderKind = "all",
): P[] {
	return places.filter((p) => KIND_TESTS[kind](p) && misses(p, filters) === 0);
}

/** How many places a result may fall short by and still be offered as "close". */
const NEAR_MAX = 6;

/**
 * When nothing passes: the places that miss one thing, the asked-for cities
 * first — never an empty page. Nothing to offer when no condition is set.
 */
export function nearPlaces<P extends FinderPlace>(
	places: readonly P[],
	filters: FinderFilters,
	kind: FinderKind = "all",
): P[] {
	let near = places.filter(
		(p) => KIND_TESTS[kind](p) && misses(p, filters) === 1,
	);
	// A kind with nothing close: the places that pass every condition and are
	// not of the kind — the kind being the one thing they miss.
	if (near.length === 0 && kind !== "all") {
		near = places.filter(
			(p) => !KIND_TESTS[kind](p) && misses(p, filters) === 0,
		);
	}
	const asked = filters.where;
	const inCity = (p: FinderPlace) => (asked.includes(p.city) ? 0 : 1);
	return [...near].sort((a, b) => inCity(a) - inCity(b)).slice(0, NEAR_MAX);
}

/**
 * How many places are left if `value` is chosen in `group`, the other groups
 * and the kind as they stand — the figure beside every option. In a group
 * that takes several (cities, kinds, bands) it is the count for that one
 * alone; among amenities, which narrow as they add up, it is with the ones
 * already chosen.
 */
export function countWith(
	places: readonly FinderPlace[],
	filters: FinderFilters,
	kind: FinderKind,
	group: "price",
	value: NonNullable<FinderFilters["price"]>,
): number;
export function countWith(
	places: readonly FinderPlace[],
	filters: FinderFilters,
	kind: FinderKind,
	group: "grade" | "minutes",
	value: number,
): number;
export function countWith<G extends SeveralGroup>(
	places: readonly FinderPlace[],
	filters: FinderFilters,
	kind: FinderKind,
	group: G,
	value: FinderFilters[G][number],
): number;
export function countWith(
	places: readonly FinderPlace[],
	filters: FinderFilters,
	kind: FinderKind,
	group: FilterGroup,
	value: unknown,
): number {
	const next: FinderFilters =
		group === "price" || group === "grade" || group === "minutes"
			? { ...filters, [group]: value }
			: group === "amenities"
				? {
						...filters,
						amenities: [
							...new Set([
								...filters.amenities,
								...HOME_AMENITIES.filter((a) => a === value),
							]),
						],
					}
				: { ...filters, [group]: [value] };
	return findPlaces(places, next, kind).length;
}

/** How many places are of each kind, the conditions as they stand. */
export function countOfKind(
	places: readonly FinderPlace[],
	filters: FinderFilters,
	kind: FinderKind,
): number {
	return findPlaces(places, filters, kind).length;
}

// ─── The price picker ────────────────────────────────────────────────────────

/**
 * The slider's stops, dollars: $100K apart to a million, then wider — as the
 * places' prices thin out. The last is "and up".
 */
export const PRICE_STOPS = [
	300_000, 400_000, 500_000, 600_000, 700_000, 800_000, 900_000, 1_000_000,
	1_250_000, 1_500_000, 4_000_000,
] as const;
const LAST_STOP = PRICE_STOPS.length - 1;

/** How many places are priced between each pair of stops, the other conditions as they stand. */
export function priceBars(
	places: readonly FinderPlace[],
	filters: FinderFilters,
	kind: FinderKind,
): number[] {
	const pool = findPlaces(places, { ...filters, price: null }, kind);
	return PRICE_STOPS.slice(0, -1).map((lo, i) => {
		const hi = PRICE_STOPS[i + 1] as number;
		return pool.filter((p) => {
			const price = p.features.price;
			if (price === undefined) return false;
			// The ends take everything beyond them.
			return (i === 0 || price >= lo) && (i === LAST_STOP - 1 || price < hi);
		}).length;
	});
}

/** A price range as two stops' indexes; the ends mean "any". */
export function priceStops(price: FinderFilters["price"]): [number, number] {
	const at = (v: number | null, fallback: number) => {
		if (v === null) return fallback;
		const i = PRICE_STOPS.findIndex((s) => s >= v);
		return i === -1 ? LAST_STOP : i;
	};
	return price ? [at(price[0], 0), at(price[1], LAST_STOP)] : [0, LAST_STOP];
}

/** Two stops back to a range; both ends at the slider's ends is no condition. */
export function priceOfStops(lo: number, hi: number): FinderFilters["price"] {
	if (lo <= 0 && hi >= LAST_STOP) return null;
	return [
		lo <= 0 ? null : (PRICE_STOPS[lo] as number),
		hi >= LAST_STOP ? null : (PRICE_STOPS[hi] as number),
	];
}

// ─── Words ───────────────────────────────────────────────────────────────────

function money(value: number): string {
	return value >= 1_000_000
		? `$${(value / 1_000_000).toFixed(2).replace(/\.?0+$/, "")}M`
		: `$${Math.round(value / 1000)}K`;
}

export function priceWords(price: FinderFilters["price"]): string {
	if (!price) return "Any price";
	const [lo, hi] = price;
	if (lo === null && hi !== null) return `${money(hi)} or less`;
	if (hi === null && lo !== null) return `${money(lo)} or more`;
	return lo !== null && hi !== null
		? `${money(lo)} – ${money(hi)}`
		: "Any price";
}

export function whereWords(where: readonly string[]): string {
	const [first, ...rest] = where;
	if (first === undefined) return "Anywhere";
	return rest.length > 0 ? `${first} +${rest.length}` : first;
}

export const KIND_WORDS: Record<HomeKind, string> = {
	house: "Houses",
	townhome: "Townhomes",
	condo: "Condos",
};

export function kindsWords(kinds: readonly HomeKind[]): string {
	const [first, ...rest] = kinds;
	if (first === undefined) return "Any home";
	return rest.length > 0
		? `${KIND_WORDS[first]} +${rest.length}`
		: KIND_WORDS[first];
}

/** The groups behind "More", and how many of them are set. */
export const MORE_GROUPS = [
	"grade",
	"minutes",
	"amenities",
	"built",
	"size",
	"dues",
] as const satisfies readonly FilterGroup[];

export function moreCount(filters: FinderFilters): number {
	return MORE_GROUPS.filter((g) => isSet(filters[g])).length;
}

/** The options behind "More", as the sheet lists them. */
export const GRADE_OPTIONS = [
	{ value: SCHOOL_GRADES.indexOf("A−"), label: "A− or better" },
	{ value: SCHOOL_GRADES.indexOf("B"), label: "B or better" },
] as const;
export const MINUTES_OPTIONS = [
	{ value: 10, label: "10 min or less" },
	{ value: 15, label: "15 min or less" },
] as const;
export const AMENITY_OPTIONS: readonly { value: HomeAmenity; label: string }[] =
	[
		{ value: "pool", label: "Pool" },
		{ value: "clubhouse", label: "Clubhouse" },
		{ value: "tennis", label: "Tennis" },
		{ value: "playground", label: "Playground" },
		{ value: "pickleball", label: "Pickleball" },
		{ value: "gated", label: "Gated" },
		{ value: "golf", label: "Golf" },
		{ value: "lake", label: "Lake" },
	];
export const BUILT_OPTIONS: readonly { value: BuiltBand; label: string }[] = [
	{ value: "new", label: "Since 2020" },
	{ value: "mid", label: "2005 – 2019" },
	{ value: "old", label: "Before 2005" },
];
export const SIZE_OPTIONS: readonly { value: SizeBand; label: string }[] = [
	{ value: "small", label: "Under 2,500" },
	{ value: "mid", label: "2,500 – 3,500" },
	{ value: "large", label: "Over 3,500" },
];
export const DUES_OPTIONS: readonly { value: DuesBand; label: string }[] = [
	{ value: "low", label: "Under $100" },
	{ value: "mid", label: "$100 – $200" },
	{ value: "high", label: "Over $200" },
];
export const KIND_OPTIONS: readonly { value: HomeKind; label: string }[] = [
	{ value: "house", label: KIND_WORDS.house },
	{ value: "townhome", label: KIND_WORDS.townhome },
	{ value: "condo", label: KIND_WORDS.condo },
];

/** A value put into, or taken out of, a group that holds several. */
export function toggled<T>(list: readonly T[], value: T): T[] {
	return list.includes(value)
		? list.filter((v) => v !== value)
		: [...list, value];
}
