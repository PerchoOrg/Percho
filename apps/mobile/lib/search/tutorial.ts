/**
 * The Search tab's first-visit walk-through (phase758), as data. Owner,
 * 2026-12-07, after the feed's tutorial gained a step pointing at Search:
 * 「没有看到 search 的页面的帮助」 — the page itself said nothing about how it
 * works. `components/search/SearchTutorial.tsx` draws it.
 *
 * One step per thing on the list's face, top to bottom as the buyer will use
 * them: say what you need, or pick a kind; open a place; type a name; see the
 * places on the map.
 */

/** What a step points at on the Search tab's list. */
export type SearchTutorialTarget =
	| "slots"
	| "kinds"
	| "tile"
	| "box"
	| "switch";

export interface SearchTutorialStep {
	target: SearchTutorialTarget;
	title: string;
	body: string;
}

const STEPS: readonly SearchTutorialStep[] = [
	{
		target: "slots",
		title: "Say what you need",
		body: "Tap Where, Price, Home or More. The list changes as you choose.",
	},
	{
		target: "kinds",
		title: "Or pick a kind",
		body: "New, gated, on a lake, golf: one tap narrows the list.",
	},
	{
		target: "tile",
		title: "Watch a place",
		body: "Tap one to watch its film, then swipe through the rest of what you found.",
	},
	{
		target: "box",
		title: "Know a name?",
		body: "Type a city, a community or a school.",
	},
	{
		target: "switch",
		title: "See them on a map",
		body: "Map shows the same places where they are.",
	},
];

/**
 * The steps whose control is on the page. A list with nothing in it has no
 * tile to point at, and that step is left out rather than pointing at air.
 */
export function searchTutorialSteps(
	has: Readonly<Partial<Record<SearchTutorialTarget, unknown>>>,
): SearchTutorialStep[] {
	return STEPS.filter((s) => has[s.target] != null);
}
