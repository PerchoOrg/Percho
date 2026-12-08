/**
 * The Search tab's first-visit walk-through (phase758), as data. Owner,
 * 2026-12-07, after the feed's tutorial gained a step pointing at Search:
 * 「没有看到 search 的页面的帮助」 — the page itself said nothing about how it
 * works. `components/search/SearchTutorial.tsx` draws it.
 *
 * Three steps since phase785 (owner, off `/demos/tutorial-v1`: 「选方案a」):
 * say what you need (the slots and the kinds together); open a place; type a
 * name or see the map (the box and the Map button together).
 */

/** A control on the Search tab's list that a step lights. */
export type SearchTutorialTarget =
	| "slots"
	| "kinds"
	| "tile"
	| "box"
	| "switch";

export interface SearchTutorialStep {
	/** The controls lit together. */
	targets: readonly SearchTutorialTarget[];
	title: string;
	body: string;
}

const STEPS: readonly SearchTutorialStep[] = [
	{
		targets: ["slots", "kinds"],
		title: "Say what you need",
		body: "Tap Where, Price, Home or More, or pick a kind. The list changes as you choose.",
	},
	{
		targets: ["tile"],
		title: "Watch a place",
		body: "Tap one to watch its film, then swipe through the rest of what you found.",
	},
	{
		targets: ["box", "switch"],
		title: "Know a name? Want a map?",
		body: "Type a city, a community or a school. Map shows the same places where they are.",
	},
];

/**
 * The steps with a control on the page, each lighting only those of its
 * controls that are there. A list with nothing in it has no tile to point
 * at, and that step is left out rather than pointing at air.
 */
export function searchTutorialSteps(
	has: Readonly<Partial<Record<SearchTutorialTarget, unknown>>>,
): SearchTutorialStep[] {
	return STEPS.map((s) => ({
		...s,
		targets: s.targets.filter((t) => has[t] != null),
	})).filter((s) => s.targets.length > 0);
}
