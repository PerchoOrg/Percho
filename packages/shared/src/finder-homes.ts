/**
 * Search's filters, and the agent's Community Picks', by the homes for sale
 * (phase1653): every condition is asked of each home, and what is shown is the
 * communities those homes are in.
 *
 * Owner, 2027-01-01: 「历史的成交有多大意义呢？我觉得还是得按照实时的 … active 或者是
 * pending 的这些房子的信息 … 每次做 filtering 的时候，就是对房子在做 filtering，然后显示
 * 这些 community」, 「不能 miss 任何一个 home」; then 「价格这些是有数字的要非常准确，不要
 * 遗漏。然后其他这个 feature 之类的 可以放松一点」. Drawn on
 * `/demos/search-live-v2`; 「做」 the same day.
 *
 *   · **Numbers are one home's.** A community passes when one home in it meets
 *     every number, the kind and everything asked of a home at once. Nothing is
 *     read from what sold.
 *   · **What a community has is the community's**, by the looser list made for
 *     this (`SEARCH_AMENITIES`). A gate may be one home's: a community counts as
 *     gated by its own word or by a home whose listing says so.
 *   · **Where is generous.** A city is in every part of Atlanta that holds a
 *     third of its communities, and a community always in its own. A high
 *     school is a home's: a community two of them serve shows the homes of the
 *     one asked for.
 *   · A home's own HOA fee, else what is usual in its community.
 *
 * Pure. The phone keeps the homes (`/api/mobile/finder/homes`) and answers each
 * tap itself; the server holds the lists sent from here to the same rule.
 */
import {
	HOME_KINDS,
	HOME_TRAITS,
	type HomeKind,
	type HomeTrait,
	SEARCH_AMENITIES,
	type SearchAmenity,
} from "./community-profile";
import {
	type FinderFilters,
	type FinderPlace,
	NO_FILTERS,
	districtKey,
	isCommunityKey,
	isHighKey,
	whereHas,
	whereLabel,
} from "./finder";
import { type Region, regionOf } from "./regions";

/** A home for sale or under contract, as far as Filters ask. A 0 is not known. */
export interface LiveHome {
	price: number;
	beds: number;
	baths: number;
	sqft: number;
	acres: number;
	built: number;
	kind: HomeKind;
	/** HOA fee a month; 0 where there is no association, null where it is not said. */
	hoa: number | null;
	/** `HOME_TRAITS` in their order, from bit 0. */
	traits: number;
	pending: boolean;
	/** The Where key of its high school (`highKey`). */
	high: string | null;
	/** Which listing it is, where that was asked for (`SentHome`). */
	id?: string;
}

export interface LivePlace {
	has: readonly SearchAmenity[];
	homes: readonly LiveHome[];
}

const NO_HOMES: LivePlace = { has: [], homes: [] };

export const traitBits = (traits: readonly HomeTrait[]): number =>
	traits.reduce((n, t) => n | (1 << HOME_TRAITS.indexOf(t)), 0);

const GATED = traitBits(["gated"]);

// ─── The rule ────────────────────────────────────────────────────────────────

/** Whether anything is asked of a home, rather than of its community. */
export function asksHome(f: FinderFilters): boolean {
	return (
		(f.budget !== null && (f.budget.min !== null || f.budget.max !== null)) ||
		f.kinds.length > 0 ||
		f.bedsMin !== null ||
		f.bathsMin !== null ||
		f.sqftMin !== null ||
		f.lotMin !== null ||
		f.builtSince !== null ||
		f.duesMax !== null ||
		f.traits.length > 0
	);
}

/** What is usual in the community a home is in. */
export interface HomeCommunity {
	gated: boolean;
	/** HOA fee a month; 0 where sales were counted and named none, null where not counted. */
	dues: number | null;
}

/** One home against everything asked of a home; `high`, the high schools it may be in. */
function homeTest(
	f: FinderFilters,
	of: HomeCommunity,
	high: readonly string[] | null,
): (h: LiveHome) => boolean {
	const min = f.budget?.min ?? null;
	const max = f.budget?.max ?? null;
	const gate = f.amenities.includes("gated") && !of.gated ? GATED : 0;
	const bits = traitBits(f.traits) | gate;
	return (h) =>
		(min === null || h.price >= min) &&
		(max === null || h.price <= max) &&
		(f.bedsMin === null || h.beds >= f.bedsMin) &&
		(f.bathsMin === null || h.baths >= f.bathsMin) &&
		(f.sqftMin === null || h.sqft >= f.sqftMin) &&
		(f.lotMin === null || h.acres >= f.lotMin) &&
		(f.builtSince === null || h.built >= f.builtSince) &&
		(f.kinds.length === 0 || f.kinds.includes(h.kind)) &&
		(h.traits & bits) === bits &&
		(f.duesMax === null ||
			(h.hoa ?? of.dues ?? Number.POSITIVE_INFINITY) <= f.duesMax) &&
		(high === null || (h.high !== null && high.includes(h.high)));
}

/**
 * Whether a home is one a list of picks is about. Where is the community's and
 * was settled when it was picked; only a list that named nothing but high
 * schools still asks a home for one.
 */
export function homeFits(
	h: LiveHome,
	f: FinderFilters,
	of: HomeCommunity,
): boolean {
	const high = f.where.length > 0 && f.where.every(isHighKey) ? f.where : null;
	return homeTest(f, of, high)(h);
}

const communityOf = (p: FinderPlace, live: LivePlace): HomeCommunity => ({
	gated: live.has.includes("gated"),
	dues: p.features.dues ?? (p.features.homeKinds !== undefined ? 0 : null),
});

/** What a community must be for its homes to be looked at, and the test they then meet; null when it is not. */
function testFor(
	p: FinderPlace,
	live: LivePlace,
	f: FinderFilters,
): { test: (h: LiveHome) => boolean; needed: boolean } | null {
	let high: string[] | null = null;
	if (f.where.length > 0) {
		const keys = f.where.filter((key) =>
			isHighKey(key)
				? live.homes.some((h) => h.high === key)
				: whereHas(p, key),
		);
		if (keys.length === 0) return null;
		if (keys.every(isHighKey)) high = keys;
	}
	if (f.commute?.max != null) {
		const minutes = p.features.rush?.[f.commute.to];
		if (minutes === undefined || minutes > f.commute.max) return null;
	}
	if (
		f.grade !== null &&
		(p.features.grade === undefined || p.features.grade > f.grade)
	)
		return null;
	const has: readonly string[] = live.has;
	if (!f.amenities.every((a) => a === "gated" || has.includes(a))) return null;
	const of = communityOf(p, live);
	return {
		test: homeTest(f, of, high),
		needed:
			asksHome(f) ||
			high !== null ||
			(f.amenities.includes("gated") && !of.gated),
	};
}

/** The homes of a community that fit; null when the community is not in the result. */
export function homesThatFit(
	p: FinderPlace,
	live: LivePlace | undefined,
	f: FinderFilters,
): readonly LiveHome[] | null {
	const here = live ?? NO_HOMES;
	const asked = testFor(p, here, f);
	if (!asked) return null;
	const fit = here.homes.filter(asked.test);
	return asked.needed && fit.length === 0 ? null : fit;
}

// ─── Results ─────────────────────────────────────────────────────────────────

export type LiveHomes = ReadonlyMap<string, LivePlace>;

/** A place of a result: every home in it now, and those that fit. */
export interface Found<P extends FinderPlace = FinderPlace> {
	place: P;
	homes: readonly LiveHome[];
	fit: readonly LiveHome[];
}

const asked = (p: FinderPlace, where: readonly string[]): boolean =>
	where.some((key) => whereHas(p, key));

/**
 * The result, in the order given: a city or a metro area itself when Where
 * names it, whatever else is asked; then the communities with a home that
 * fits; then, where nothing is asked of a home, those with none for sale now.
 */
export function findByHomes<P extends FinderPlace>(
	places: readonly P[],
	live: LiveHomes,
	f: FinderFilters,
): Found<P>[] {
	const own: Found<P>[] = [];
	const some: Found<P>[] = [];
	const none: Found<P>[] = [];
	for (const place of places) {
		if (place.level) {
			if (asked(place, f.where)) own.push({ place, homes: [], fit: [] });
			continue;
		}
		const here = live.get(place.id);
		const fit = homesThatFit(place, here, f);
		if (!fit) continue;
		(fit.length > 0 ? some : none).push({
			place,
			homes: here?.homes ?? [],
			fit,
		});
	}
	return [...own, ...some, ...none];
}

/** Whether `patch` laid over the conditions leaves anything: an option that does not is greyed. */
export function leavesAny(
	places: readonly FinderPlace[],
	live: LiveHomes,
	f: FinderFilters,
	patch: Partial<FinderFilters>,
): boolean {
	const next = { ...f, ...patch };
	return places.some((p) => {
		if (p.level) return asked(p, next.where);
		const here = live.get(p.id) ?? NO_HOMES;
		const to = testFor(p, here, next);
		return to !== null && (!to.needed || here.homes.some(to.test));
	});
}

// ─── Where ───────────────────────────────────────────────────────────────────

/** A part of Atlanta holds a city that has this much of its communities there. */
const PART_SHARE = 1 / 3;
const cityOf = (p: FinderPlace) => `${p.city.toLowerCase()}|${p.state ?? ""}`;

/**
 * The communities, each with the parts of Atlanta its city is in as a whole:
 * 「如果有 overlap 的话，我觉得是需要包括的」. Alpharetta is north and north-east.
 * The City of Atlanta is on every side of itself and goes by each point alone.
 */
export function withParts<P extends FinderPlace>(places: readonly P[]): P[] {
	const byCity = new Map<string, (Region | undefined)[]>();
	for (const p of places) {
		if (p.level) continue;
		const at = byCity.get(cityOf(p));
		if (at) at.push(regionOf(p.features));
		else byCity.set(cityOf(p), [regionOf(p.features)]);
	}
	const parts = new Map<string, Region[]>();
	for (const [city, regions] of byCity) {
		if (city === "atlanta|GA") continue;
		const held = [...new Set(regions)].filter(
			(r): r is Region =>
				r !== undefined &&
				regions.filter((x) => x === r).length >= regions.length * PART_SHARE,
		);
		if (held.length > 0) parts.set(city, held);
	}
	return places.map((p) => {
		const held = p.level ? undefined : parts.get(cityOf(p));
		return held ? { ...p, parts: held } : p;
	});
}

/**
 * Where with one more place, or without it. A city of a part already chosen is
 * that city alone, and a whole part takes the place of its cities: both at once
 * would be the part, and say nothing of the city. So with a community and the
 * city or the part it is in.
 */
export function whereToggled(
	places: readonly FinderPlace[],
	where: readonly string[],
	key: string,
): string[] {
	if (where.includes(key)) return where.filter((k) => k !== key);
	const isPart = (k: string) => k.startsWith("|");
	const isCity = (k: string) => /^.+\|[A-Z]{2}$/.test(k);
	const inside = (city: string, part: string) =>
		places.some(
			(p) =>
				!p.level &&
				whereHas(p, city) &&
				(p.parts?.includes(part.slice(1) as Region) ?? false),
		);
	const within = (community: string, wider: string) =>
		isCommunityKey(community) &&
		(isCity(wider) || isPart(wider)) &&
		places.some((p) => whereHas(p, community) && whereHas(p, wider));
	return [
		...where.filter(
			(k) =>
				!(isCity(key) && isPart(k) && inside(key, k)) &&
				!(isPart(key) && isCity(k) && inside(k, key)) &&
				!within(key, k) &&
				!within(k, key),
		),
		key,
	];
}

/** The districts and the high schools the homes are in, the most homes first. */
export function schoolsOf(
	places: readonly FinderPlace[],
	live: LiveHomes,
): {
	districts: string[];
	high: { key: string; name: string; county: string }[];
} {
	const districts = new Map<string, number>();
	const high = new Map<string, number>();
	for (const p of places) {
		if (p.level) continue;
		const { district } = p.features;
		if (district) {
			const key = districtKey(district);
			districts.set(key, (districts.get(key) ?? 0) + 1);
		}
		for (const h of live.get(p.id)?.homes ?? [])
			if (h.high) high.set(h.high, (high.get(h.high) ?? 0) + 1);
	}
	const most = (m: Map<string, number>) =>
		[...m]
			.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
			.map(([k]) => k);
	return {
		districts: most(districts),
		high: most(high).map((key) => ({
			key,
			name: whereLabel(key),
			county: key.slice(key.indexOf("|high:") + 6),
		})),
	};
}

// ─── What a place says of its homes ──────────────────────────────────────────

/** From the cheapest home there now to the dearest. */
export function askingRange(
	homes: readonly LiveHome[],
): { lo: number; hi: number } | null {
	if (homes.length === 0) return null;
	const prices = homes.map((h) => h.price);
	return { lo: Math.min(...prices), hi: Math.max(...prices) };
}

/** "3 of 12 homes fit"; "9 for sale · 2 pending"; "None for sale now". */
export function homesWords(
	{ homes, fit }: Pick<Found, "homes" | "fit">,
	filters: FinderFilters,
): string {
	if (asksHome(filters) || (fit.length > 0 && fit.length < homes.length)) {
		return `${fit.length} of ${homes.length} ${homes.length === 1 ? "home fits" : "homes fit"}`;
	}
	const pending = homes.filter((h) => h.pending).length;
	const active = homes.length - pending;
	return (
		[
			active > 0 ? `${active} for sale` : null,
			pending > 0 ? `${pending} pending` : null,
		]
			.filter(Boolean)
			.join(" · ") || "None for sale now"
	);
}

/** `homesWords` for a community by itself, looked up or ticked: one outside what is set says what it has. */
export function homesWordsOf(
	p: FinderPlace,
	live: LivePlace | undefined,
	f: FinderFilters,
): string {
	const homes = live?.homes ?? [];
	const fit = homesThatFit(p, live, f);
	return fit
		? homesWords({ homes, fit }, f)
		: homesWords({ homes, fit: homes }, NO_FILTERS);
}

// ─── As it is sent ───────────────────────────────────────────────────────────

/**
 * A home in numbers, which is how five thousand of them are 70 KB: price, beds,
 * baths, sqft, acres, built, kind, HOA a month (-1 not said), bits
 * (`HOME_TRAITS`, then under contract), and which of `schools` (-1 none).
 */
export type HomeRow = [
	number,
	number,
	number,
	number,
	number,
	number,
	number,
	number,
	number,
	number,
];

/** A home as it is sent; with `?ids=1`, its listing's id after the numbers (phase1668). */
export type SentHome = HomeRow | [...HomeRow, string];

/** The answer of `/api/mobile/finder/homes`. Communities by id. */
export interface LiveHomesDTO {
	/** When it was read, ISO. */
	at: string;
	/** High schools, as Where keys. */
	schools: string[];
	places: Record<string, { has: SearchAmenity[]; homes: SentHome[] }>;
}

const PENDING = 1 << HOME_TRAITS.length;

export function toRow(
	h: LiveHome,
	schoolAt: ReadonlyMap<string, number>,
): HomeRow {
	return [
		h.price,
		h.beds,
		h.baths,
		h.sqft,
		h.acres,
		h.built,
		HOME_KINDS.indexOf(h.kind),
		h.hoa ?? -1,
		h.traits | (h.pending ? PENDING : 0),
		h.high === null ? -1 : (schoolAt.get(h.high) ?? -1),
	];
}

const isNumbers = (x: unknown): x is number[] =>
	Array.isArray(x) && x.every((n) => typeof n === "number");

/** The homes read back, or null for a body that is not them. A row out of shape is left out. */
export function parseLiveHomes(
	body: unknown,
): { at: number; places: LiveHomes } | null {
	if (typeof body !== "object" || body === null) return null;
	const { at, schools, places } = body as Record<string, unknown>;
	const read = typeof at === "string" ? Date.parse(at) : Number.NaN;
	if (Number.isNaN(read) || !Array.isArray(schools)) return null;
	if (typeof places !== "object" || places === null) return null;
	const out = new Map<string, LivePlace>();
	for (const [id, value] of Object.entries(places)) {
		const { has, homes } = (value ?? {}) as Record<string, unknown>;
		out.set(id, {
			has: SEARCH_AMENITIES.filter(
				(a) => Array.isArray(has) && has.includes(a),
			),
			homes: (Array.isArray(homes) ? homes : []).flatMap((row): LiveHome[] => {
				const numbers: unknown = Array.isArray(row) ? row.slice(0, 10) : null;
				if (!isNumbers(numbers) || numbers.length < 10) return [];
				const id: unknown = (row as unknown[])[10];
				const [
					price,
					beds,
					baths,
					sqft,
					acres,
					built,
					kind,
					hoa,
					bits,
					school,
				] = numbers as HomeRow;
				const high: unknown = schools[school];
				return [
					{
						price,
						beds,
						baths,
						sqft,
						acres,
						built,
						kind: HOME_KINDS[kind] ?? "house",
						hoa: hoa < 0 ? null : hoa,
						traits: bits & (PENDING - 1),
						pending: (bits & PENDING) !== 0,
						high: typeof high === "string" ? high : null,
						...(typeof id === "string" ? { id } : {}),
					},
				];
			}),
		});
	}
	return { at: read, places: out };
}
