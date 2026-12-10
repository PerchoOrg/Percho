/**
 * Which list the new-homes banner speaks of (phase894): the first open list
 * with a new home the app has not told the agent about. Pure.
 */
import type { PickListItem } from "./api";

export function bannerFor(
	picks: readonly PickListItem[],
	told: readonly string[],
): { pick: PickListItem; homes: string[] } | null {
	for (const pick of picks) {
		if (pick.closed) continue;
		const homes = (pick.freshIds ?? []).filter((id) => !told.includes(id));
		if (homes.length > 0) return { pick, homes };
	}
	return null;
}

/** "2 new homes for Lily & Tom Chen" */
export function bannerTitle(pick: PickListItem, count: number): string {
	return `${count === 1 ? "A new home" : `${count} new homes`} for ${pick.clientName}`;
}
