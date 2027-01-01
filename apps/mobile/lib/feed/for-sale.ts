/**
 * Places with homes for sale come before those without (phase1639; owner,
 * 2026-12-31: 「先去把这些有 active listing 的小区和城市 … 最起码比其他没有的的这个
 * 优先级要高」). After what the buyer asked for and before what they seem to
 * like: a budget, a place chosen or typed in Search still decides first.
 *
 * Nothing is removed. On that day 773 of 889 filmed communities had homes for
 * sale, and the 61 of 89 filmed cities they are in.
 *
 * PURE.
 */
import type { CommunityCardV3 } from "./card-types";

export const hasHomes = (c: { homesForSale?: number | undefined }): boolean =>
	(c.homesForSale ?? 0) > 0;

/** Those that pass first, each part in the order it came in. */
export function firstThose<T>(
	items: readonly T[],
	pass: (item: T) => boolean,
): T[] {
	return [...items.filter(pass), ...items.filter((x) => !pass(x))];
}

/** The cities, by unit id, with a home for sale in one of their communities. */
export function citiesWithHomes(
	communities: readonly CommunityCardV3[],
): ReadonlySet<string> {
	return new Set(
		communities.flatMap((c) =>
			c.geoUnitId && hasHomes(c) ? [c.geoUnitId] : [],
		),
	);
}

/** A deck's order: not yet seen before seen, and in each those with homes first. */
export function inTurn<C extends { id: string; homesForSale?: number }>(
	communities: readonly C[],
	seen: ReadonlySet<string>,
): C[] {
	return firstThose(firstThose(communities, hasHomes), (c) => !seen.has(c.id));
}
