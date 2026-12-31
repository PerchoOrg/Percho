/**
 * What someone did in the Search tab, read by the feed (phase786).
 *
 * Owner, 2026-12-07: 「你住在亚特兰大吗 想住在哪一带附近 这些没必要， 如果没有
 * 明显的用户的benefit，多余的动作只会增加用户的流失 用户很多的动作已经说明需求
 * 了，比如filter的筛选，search的小区和城市」 — and 「可以」 to the plan that
 * followed. Until then the feed read none of it: someone who chose Duluth and
 * a price in Search came back to a deck that knew neither.
 *
 *   · the conditions chosen in the finder (Where, Price, Home, More) and the
 *     kind tapped in its row: a community that meets them comes first, one
 *     that does not comes later — never removed (`searchMisses`);
 *   · the places typed into the search box (`state/search-history.ts`): a
 *     community named comes forward, and the others in its city with it
 *     (`searchedLift`);
 *   · the questions Search has answered are not asked: a Price is the budget,
 *     a Home kind is "a house, or a townhome?" (`settledBySearch`).
 *
 * Pure: the caller hands over the Search tab's state and the places.
 */
import {
	type FilterGroup,
	type FinderFilters,
	type FinderKind,
	type FinderPlace,
	NO_FILTERS,
	findPlaces,
	groupsOn,
	misses,
} from "@percho/shared/finder";
import { fold } from "../search/typed";
import type { CommunityCardV3 } from "./card-types";
import type { GeoUnit } from "./geo-unit";
import { areaFeatures, communityFeatures } from "./place-score";

export interface SearchSignals {
	/** The finder's conditions (`state/finder.ts`). */
	filters: FinderFilters;
	/** The kind tapped in the finder's row; "all" is none. */
	kind: FinderKind;
	/** The searches typed, newest first (`state/search-history.ts`). */
	queries: readonly string[];
}

export const NO_SEARCH: SearchSignals = {
	filters: NO_FILTERS,
	kind: "all",
	queries: [],
};

/** Whether anything chosen in the finder orders the deck. */
export function searchNarrows(search: SearchSignals | undefined): boolean {
	return (
		search !== undefined &&
		(groupsOn(search.filters).length > 0 || search.kind !== "all")
	);
}

const finderPlace = (card: CommunityCardV3, area?: string): FinderPlace => ({
	id: card.id,
	city: card.city,
	...(card.state ? { state: card.state } : {}),
	...(area ? { area } : {}),
	features: communityFeatures(card),
	...(card.priceRange ? { priceRange: card.priceRange } : {}),
});

/**
 * How many of the finder's chosen conditions a community fails — the kind
 * tapped counting as one — read as the Search tab reads them.
 */
export function searchMisses(
	card: CommunityCardV3,
	search: SearchSignals | undefined,
	/** The metro area its city is in (`areaOfUnit`). */
	area?: string,
): number {
	if (!searchNarrows(search) || search === undefined) return 0;
	const place = finderPlace(card, area);
	const kindMiss =
		search.kind !== "all" &&
		findPlaces([place], NO_FILTERS, search.kind).length === 0;
	return misses(place, search.filters) + (kindMiss ? 1 : 0);
}

/**
 * A city's film against the finder: only Where is about a city — its prices,
 * homes and dues are not any one community's. A city is in Where when it is
 * named there, alone, with its state or on a side of town (phase1095), or its
 * part of the metro or its metro area is.
 */
export function citySearchMisses(
	unit: GeoUnit,
	search: SearchSignals | undefined,
	area?: string,
): number {
	const where = search?.filters.where ?? [];
	if (where.length === 0) return 0;
	const place: FinderPlace = {
		id: unit.id,
		city: unit.name,
		state: unit.state,
		...(area ? { area } : {}),
		features: areaFeatures(unit),
	};
	const asked = { ...NO_FILTERS, where };
	// Of a part or a metro area it is one of the places in it, as a community is;
	// named, it is the city itself, whichever side of town was asked for.
	return Math.min(
		misses(place, asked),
		misses({ ...place, level: "city" }, asked),
	);
}

/** Shorter than this, a search names too much to say anything. */
const QUERY_MIN = 2;
/** A community typed by name: well forward, as a like would put it. */
const NAMED_LIFT = 60;
/** A community in a city typed, or in the city of a community typed. */
const CITY_LIFT = 30;

/**
 * What the searches typed lift each community by: a community whose name
 * holds a search the most, the others in its city and in a city searched
 * less. A function, so the searches are read once per ranking.
 */
export function searchedLift(
	communities: readonly CommunityCardV3[],
	queries: readonly string[] | undefined,
): (card: CommunityCardV3) => number {
	const typed = (queries ?? []).map(fold).filter((q) => q.length >= QUERY_MIN);
	if (typed.length === 0) return () => 0;
	const named = new Set<string>();
	const cities = new Set<string>();
	for (const c of communities) {
		const name = fold(c.name);
		const city = fold(c.city);
		if (typed.some((q) => name.includes(q))) {
			named.add(c.id);
			cities.add(city);
		} else if (typed.some((q) => city.includes(q))) {
			cities.add(city);
		}
	}
	return (card) =>
		named.has(card.id)
			? NAMED_LIFT
			: cities.has(fold(card.city))
				? CITY_LIFT
				: 0;
}

/** A city's film, when its name was typed. */
export function citySearched(
	unit: GeoUnit,
	queries: readonly string[] | undefined,
): number {
	const name = fold(unit.name);
	return (queries ?? []).some((q) => {
		const typed = fold(q);
		return typed.length >= QUERY_MIN && name.includes(typed);
	})
		? CITY_LIFT
		: 0;
}

/**
 * The questions each finder group answers. A trade-off whose two doors are
 * what the group already chose is not asked; nor the budget once a Price is.
 */
const SETTLES: Partial<Record<FilterGroup, readonly string[]>> = {
	where: ["to-side"],
	price: ["q-budget"],
	kinds: ["to-home-kind"],
	grade: ["q-schools", "to-schools"],
	minutes: ["to-highway", "to-drive"],
	built: ["to-trees-vs-new-streets"],
	dues: ["to-gate", "to-hoa"],
	// Search's own (phase1095): the same questions, asked its way.
	budget: ["q-budget"],
	commute: ["to-highway", "to-drive"],
	builtSince: ["to-trees-vs-new-streets"],
	newHomes: ["to-trees-vs-new-streets"],
	duesMax: ["to-gate", "to-hoa"],
};

/** The kinds in the finder's row that answer a question. */
const KIND_SETTLES: Partial<Record<FinderKind, readonly string[]>> = {
	new: ["to-trees-vs-new-streets"],
	golf: ["to-club"],
	gated: ["to-gate"],
	townhomes: ["to-home-kind"],
	dues: ["to-gate", "to-hoa"],
};

/** The amenities that answer a question when chosen under More. */
const AMENITY_SETTLES: Readonly<Record<string, readonly string[]>> = {
	gated: ["to-gate"],
	golf: ["to-club"],
};

/** The questions, by id, that what was chosen in Search has answered. */
export function settledBySearch(
	search: SearchSignals | undefined,
): ReadonlySet<string> {
	const out = new Set<string>();
	if (search === undefined) return out;
	for (const group of groupsOn(search.filters)) {
		for (const id of SETTLES[group] ?? []) out.add(id);
	}
	for (const a of search.filters.amenities) {
		for (const id of AMENITY_SETTLES[a] ?? []) out.add(id);
	}
	for (const id of KIND_SETTLES[search.kind] ?? []) out.add(id);
	return out;
}
