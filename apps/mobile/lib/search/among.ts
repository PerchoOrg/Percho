/**
 * What Search and the agent's Picks choose among, and what is left of it
 * (phase1653), as the two sheets, the list and the map ask it. The rule is
 * `@percho/shared/finder-homes`. PURE: no react / expo imports.
 *
 * Since phase1668 the page an agent picks homes to send from asks the same
 * sheets, and there it is the homes that are chosen: how many are left is said
 * in homes, and an option that leaves no home is greyed though its community
 * passes.
 */
import type { FinderFilters } from "@percho/shared/finder";
import {
	type LiveHome,
	type LiveHomes,
	findByHomes,
	homesThatFit,
	leavesAny,
} from "@percho/shared/finder-homes";
import type { NamedPlace } from "./where-places";

/** The conditions as the sheets set them. */
export interface Asked extends FinderFilters {
	/**
	 * Listed within this many days; null for any time. Asked only where homes
	 * themselves are chosen: left out, the sheet has no such row.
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
}

const fitIn = (
	{ listedWithin }: Among,
	filters: Asked,
): ((p: NamedPlace) => readonly LiveHome[]) | null => {
	if (!listedWithin) return null;
	const homes = listedWithin(filters.listedDays ?? null);
	return (p) => homesThatFit(p, homes.get(p.id), filters) ?? [];
};

/** The homes that pass, where homes themselves are chosen; null until they are in. */
export function homesLeft(among: Among, filters: Asked): LiveHome[] | null {
	const fit = among.homes && fitIn(among, filters);
	return fit ? among.places.flatMap(fit) : null;
}

/** Whether an option would leave nothing. Not known before the homes are in: then it can be tapped. */
export function leavesNone(
	among: Among,
	filters: Asked,
	patch: Partial<Asked>,
): boolean {
	const { places, homes } = among;
	if (!homes) return false;
	const fit = fitIn(among, { ...filters, ...patch });
	return fit
		? !places.some((p) => fit(p).length > 0)
		: !leavesAny(places, homes, filters, patch);
}

/** The green button at a sheet's foot: how many communities, or homes, it goes back to. */
export function showWords(among: Among, filters: Asked): string {
	const { places, homes } = among;
	if (!homes) return "Done";
	const left = homesLeft(among, filters);
	if (left)
		return left.length > 0
			? `Show ${left.length.toLocaleString("en-US")} ${left.length === 1 ? "home" : "homes"}`
			: "No home fits all of it";
	const found = findByHomes(places, homes, filters);
	const n = found.filter((f) => !f.place.level).length;
	if (n > 0)
		return `Show ${n.toLocaleString("en-US")} ${n === 1 ? "community" : "communities"}`;
	const [own] = found;
	return own ? `Show ${own.place.name}` : "No home fits all of it";
}
