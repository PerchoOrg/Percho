/**
 * The first-visit tutorial, as data and arithmetic. Two parts since phase784
 * (owner, 2026-12-07, off `/demos/tutorial-v1`: 「c+d」):
 *
 * - **One page** (C): the first time the feed shows a film, one dark page
 *   lights every control at once — the thumbs-down and the heart, Explore
 *   (and the deck over it), the tabs — each with two or three words beside
 *   it, and "Swipe for the next place" in the middle. A tap anywhere closes
 *   it. It replaced phase416/756's seven steps of Next, which most buyers
 *   skipped before step three. `components/feed/FeedTutorial.tsx` draws it.
 * - **Tips** (D): one line, once each, at the moment it matters — a film
 *   watched a while without a swipe, the third film, the first like, the
 *   fifth film. For whoever did not take the page in. `FeedTips` draws them.
 *
 * The dark page with its holes is shared with the Search tab's
 * (`lib/search/tutorial.ts`).
 */

/** The tutorial's dark page; the tab bar dims to the same. */
export const TUTORIAL_SCRIM = "rgba(14,13,11,0.78)";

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

/** A box with `pad` of air on every side. */
export function grow(box: Box, pad: number): Box {
	return {
		x: box.x - pad,
		y: box.y - pad,
		width: box.width + pad * 2,
		height: box.height + pad * 2,
	};
}

/**
 * The dark page as one SVG path: the page, then each hole as a rounded box.
 * Drawn with `fillRule="evenodd"`, every hole is left clear — one view for
 * any number of windows, where four dark views around a hole managed one.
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

/** The words on the feed's page. */
export const FEED_PAGE = {
	swipe: "Swipe for the next place",
	dislike: "Hide",
	heart: "Save",
	explore: "Schools, the commute,\nthe homes there",
	/** Over the three tabs the page lights, in bar order. */
	tabs: [
		{ key: "search", words: "Find by budget" },
		{ key: "saved", words: "What you liked" },
		{ key: "you", words: "Your answers" },
	],
} as const;

/** What the button over Explore opens, in the page's words. */
export function deckWords(deckLabel: string): string {
	return deckLabel === "Homes" ? "Homes for sale here" : "The communities here";
}

/** A one-line tip on the feed (D). */
export type FeedTip = "swipe" | "heart" | "saved" | "explore";

export const FEED_TIP_WORDS: Readonly<Record<FeedTip, string>> = {
	swipe: "← Swipe left for the next place",
	heart: "Like it? The heart saves it.",
	saved: "Your likes are kept here ↓",
	explore: "Explore: schools, the commute, the homes →",
};

/** A film watched this long without a swipe brings the swipe tip. */
export const SWIPE_TIP_AFTER_MS = 8000;
/** A tip that arrives with a card waits for the card to settle. */
export const CARD_TIP_AFTER_MS = 1500;
/** A tip goes by itself after this long. */
export const TIP_SHOWN_MS = 7000;

/**
 * The tip a film brings as it comes to the front, by how many films the
 * buyer has reached (the first is 1): the heart on the third, Explore on the
 * fifth or any later one while it is owed. Null when nothing is owed.
 */
export function tipForFilm(
	nth: number,
	seen: readonly string[],
): FeedTip | null {
	if (nth >= 3 && !seen.includes("heart")) return "heart";
	if (nth >= 5 && !seen.includes("explore")) return "explore";
	return null;
}
