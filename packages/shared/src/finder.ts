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
 * Those conditions are new groups beside the old. The agent's Picks ask by
 * them too since phase1127. The bands, the highway minutes and the kinds
 * stay, because older app bundles still send them and lists made before hold
 * them, and the server must answer those as it always did.
 *
 * ── Open to the whole country (phase1602) ───────────────────────────────────
 * Owner, 2026-12-31: 「在哪里filtering 全是亚特兰大 这不对 / 要侧重亚特兰大 但是整体
 * 要open to all」, then "A" off `/demos/where-v1`. Where also names a metro area,
 * and a city with its state; and a city or a metro area is a place of its own
 * (`FinderPlace.level`), in a result when Where names it. Most of the country
 * has a card and no community with a film yet: without its own card, choosing
 * Seattle found nothing.
 *
 * ── By the homes for sale (phase1653) ───────────────────────────────────────
 * Owner, 2027-01-01: 「历史的成交有多大意义呢？我觉得还是得按照实时的」. Search and
 * the agent's Picks now filter the homes themselves, in `finder-homes.ts`, and
 * show the communities they are in. What is here beside the conditions and
 * their words is the rule from before it: `/api/mobile/finder` answers the
 * older apps by it, and lists of picks made before are held to it.
 */
import type {
	HomeAmenity,
	HomeFeature,
	HomeKind,
	HomeTrait,
	SearchAmenity,
	WorkPlace,
} from "./community-profile";
import { SCHOOL_GRADES } from "./glance";
import { usdPrice } from "./money";
import type { ItemFeatures } from "./recommend";
import {
	ATLANTA_AREA,
	REGION_LABEL,
	type Region,
	isRegion,
	regionOf,
} from "./regions";

/** A place as the finder reads it: a community, unless `level` says otherwise. */
export interface FinderPlace {
	id: string;
	/** The city a community is in; a city's own name; nothing for a metro area. */
	city: string;
	/** Two letters. Left out, a city is known by its name alone. */
	state?: string;
	features: ItemFeatures;
	/** What homes here cost, 10th to 90th (phase778); else the card's figure. */
	priceRange?: { lo: number; hi: number };
	/**
	 * A city or a metro area itself (phase1602). It is in a result only when
	 * Where names it, and of the other conditions it answers a price alone.
	 */
	level?: "city" | "area";
	/**
	 * The metro area it is, or that finds it, by the slug of the area's page.
	 * Atlanta's communities go without: their point says it (`regionOf`).
	 */
	area?: string;
	/**
	 * The parts of Atlanta its city is in as a whole (`withParts`); a community
	 * is in the one its own point is in whatever this says.
	 */
	parts?: readonly Region[];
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
	 * a whole part of the metro ("|north"), a city with its state
	 * ("Seattle|WA"), a metro area ("Greater Seattle|greater-seattle-wa"), and
	 * since phase1653 a school district ("Forsyth County Schools|district") or a
	 * high school with its county ("Walton High School|high:Cobb").
	 * What stands before the bar is what a button says, in every build.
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
	amenities: readonly (HomeAmenity | SearchAmenity)[];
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
	// ── Of a home for sale, since phase1653 ──
	/** Bathrooms, at least. */
	bathsMin: number | null;
	/** All of them. */
	traits: readonly HomeTrait[];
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
	bathsMin: null,
	traits: [],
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

/** A Where key for a city, told from others of its name: "Seattle|WA". */
export const cityKey = (city: string, state: string): string =>
	`${city}|${state}`;
/** A Where key for a metro area: "Greater Seattle|greater-seattle-wa". */
export const areaKey = (name: string, slug: string): string =>
	`${name}|${slug}`;
/** A Where key for a school district, by the name the state's list gives it. */
export const districtKey = (district: string): string =>
	`${districtLabel(district)}|district`;
/** A Where key for a high school: its county tells it from others of its name. */
export const highKey = (name: string, county: string): string =>
	`${name}|high:${county}`;
export const isHighKey = (key: string): boolean => key.includes("|high:");

/** A Where key taken apart: its name, and what it says of where that is. */
interface WhereKey {
	name: string;
	part?: Region;
	state?: string;
	area?: string;
	district?: true;
}
/** A sheet asks a key of every place, for every option it draws. */
const apart = new Map<string, WhereKey>();
function whereKey(key: string): WhereKey {
	const known = apart.get(key);
	if (known) return known;
	const bar = key.indexOf("|");
	const at = bar === -1 ? "" : key.slice(bar + 1);
	const read: WhereKey = {
		name: bar === -1 ? key : key.slice(0, bar),
		...(at === ""
			? {}
			: isRegion(at)
				? { part: at }
				: /^[A-Z]{2}$/.test(at)
					? { state: at }
					: at === "district"
						? { district: true as const }
						: { area: at }),
	};
	apart.set(key, read);
	return read;
}

/** One city, however a record spells its capitals: "Mcdonough" is McDonough. */
const sameCity = (a: string, b: string): boolean =>
	a === b || (a.length === b.length && a.toLowerCase() === b.toLowerCase());

/**
 * Whether a place is what one Where key names. A high school's is asked of its
 * homes (`finder-homes.ts`), and is never true here.
 */
export function whereHas(p: FinderPlace, key: string): boolean {
	const { name, part, state, area, district } = whereKey(key);
	if (district) {
		return (
			p.features.district !== undefined &&
			districtLabel(p.features.district) === name
		);
	}
	if (area) {
		return (
			p.area === area ||
			(area === ATLANTA_AREA && !p.level && regionOf(p.features) !== undefined)
		);
	}
	const named = name !== "" && p.level !== "area" && sameCity(name, p.city);
	if (part) {
		// A part is its communities; a city on one side of town is still that city.
		if (p.level) return named && regionOf(p.features) !== undefined;
		return (
			(name === "" || named) &&
			(regionOf(p.features) === part || (p.parts?.includes(part) ?? false))
		);
	}
	return (
		named && (state === undefined || p.state === undefined || p.state === state)
	);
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

/** The groups only a home for sale answers. */
type HomeGroup = "bathsMin" | "traits";

/** One test per group; a group with nothing chosen passes everything. */
const TESTS: {
	[G in Exclude<FilterGroup, HomeGroup>]: (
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
	amenities: (p, v) => {
		const has: readonly string[] = p.features.amenities ?? [];
		return v.every((a) => has.includes(a));
	},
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

const TESTED = Object.keys(TESTS) as Exclude<FilterGroup, HomeGroup>[];
const GROUPS = Object.keys(NO_FILTERS) as FilterGroup[];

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
	for (const g of TESTED) {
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

/** A city or a metro area is offered only when Where names it. */
const asked = (p: FinderPlace, where: readonly string[]): boolean =>
	!p.level || where.some((key) => whereHas(p, key));

/** The places that pass every chosen condition and are of the kind, in the order given. */
export function findPlaces<P extends FinderPlace>(
	places: readonly P[],
	filters: FinderFilters,
	kind: FinderKind = "all",
): P[] {
	return places.filter(
		(p) =>
			KIND_TESTS[kind](p) &&
			misses(p, filters) === 0 &&
			asked(p, filters.where),
	);
}

/** How many places a result may fall short by and still be offered as "close". */
const NEAR_MAX = 6;

/**
 * When nothing passes: the places that miss one thing — those Where names
 * alone when there are any, so that Dallas's result never offers Atlanta as
 * close. Never an empty page; nothing to offer when no condition is set.
 */
export function nearPlaces<P extends FinderPlace>(
	places: readonly P[],
	filters: FinderFilters,
	kind: FinderKind = "all",
): P[] {
	const { where } = filters;
	const all = places.filter((p) => asked(p, where));
	let near = all.filter((p) => KIND_TESTS[kind](p) && misses(p, filters) === 1);
	// A kind with nothing close: the places that pass every condition and are
	// not of the kind — the kind being the one thing they miss.
	if (near.length === 0 && kind !== "all") {
		near = all.filter((p) => !KIND_TESTS[kind](p) && misses(p, filters) === 0);
	}
	const there = near.filter((p) => where.some((key) => whereHas(p, key)));
	return (there.length > 0 ? there : near).slice(0, NEAR_MAX);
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
		// A comma divides them; "Washington, D.C. Area" has one of its own.
		const values = filters[g].map((v) =>
			g === "where" ? v.replaceAll(",", "") : v,
		);
		if (values.length > 0) add(g, values.sort().join(","));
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
		return `${usdAsked(min)}${dash}${usdAsked(max)}`;
	if (min !== null) return `${usdAsked(min)} and up`;
	if (max !== null) return `Up to ${usdAsked(max)}`;
	return none;
}

/**
 * A price someone asked for, typed to the dollar since phase1653: closer than
 * `usdPrice`, which would say $1,125,000 as "$1.13M".
 */
function usdAsked(value: number): string {
	return value < 999_950
		? `$${Number((value / 1_000).toFixed(1))}K`
		: `$${Number((value / 1_000_000).toFixed(3))}M`;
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
	return /\bschools?\b/i.test(district) ? district : `${district} Schools`;
}

/** "Any"; "Forsyth County Schools +1": the districts chosen, on the row that opens them (phase1600). */
export function districtsWords(districts: readonly string[]): string {
	return several(districts.map(districtLabel), "Any");
}

export function searchMoreCount(filters: FinderFilters): number {
	return SEARCH_MORE_GROUPS.filter((g) => isSet(filters[g])).length;
}

/** How many things are asked for, as one Filters button counts them: Where, the price, the home type, each of More's. */
export function filtersCount(filters: FinderFilters): number {
	return (
		(isSet(filters.where) || filters.commute !== null ? 1 : 0) +
		(isSet(filters.budget) ? 1 : 0) +
		(isSet(filters.kinds) ? 1 : 0) +
		searchMoreCount(filters)
	);
}

/** Them on one line under it: "North Atlanta · 45 min to Perimeter · $500K–$900K · 2 more". */
export function filtersLine(filters: FinderFilters): string {
	const more = searchMoreCount(filters);
	return [
		several([...new Set(filters.where.map(whereLabel))], ""),
		commuteWords(filters.commute),
		budgetWords(filters.budget, "", "–"),
		kindsWords(filters.kinds, ""),
		more > 0 ? `${more} more` : null,
	]
		.filter(Boolean)
		.join(" · ");
}

/**
 * Whether the drive to work can be asked of what Where names. Its four places
 * of work are Atlanta's, so only communities there have the minutes: with
 * Dallas alone chosen, "To Buckhead" is a question of nothing. No place named
 * is no bar to it.
 */
export function driveHolds(
	places: readonly FinderPlace[],
	where: readonly string[],
): boolean {
	return (
		where.length === 0 ||
		places.some(
			(p) =>
				p.features.rush !== undefined && where.some((key) => whereHas(p, key)),
		)
	);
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

/** What Filters offer, option by option (phase1095; as of a home for sale since phase1653). */
export const BEDS_MIN_OPTIONS = [
	{ value: 2, label: "2+" },
	{ value: 3, label: "3+" },
	{ value: 4, label: "4+" },
	{ value: 5, label: "5+" },
	{ value: 6, label: "6+" },
] as const;
export const BATHS_MIN_OPTIONS = [
	{ value: 2, label: "2+" },
	{ value: 3, label: "3+" },
	{ value: 4, label: "4+" },
	{ value: 5, label: "5+" },
] as const;
export const SQFT_MIN_OPTIONS = [
	{ value: 2000, label: "2,000+" },
	{ value: 2500, label: "2,500+" },
	{ value: 3000, label: "3,000+" },
	{ value: 4000, label: "4,000+" },
] as const;
export const LOT_MIN_OPTIONS = [
	{ value: 0.25, label: "1/4 acre" },
	{ value: 0.5, label: "1/2 acre" },
	{ value: 1, label: "1 acre" },
] as const;
export const BUILT_SINCE_OPTIONS = [
	{ value: 2000, label: "2000" },
	{ value: 2010, label: "2010" },
	{ value: 2020, label: "2020" },
] as const;
/** What the home has. Whether it is behind a gate is asked with the community's. */
export const TRAIT_OPTIONS: readonly {
	value: Exclude<HomeTrait, "gated">;
	label: string;
}[] = [
	{ value: "mainBedroom", label: "Bedroom on main" },
	{ value: "oneLevel", label: "One level" },
	{ value: "basement", label: "Basement" },
	{ value: "garage3", label: "3-car garage" },
	{ value: "ownPool", label: "Private pool" },
	{ value: "new", label: "New construction" },
];
/** What the community has. */
export const AMENITY_OPTIONS: readonly {
	value: SearchAmenity;
	label: string;
}[] = [
	{ value: "gated", label: "Gated" },
	{ value: "pool", label: "Pool" },
	{ value: "tennis", label: "Tennis" },
	{ value: "pickleball", label: "Pickleball" },
	{ value: "playground", label: "Playground" },
	{ value: "golf", label: "Golf" },
	{ value: "lake", label: "Lake" },
	{ value: "fitness", label: "Fitness center" },
	{ value: "dogpark", label: "Dog park" },
	{ value: "adult", label: "55+" },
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
