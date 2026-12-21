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
 *
 * In the shared package since phase780: `/api/mobile/finder` answers a search
 * with these same rules over what the database holds, and the phone keeps
 * them for when the server cannot be reached.
 *
 * ── Search's own conditions (phase1095) ─────────────────────────────────────
 * Owner, 2026-12-21, over three rounds of `/demos/search-saved-v1`…`v3`: a
 * place is chosen by name, by part of the metro or by the drive to work
 * (「有几百个city你怎么挑？」, then 「where可以」); price is a range dragged
 * (「price不能用拖拽的bar吗更flexible」); the rest are asked as a buyer asks
 * them — a floor ("at least 4 bedrooms") or a ceiling ("HOA at most $200"),
 * never a band cut from our own figures; and nothing is offered because we
 * happen to hold it (the drive to a highway: 「对于一个外州的的人 完全是噪音」).
 *
 * Those conditions are new groups beside the old. The bands, the highway
 * minutes and the kinds stay, because the agent's Picks (its own sheet,
 * `FinderSheet`) and every app bundle older than phase1095 still send them,
 * and the server must answer those as it always did.
 */
import {
	HOME_AMENITIES,
	type HomeAmenity,
	type HomeFeature,
	type HomeKind,
	type WorkPlace,
} from "./community-profile";
import { SCHOOL_GRADES } from "./glance";
import { usdPrice } from "./money";
import type { ItemFeatures } from "./recommend";
import { REGION_LABEL, type Region, isRegion, regionOf } from "./regions";

/** A community as the finder reads it. */
export interface FinderPlace {
	id: string;
	city: string;
	features: ItemFeatures;
	/** What homes here cost, 10th to 90th (phase778); else the card's figure. */
	priceRange?: { lo: number; hi: number };
}

/** When the homes were built, by the middle sale: the thirds the filmed places fall into. */
export type BuiltBand = "new" | "mid" | "old";
/** Home size by the middle sale, sq ft. */
export type SizeBand = "small" | "mid" | "large";
/** The association's dues by the month. */
export type DuesBand = "low" | "mid" | "high";

/**
 * Price by the card's figure, in the bands the filmed places fall into. A
 * list to tap since phase744 — it was a slider under a picture of the
 * prices, and the owner wanted it plain (2026-12-07: 「price进去直接给区间就好
 * 不用图」).
 */
export const PRICE_BANDS = [
	{ value: "under500", label: "Under $500K", from: 0, to: 500_000 },
	{ value: "to750", label: "$500K – $750K", from: 500_000, to: 750_000 },
	{ value: "to1m", label: "$750K – $1M", from: 750_000, to: 1_000_000 },
	{ value: "to1500", label: "$1M – $1.5M", from: 1_000_000, to: 1_500_000 },
	{
		value: "over1500",
		label: "Over $1.5M",
		from: 1_500_000,
		to: Number.POSITIVE_INFINITY,
	},
] as const;
export type PriceBand = (typeof PRICE_BANDS)[number]["value"];

export interface FinderFilters {
	/**
	 * Any of: a city by name ("Suwanee"), a city on one side of town
	 * ("Suwanee|northeast" — a city two parts share is offered under each),
	 * or a whole part of the metro ("|north"). See `whereKey`.
	 */
	where: readonly string[];
	/** Any of them. */
	price: readonly PriceBand[];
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
	// ── Search's own, since phase1095 ──
	/** What homes here cost, at least and at most; either end may be open. */
	budget: { min: number | null; max: number | null } | null;
	/**
	 * Where work is, and the most the rush-hour drive may take. Without a
	 * most it narrows nothing: the tiles say the minutes.
	 */
	commute: { to: WorkPlace; max: number | null } | null;
	/** Bedrooms, at least — some homes here have that many. */
	bedsMin: number | null;
	/** Square feet, at least — by the middle sale. */
	sqftMin: number | null;
	/** Acres, at least — by the middle sale. */
	lotMin: number | null;
	/** Year built, this year or since — by the middle sale. */
	builtSince: number | null;
	/** HOA dues a month, at most. */
	duesMax: number | null;
	/** All of them: what half the homes have. */
	features: readonly HomeFeature[];
	/** Homes still being built here. */
	newHomes: boolean;
	/** School districts, any of them (phase1096). */
	districts: readonly string[];
}

export const NO_FILTERS: FinderFilters = {
	where: [],
	price: [],
	kinds: [],
	grade: null,
	minutes: null,
	amenities: [],
	built: [],
	size: [],
	dues: [],
	budget: null,
	commute: null,
	bedsMin: null,
	sqftMin: null,
	lotMin: null,
	builtSince: null,
	duesMax: null,
	features: [],
	newHomes: false,
	districts: [],
};

export type FilterGroup = keyof FinderFilters;
/** The groups that hold several values. */
export type SeveralGroup =
	| "where"
	| "price"
	| "kinds"
	| "amenities"
	| "built"
	| "size"
	| "dues"
	| "features"
	| "districts";

/** A Where key for a whole part of the metro: "|north". */
export const partKey = (part: Region): string => `|${part}`;
/** A Where key for a city on one side of town: "Suwanee|northeast". */
export const cityInPartKey = (city: string, part: Region): string =>
	`${city}|${part}`;

/** Whether a place is what one Where key names. */
function whereHas(p: FinderPlace, key: string): boolean {
	const bar = key.indexOf("|");
	if (bar === -1) return key === p.city;
	const part = key.slice(bar + 1);
	if (!isRegion(part) || regionOf(p.features) !== part) return false;
	return bar === 0 || key.slice(0, bar) === p.city;
}

/** What one Where key says on a button: the city, or the part. */
export function whereLabel(key: string): string {
	const bar = key.indexOf("|");
	if (bar === -1) return key;
	if (bar > 0) return key.slice(0, bar);
	const part = key.slice(1);
	return isRegion(part) ? REGION_LABEL[part] : part;
}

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
	where: (p, v) => v.some((key) => whereHas(p, key)),
	// A range is in a band when any of it is (phase778).
	price: (p, v) => {
		const lo = p.priceRange?.lo ?? p.features.price;
		const hi = p.priceRange?.hi ?? p.features.price;
		if (lo === undefined || hi === undefined) return false;
		return PRICE_BANDS.some(
			(b) => v.includes(b.value) && lo < b.to && hi >= b.from,
		);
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
	// A range passes when any of it is inside what was asked, as `price` does.
	budget: (p, v) => {
		const lo = p.priceRange?.lo ?? p.features.price;
		const hi = p.priceRange?.hi ?? p.features.price;
		if (lo === undefined || hi === undefined) return false;
		return (v.min === null || hi >= v.min) && (v.max === null || lo <= v.max);
	},
	commute: (p, v) => {
		if (v.max === null) return true;
		const minutes = p.features.rush?.[v.to];
		return minutes !== undefined && minutes <= v.max;
	},
	// The ninetieth sale: a community has homes this large if a tenth of its sales do.
	bedsMin: (p, v) => p.features.bedsHi !== undefined && p.features.bedsHi >= v,
	sqftMin: (p, v) =>
		p.features.homeSqft !== undefined && p.features.homeSqft >= v,
	lotMin: (p, v) =>
		p.features.lotAcres !== undefined && p.features.lotAcres >= v,
	builtSince: (p, v) => p.features.built !== undefined && p.features.built >= v,
	// Sales counted with no dues on record (under three carried a fee): no HOA
	// to speak of, so within any ceiling. Not counted at all: not known.
	duesMax: (p, v) =>
		p.features.dues !== undefined
			? p.features.dues <= v
			: p.features.homeKinds !== undefined,
	features: (p, v) => v.every((f) => p.features.features?.includes(f) ?? false),
	newHomes: (p, v) => !v || p.features.newHomes === true,
	districts: (p, v) =>
		p.features.district !== undefined && v.includes(p.features.district),
};

const GROUPS = Object.keys(TESTS) as FilterGroup[];

/**
 * Whether a group narrows anything. Undefined is unset: conditions kept on a
 * phone by an older build (the agent's Picks draft) have no Search groups.
 * A place of work with no most is unset too — it only puts minutes on tiles.
 */
function isSet(value: FinderFilters[FilterGroup] | undefined): boolean {
	if (value === undefined || value === null || value === false) return false;
	if (Array.isArray(value)) return value.length > 0;
	if (typeof value === "object" && "to" in value) return value.max !== null;
	return true;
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
 *
 * The phone drew these as a row of words over the Search list until phase1083
 * (owner, 2026-12-20, on `/demos/app-subtraction-v1`). It now sets one of
 * them, `lots`, from More's "Lot size" — the others say what Home and More
 * already offer. All of them are still answered: a build that has the row
 * asks by them, and the Picks routes take a kind as well
 * (`apps/web/lib/zod/community-picks.ts`).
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
		group === "grade" || group === "minutes"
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

// ─── Asking the server ───────────────────────────────────────────────────────

const SEVERAL: readonly SeveralGroup[] = [
	"where",
	"price",
	"kinds",
	"amenities",
	"built",
	"size",
	"dues",
	"features",
	"districts",
];

/** Search's conditions that are one number each, as the query names them. */
const FLOORS = [
	"bedsMin",
	"sqftMin",
	"lotMin",
	"builtSince",
	"duesMax",
] as const satisfies readonly FilterGroup[];

/**
 * The conditions as a query string — what the phone asks `/api/mobile/finder`
 * (`apps/web/lib/zod/finder.ts` reads it back). A group with nothing chosen is
 * left out, and a group's values are sorted, so the same conditions are the
 * same request whatever order they were tapped in. Empty when nothing is set.
 */
export function finderQuery(filters: FinderFilters, kind: FinderKind): string {
	const parts: string[] = [];
	const add = (name: string, value: string) =>
		parts.push(`${name}=${encodeURIComponent(value)}`);
	for (const g of SEVERAL) {
		if (filters[g].length > 0) add(g, [...filters[g]].sort().join(","));
	}
	if (filters.grade !== null) add("grade", String(filters.grade));
	if (filters.minutes !== null) add("minutes", String(filters.minutes));
	if (kind !== "all") add("kind", kind);
	if (filters.budget?.min != null) add("budgetMin", String(filters.budget.min));
	if (filters.budget?.max != null) add("budgetMax", String(filters.budget.max));
	// Only a drive with a most narrows; a place of work alone is the phone's.
	if (filters.commute?.max != null) {
		add("work", filters.commute.to);
		add("rush", String(filters.commute.max));
	}
	for (const g of FLOORS) {
		const v = filters[g];
		if (v !== null) add(g, String(v));
	}
	if (filters.newHomes) add("newHomes", "1");
	return parts.join("&");
}

// ─── Words ───────────────────────────────────────────────────────────────────

/** A group that holds several, as its slot says it: the one, or the first and how many more. */
function several(labels: readonly string[], none: string): string {
	const [first, ...rest] = labels;
	if (first === undefined) return none;
	return rest.length > 0 ? `${first} +${rest.length}` : first;
}

/**
 * The slots name what they are until something is chosen — "Price", not "Any
 * price" (owner, 2026-12-07: 「Price instead of anyprice」).
 */
export function priceWords(price: readonly PriceBand[]): string {
	return several(
		PRICE_BANDS.filter((b) => price.includes(b.value)).map((b) => b.label),
		"Price",
	);
}

/** "$450K – $900K"; one figure when the two ends print alike. */
export function rangeWords(range: { lo: number; hi: number }): string {
	const lo = usdPrice(range.lo);
	const hi = usdPrice(range.hi);
	return lo === hi ? lo : `${lo} – ${hi}`;
}

export function whereWords(where: readonly string[]): string {
	return several([...new Set(where.map(whereLabel))], "Where");
}

/** The places of work, as Search's Where names them. */
export const WORK_LABEL: Record<WorkPlace, string> = {
	downtown: "Downtown Atlanta",
	buckhead: "Buckhead",
	perimeter: "Perimeter",
	airport: "Airport",
};

/** "45 min to Perimeter"; "To Perimeter" with no most chosen. */
export function commuteWords(commute: FinderFilters["commute"]): string | null {
	if (commute === null) return null;
	return commute.max === null
		? `To ${WORK_LABEL[commute.to]}`
		: `${commute.max} min to ${WORK_LABEL[commute.to]}`;
}

/** Search's Where slot: the places, then the drive. */
export function searchWhereWords(filters: FinderFilters): string {
	const drive = commuteWords(filters.commute);
	return several(
		[...new Set(filters.where.map(whereLabel)), ...(drive ? [drive] : [])],
		"Where",
	);
}

/**
 * The stops a price is dragged between: $25K apart to $1M, $50K to $2M,
 * $250K to $3M. The last stop is no top at all, the first no floor.
 */
export const BUDGET_STEPS: readonly number[] = (() => {
	const out: number[] = [];
	for (let v = 100; v <= 1000; v += 25) out.push(v * 1000);
	for (let v = 1050; v <= 2000; v += 50) out.push(v * 1000);
	for (let v = 2250; v <= 3000; v += 250) out.push(v * 1000);
	return out;
})();

/** "$450K – $900K", "$450K and up", "Up to $900K"; `none` when both ends are open. */
export function budgetWords(
	budget: FinderFilters["budget"],
	none: string,
	dash = " – ",
): string {
	const min = budget?.min ?? null;
	const max = budget?.max ?? null;
	if (min !== null && max !== null)
		return `${usdPrice(min)}${dash}${usdPrice(max)}`;
	if (min !== null) return `${usdPrice(min)} and up`;
	if (max !== null) return `Up to ${usdPrice(max)}`;
	return none;
}

export const KIND_WORDS: Record<HomeKind, string> = {
	house: "Houses",
	townhome: "Townhomes",
	condo: "Condos",
};

export function kindsWords(kinds: readonly HomeKind[], none = "Home"): string {
	return several(
		kinds.map((k) => KIND_WORDS[k]),
		none,
	);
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

/** The groups behind Search's More (phase1095). */
export const SEARCH_MORE_GROUPS = [
	"bedsMin",
	"sqftMin",
	"lotMin",
	"builtSince",
	"features",
	"newHomes",
	"amenities",
	"duesMax",
	"districts",
	"grade",
] as const satisfies readonly FilterGroup[];

/**
 * A school district as a buyer names it: the state's list says "Forsyth
 * County", the district calls itself "Forsyth County Schools".
 */
export function districtLabel(district: string): string {
	return /\bschools?$/i.test(district) ? district : `${district} Schools`;
}

export function searchMoreCount(filters: FinderFilters): number {
	return SEARCH_MORE_GROUPS.filter((g) => isSet(filters[g])).length;
}

/** How many places are left with `patch` laid over the conditions as they stand. */
export function leftWith(
	places: readonly FinderPlace[],
	filters: FinderFilters,
	kind: FinderKind,
	patch: Partial<FinderFilters>,
): number {
	return findPlaces(places, { ...filters, ...patch }, kind).length;
}

/** Search's More, option by option (phase1095). */
export const BEDS_MIN_OPTIONS = [
	{ value: 3, label: "3" },
	{ value: 4, label: "4" },
	{ value: 5, label: "5" },
	{ value: 6, label: "6" },
] as const;
export const SQFT_MIN_OPTIONS = [
	{ value: 2000, label: "2,000" },
	{ value: 2500, label: "2,500" },
	{ value: 3000, label: "3,000" },
	{ value: 4000, label: "4,000" },
] as const;
export const LOT_MIN_OPTIONS = [
	{ value: 0.25, label: "1/4 acre" },
	{ value: 0.33, label: "1/3 acre" },
	{ value: 0.5, label: "1/2 acre" },
	{ value: 1, label: "1 acre" },
] as const;
export const BUILT_SINCE_OPTIONS = [
	{ value: 2000, label: "2000" },
	{ value: 2010, label: "2010" },
	{ value: 2020, label: "2020" },
] as const;
export const FEATURE_OPTIONS: readonly { value: HomeFeature; label: string }[] =
	[
		{ value: "mainBedroom", label: "Bedroom on main" },
		{ value: "basement", label: "Basement" },
		{ value: "garage3", label: "3-car garage" },
	];
/** The kind of community: three of them are amenities the listings name. */
export const COMMUNITY_KIND_OPTIONS: readonly {
	value: HomeAmenity;
	label: string;
}[] = [
	{ value: "gated", label: "Gated" },
	{ value: "golf", label: "Golf" },
	{ value: "lake", label: "Lake" },
];
export const SEARCH_AMENITY_OPTIONS: readonly {
	value: HomeAmenity;
	label: string;
}[] = [
	{ value: "pool", label: "Pool" },
	{ value: "tennis", label: "Tennis" },
	{ value: "pickleball", label: "Pickleball" },
	{ value: "clubhouse", label: "Clubhouse" },
	{ value: "playground", label: "Playground" },
	{ value: "fitness", label: "Fitness center" },
	{ value: "trails", label: "Trails" },
	{ value: "dogpark", label: "Dog park" },
];
export const DUES_MAX_OPTIONS = [
	{ value: 100, label: "$100" },
	{ value: 200, label: "$200" },
	{ value: 300, label: "$300" },
] as const;
/**
 * The cards' words (phase1100, `SCHOOL_WORDS`). No "Good": 231 of the 244
 * filmed communities pass it, so choosing it would leave the list as it was.
 */
export const GRADE_MIN_OPTIONS = [
	{ value: SCHOOL_GRADES.indexOf("A−"), label: "Great" },
	{ value: SCHOOL_GRADES.indexOf("A"), label: "Excellent" },
	{ value: SCHOOL_GRADES.indexOf("A+"), label: "Top-rated" },
] as const;
export const RUSH_MAX_OPTIONS = [
	{ value: 30, label: "30 min" },
	{ value: 45, label: "45 min" },
	{ value: 60, label: "60 min" },
	{ value: 75, label: "75 min" },
] as const;

/** The options behind "More", as the sheet lists them. */
export const GRADE_OPTIONS = [
	{ value: SCHOOL_GRADES.indexOf("A−"), label: "Great or better" },
	{ value: SCHOOL_GRADES.indexOf("B"), label: "Good or better" },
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
