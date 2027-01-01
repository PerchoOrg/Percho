/**
 * What Search and the agent's Picks choose among, and what is left of it
 * (phase1653), as the two sheets, the list and the map ask it. The rule is
 * `@percho/shared/finder-homes`. PURE: no react / expo imports.
 */
import type { FinderFilters } from "@percho/shared/finder";
import {
	type LiveHomes,
	findByHomes,
	leavesAny,
} from "@percho/shared/finder-homes";
import type { NamedPlace } from "./where-places";

export interface Among {
	places: readonly NamedPlace[];
	/** The homes for sale in them; null until they are in. */
	homes: LiveHomes | null;
}

/** Whether an option would leave nothing. Not known before the homes are in: then it can be tapped. */
export const leavesNone = (
	{ places, homes }: Among,
	filters: FinderFilters,
	patch: Partial<FinderFilters>,
): boolean => homes !== null && !leavesAny(places, homes, filters, patch);

/** The green button at a sheet's foot: how many communities it goes back to. */
export function showWords(
	{ places, homes }: Among,
	filters: FinderFilters,
): string {
	if (!homes) return "Done";
	const found = findByHomes(places, homes, filters);
	const n = found.filter((f) => !f.place.level).length;
	if (n > 0)
		return `Show ${n.toLocaleString("en-US")} ${n === 1 ? "community" : "communities"}`;
	const [own] = found;
	return own ? `Show ${own.place.name}` : "No home fits all of it";
}
