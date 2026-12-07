/**
 * The feed's first-visit tutorial (phase416), as data: which steps, in what
 * order, pointing at what. `components/feed/FeedTutorial.tsx` draws it.
 *
 * One step per thing a buyer can DO on a card, in the order they will want
 * them: look around, say yes, say no, find out more, go inside. The deck step
 * is only for a card that has an inside — a city's communities.
 *
 * Then two off the card (phase756; owner, 2026-12-07: 「有很多最新功能 第一次
 * 下载app的新手教程也要更新」): the question cards, whose answers are kept on
 * the You tab, and Search, which finds communities by what the buyer needs.
 * Each lights its tab in the bar.
 */

/**
 * What a step points at: a control on the card, a tab in the bar (`you`,
 * `search`), or `none` for the one about the card itself.
 */
export type TutorialTarget =
	| "none"
	| "heart"
	| "dislike"
	| "explore"
	| "deck"
	| "you"
	| "search";

/** The steps that point at a tab in the bar rather than at the card. */
export function isTabTarget(
	target: TutorialTarget,
): target is "you" | "search" {
	return target === "you" || target === "search";
}

/** The tutorial's dark page; the tab bar dims to the same. */
export const TUTORIAL_SCRIM = "rgba(14,13,11,0.78)";

export interface TutorialStep {
	target: TutorialTarget;
	title: string;
	body: string;
}

/**
 * @param deckLabel the button over Explore ("Community"), when
 * the card in front has one.
 */
export function tutorialSteps(deckLabel?: string): TutorialStep[] {
	const steps: TutorialStep[] = [
		{
			target: "none",
			title: "Swipe to look around",
			body: "Swipe left for the next place. Swipe right to go back.",
		},
		{
			target: "heart",
			title: "Like a place",
			body: "Tap the heart. It is kept in Saved, and you’ll see more places like it.",
		},
		{
			target: "dislike",
			title: "Not for you?",
			body: "Tap the thumbs-down and it won’t be shown again.",
		},
		{
			target: "explore",
			title: "See what it’s like to live there",
			body: "Tap Explore for schools, the commute and the homes there.",
		},
	];
	if (deckLabel) {
		steps.push({
			target: "deck",
			title: "Go inside",
			body: `${deckLabel} opens what is inside this place.`,
		});
	}
	steps.push(
		{
			target: "you",
			title: "A few questions along the way",
			body: "Some cards ask what you’d pick, like your budget. Your answers put places in your order and never hide one. Change them any time on You.",
		},
		{
			target: "search",
			title: "Looking for something?",
			body: "Search finds communities by budget, schools, the commute and the kind of home.",
		},
	);
	return steps;
}
