/**
 * Places with homes for sale come before those without (phase1639; owner,
 * 2026-12-31: 「先去把这些有 active listing 的小区和城市 … 最起码比其他没有的的这个
 * 优先级要高」). After what the buyer asked for and before what they seem to
 * like: a budget, a place chosen or typed in Search still decides first.
 *
 * Nothing is removed. On that day 773 of 889 filmed communities had homes for
 * sale, and the 61 of 89 filmed cities they are in.
 *
 * And before what is left to chance, the places where the most homes are sold
 * (phase1641; owner, 2026-12-31: 「你不能完全就是 random 呀，你得根据销量或者是它的
 * popularity … 跟 city 一样」). Until then a buyer who had shown nothing got the
 * communities by their row ids. What buyers watch and save is not counted: nine
 * phones had saved anything in a month, and they had been shown the first few
 * ids first.
 *
 * PURE.
 */
import type { CommunityCardV3 } from "./card-types";

/** Homes sold here since the feed's count began, two years back (`homeFacts`). */
const soldIn = (c: CommunityCardV3): number => c.homeFacts?.sales ?? 0;

/** The pool's own order, which everything keeps among equals: the most sold first. */
export function mostSold(
	communities: readonly CommunityCardV3[],
): CommunityCardV3[] {
	return [...communities].sort((a, b) => soldIn(b) - soldIn(a));
}

/** As many sales as the most sold (Big Canoe, 295), and a place is as much of a market as one can be. */
const MOST_SOLD = 300;

/** How much of a market a community is, 0–1, as the server says it of a city (`GeoUnit.heat`). */
export const communityHeat = (c: CommunityCardV3): number =>
	Math.sqrt(Math.min(1, soldIn(c) / MOST_SOLD));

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
