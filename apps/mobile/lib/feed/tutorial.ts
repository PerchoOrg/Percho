/**
 * The feed's first-visit tutorial (phase416), as data: which steps, in what
 * order, pointing at what. `components/feed/FeedTutorial.tsx` draws it.
 *
 * Four steps since phase785 (owner, 2026-12-07, off `/demos/tutorial-v1`:
 * 「选方案a」 — seven steps of Next were skipped before the third): controls
 * that sit together are lit together. Look around; say yes or no (the heart
 * and the thumbs-down); find out more (Explore, and the deck over it when the
 * card has one); then the Search, Saved and You tabs in the bar.
 */

/**
 * What a step points at: the card itself (`none`), the heart and the
 * thumbs-down, the column at the card's lower right, or the tab bar.
 */
export type TutorialTarget = "none" | "verdicts" | "actions" | "tabs";

/** The tutorial's dark page; the tab bar dims to the same. */
export const TUTORIAL_SCRIM = "rgba(14,13,11,0.78)";

/** The tabs the bar step leaves lit. */
export const TUTORIAL_TABS: readonly string[] = ["search", "saved", "you"];

export interface TutorialStep {
	target: TutorialTarget;
	title: string;
	body: string;
}

/**
 * @param deckLabel the button over Explore ("Homes" / "Community"), when
 * the card in front has one.
 */
export function tutorialSteps(deckLabel?: string): TutorialStep[] {
	return [
		{
			target: "none",
			title: "Swipe to look around",
			body: "Swipe left for the next place. Swipe right to go back.",
		},
		{
			target: "verdicts",
			title: "Like it, or not",
			body: "The heart keeps it in Saved and brings more like it. The thumbs-down hides it.",
		},
		deckLabel
			? {
					target: "actions",
					title: "Find out more",
					body: `Explore: schools, the commute and the homes there. ${deckLabel}: ${
						deckLabel === "Homes"
							? "what’s for sale inside"
							: "the communities inside"
					}.`,
				}
			: {
					target: "actions",
					title: "See what it’s like to live there",
					body: "Tap Explore for schools, the commute and the homes there.",
				},
		{
			target: "tabs",
			title: "Search, Saved, You",
			body: "Search finds places by budget, schools and the commute. Saved keeps what you liked. Your answers are on You.",
		},
	];
}

/** A box on the page. */
export interface Box {
	x: number;
	y: number;
	width: number;
	height: number;
}

/** The smallest box holding both. */
export function union(a: Box, b: Box): Box {
	const x = Math.min(a.x, b.x);
	const y = Math.min(a.y, b.y);
	return {
		x,
		y,
		width: Math.max(a.x + a.width, b.x + b.width) - x,
		height: Math.max(a.y + a.height, b.y + b.height) - y,
	};
}

/**
 * The dark page as one SVG path: the page, then each hole as a rounded box.
 * Drawn with `fillRule="evenodd"`, every hole is left clear — Search's last
 * step lights the box at the top and the Map button at the foot at once.
 */
export function scrimPath(
	width: number,
	height: number,
	holes: readonly Box[],
	radius = 18,
): string {
	const parts = [`M0 0H${width}V${height}H0Z`];
	for (const h of holes) {
		const r = Math.max(0, Math.min(radius, h.width / 2, h.height / 2));
		const x2 = h.x + h.width;
		const y2 = h.y + h.height;
		parts.push(
			`M${h.x + r} ${h.y}H${x2 - r}A${r} ${r} 0 0 1 ${x2} ${h.y + r}` +
				`V${y2 - r}A${r} ${r} 0 0 1 ${x2 - r} ${y2}` +
				`H${h.x + r}A${r} ${r} 0 0 1 ${h.x} ${y2 - r}` +
				`V${h.y + r}A${r} ${r} 0 0 1 ${h.x + r} ${h.y}Z`,
		);
	}
	return parts.join("");
}
