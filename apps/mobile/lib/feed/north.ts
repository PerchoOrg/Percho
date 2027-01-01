/**
 * The feed starts in the north of Atlanta (phase1642; owner, 2026-12-31, of an
 * order by homes sold alone: 「我们主要是在推亚特兰大北部，从这些 agent … 刚开始的
 * 时候，可以从这些北部的城市和 community 开始，然后再混杂着这些销量比较高的」).
 *
 * The first few are northern, then one from anywhere else and one northern in
 * turn, each side best first. Only while the buyer has shown nothing of where
 * they look: a heart, or a search, and their own taste decides.
 *
 * PURE.
 */
import type { SearchSignals } from "./search-signals";
import { searchNarrows } from "./search-signals";
import type { SignalState } from "./signals";

/**
 * The northern cities, by page slug: a list made by hand, of what people call
 * North Atlanta. Most of what KW North Atlanta's agents sold from July to
 * December 2026 is in them. Buford, Sugar Hill and Lawrenceville are not here.
 */
const NORTH: ReadonlySet<string> = new Set([
	"alpharetta-ga",
	"canton-ga",
	"cumming-ga",
	"duluth-ga",
	"dunwoody-ga",
	"johns-creek-ga",
	"marietta-ga",
	"milton-ga",
	"peachtree-corners-ga",
	"roswell-ga",
	"sandy-springs-ga",
	"suwanee-ga",
	"woodstock-ga",
]);

/** Alpharetta, the middle of them: where a phone that is not in Georgia is taken to stand. */
export const NORTH_MIDDLE = { lat: 34.08, lng: -84.28 };

/** Is a city's unit id ("city:alpharetta-ga") one of them. */
export const isNorthern = (unitId: string | undefined): boolean =>
	unitId?.startsWith("city:") === true && NORTH.has(unitId.slice(5));

/** How many communities, and how many cities, are northern before the mixing starts. */
export const NORTH_COMMUNITIES = 12;
export const NORTH_CITIES = 3;

/** Whether the buyer has yet to say or show where they look. */
export function startsNorth(
	signals: SignalState,
	search: SearchSignals | undefined,
): boolean {
	return (
		signals.likedCommunityIds.length === 0 &&
		signals.likedListingIds.length === 0 &&
		(signals.likedAreaIds ?? []).length === 0 &&
		signals.scope === undefined &&
		!searchNarrows(search) &&
		(search?.queries ?? []).length === 0
	);
}

/**
 * `items` with the northern ones first, then in turn with the rest. It never
 * crosses a `group` — a run of equals, such as those with homes for sale —
 * and when one side of a group runs out the other goes on.
 */
export function northFirst<T>(
	items: readonly T[],
	opts: {
		north: (item: T) => boolean;
		/** How many northern ones before the mixing. */
		start: number;
		/** How many the buyer has been dealt already. */
		before?: number;
		group?: (item: T) => string;
	},
): T[] {
	const { north, start, before = 0, group = () => "" } = opts;
	const runs: T[][] = [];
	let last: string | undefined;
	for (const item of items) {
		const key = group(item);
		if (key !== last) runs.push([]);
		last = key;
		runs[runs.length - 1]?.push(item);
	}
	const out: T[] = [];
	for (const run of runs) {
		const northern = run.filter(north);
		const rest = run.filter((x) => !north(x));
		for (const _ of run) {
			const at = before + out.length - start;
			const [turn, other] =
				at < 0 || at % 2 === 1 ? [northern, rest] : [rest, northern];
			const next = turn.shift() ?? other.shift();
			if (next !== undefined) out.push(next);
		}
	}
	return out;
}
