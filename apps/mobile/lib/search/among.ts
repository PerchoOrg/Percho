/**
 * What Search and the agent's Picks choose among, and what is left of it
 * (phase1653), as the two sheets, the list and the map ask it. The rule is
 * `@percho/shared/finder-homes`. PURE: no react / expo imports.
 *
 * Since phase1668 the page an agent picks homes to send from asks the same
 * sheets, and there it is the homes that are chosen: how many are left is said
 * in homes, and an option that leaves no home is greyed though its community
 * passes. That page has communities too since phase1678, under the same
 * conditions: how lately a home was listed is then asked of a community's homes.
 */
import type { FinderFilters } from "@percho/shared/finder";
import {
	type Found,
	type LiveHome,
	type LiveHomes,
	findByHomes,
	homesThatFit,
	homesWords,
	homesWordsOf,
	leavesAny,
} from "@percho/shared/finder-homes";
import type { NamedPlace } from "./where-places";

/** The conditions as the sheets set them. */
export interface Asked extends FinderFilters {
	/**
	 * Listed within this many days; null for any time. Asked only where an agent
	 * chooses homes to send: left out, the sheet has no such row.
	 */
	listedDays?: number | null;
}

export interface Among {
	places: readonly NamedPlace[];
	/** The homes for sale in them; null until they are in. */
	homes: LiveHomes | null;
	/**
	 * Where homes themselves are chosen: those listed within so many days, all
	 * of them for null. Asked once `homes` are in.
	 */
	listedWithin?: (days: number | null) => LiveHomes;
	/** It is the communities that are chosen, though `listedWithin` is known. */
	communities?: true;
}

const fitIn = (
	{ listedWithin, communities }: Among,
	filters: Asked,
): ((p: NamedPlace) => readonly LiveHome[]) | null => {
	if (!listedWithin || communities) return null;
	const homes = listedWithin(filters.listedDays ?? null);
	return (p) => homesThatFit(p, homes.get(p.id), filters) ?? [];
};

/** The homes that pass, where homes themselves are chosen; null until they are in. */
export function homesLeft(among: Among, filters: Asked): LiveHome[] | null {
	const fit = among.homes && fitIn(among, filters);
	return fit ? among.places.flatMap(fit) : null;
}

/** The homes a community is asked of: all of them, or those listed lately enough; null while that is not known. */
const askedOf = (
	{ homes, listedWithin }: Among,
	{ listedDays }: Asked,
): LiveHomes | null =>
	listedDays ? (homes && listedWithin?.(listedDays)) || null : homes;

/** The communities that pass, where they are chosen; null until what is asked is in. */
export function placesLeft(
	among: Among,
	filters: Asked,
): Found<NamedPlace>[] | null {
	const live = askedOf(among, filters);
	if (!live) return null;
	const found = findByHomes(among.places, live, filters);
	return filters.listedDays ? found.filter((f) => f.fit.length > 0) : found;
}

/** "3 of 12 homes fit", of all a community has for sale; null until they are in. */
export function homesSaid(
	among: Among,
	place: NamedPlace,
	filters: Asked,
): string | null {
	if (!among.homes) return null;
	const all = among.homes.get(place.id);
	const recent = filters.listedDays && askedOf(among, filters)?.get(place.id);
	const fit = recent && homesThatFit(place, recent, filters);
	return fit && fit.length > 0
		? homesWords({ homes: all?.homes ?? fit, fit }, filters)
		: homesWordsOf(place, all, filters);
}

/** Whether an option would leave nothing. Not known before the homes are in: then it can be tapped. */
export function leavesNone(
	among: Among,
	filters: Asked,
	patch: Partial<Asked>,
): boolean {
	const { places, homes } = among;
	if (!homes) return false;
	const next = { ...filters, ...patch };
	const fit = fitIn(among, next);
	if (fit) return !places.some((p) => fit(p).length > 0);
	return next.listedDays
		? placesLeft(among, next)?.length === 0
		: !leavesAny(places, homes, filters, patch);
}

/** The green button at a sheet's foot: how many communities, or homes, it goes back to. */
export function showWords(among: Among, filters: Asked): string {
	if (!among.homes) return "Done";
	const left = homesLeft(among, filters);
	if (left)
		return left.length > 0
			? `Show ${left.length.toLocaleString("en-US")} ${left.length === 1 ? "home" : "homes"}`
			: "No home fits all of it";
	const found = placesLeft(among, filters);
	if (!found) return "Done";
	const n = found.filter((f) => !f.place.level).length;
	if (n > 0)
		return `Show ${n.toLocaleString("en-US")} ${n === 1 ? "community" : "communities"}`;
	const [own] = found;
	return own ? `Show ${own.place.name}` : "No home fits all of it";
}
