/**
 * The Search tab's first-visit tutorial (phase758), as data. Owner,
 * 2026-12-07, after the feed's tutorial gained a step pointing at Search:
 * 「没有看到 search 的页面的帮助」. `components/search/SearchTutorial.tsx`
 * draws it.
 *
 * One page since phase784 (owner: 「c+d」 off `/demos/tutorial-v1`): the
 * search box, the slots and kinds, the first tile and the Map button lit at
 * once, numbered, with a line each under them. Then two one-line tips (D),
 * once each, on later visits: the slots while nothing is chosen, a place once
 * something is.
 */

/** What the page lights on the Search tab's list. */
export type SearchTutorialTarget =
	| "slots"
	| "kinds"
	| "tile"
	| "box"
	| "switch";

/** One numbered item on the page: what it lights and its line. */
export interface SearchPageItem {
	n: number;
	targets: readonly SearchTutorialTarget[];
	words: string;
}

const ITEMS: readonly Omit<SearchPageItem, "n">[] = [
	{ targets: ["box"], words: "Type a city, a community or a school." },
	{
		targets: ["slots", "kinds"],
		words: "Say what you need. The list changes as you choose.",
	},
	{ targets: ["tile"], words: "Tap a place to watch its film." },
	{ targets: ["switch"], words: "Map shows the same places where they are." },
];

/**
 * The items whose control is on the page, numbered down it. A list with
 * nothing in it has no tile to point at, and that line is left out rather
 * than pointing at air.
 */
export function searchPageItems(
	has: Readonly<Partial<Record<SearchTutorialTarget, unknown>>>,
): SearchPageItem[] {
	return ITEMS.map((item) => ({
		...item,
		targets: item.targets.filter((t) => has[t] != null),
	}))
		.filter((item) => item.targets.length > 0)
		.map((item, i) => ({ ...item, n: i + 1 }));
}

/** A one-line tip on the Search tab (D). */
export type SearchTip = "slots" | "tile";

export const SEARCH_TIP_WORDS: Readonly<Record<SearchTip, string>> = {
	slots: "Tap Where, Price, Home or More to narrow the list",
	tile: "Tap a place to watch its film",
};

/** The list sits this long before a tip shows. */
export const SEARCH_TIP_AFTER_MS = 4000;

/**
 * The tip owed on the list: the slots while nothing is chosen, a place once
 * something is. Null when that one has been seen.
 */
export function searchTip(
	chosen: boolean,
	seen: readonly string[],
): SearchTip | null {
	const tip: SearchTip = chosen ? "tile" : "slots";
	return seen.includes(tip) ? null : tip;
}
