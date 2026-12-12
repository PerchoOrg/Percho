/**
 * The feed's first-visit tutorial (phase416), as data: which steps, in what
 * order, pointing at what. `components/feed/FeedTutorial.tsx` draws it.
 *
 * One thing a step since phase989 (owner, 2026-12-12: 「之前guide说一次展示
 * 多个按钮 不好 一次一个」, on `/demos/questions-and-guide-v1`: 「可以」): the
 * card itself (the swipe), the heart, the thumbs-down, share, the place's
 * own deck, Explore, then each tab in the bar on its own — Agent too, for
 * an agent. phase785 had lit neighbouring controls together, four steps.
 */

/**
 * What a step points at: the card, one of its controls, or one tab in the
 * bar (`tab` names it).
 */
export type TutorialTarget =
	| "card"
	| "heart"
	| "down"
	| "share"
	| "deck"
	| "explore"
	| "tab";

/** The tutorial's dark page; the tab bar dims to the same. */
export const TUTORIAL_SCRIM = "rgba(14,13,11,0.78)";

/**
 * The panel the words sit on (phase994): solid, so they never read over what
 * is under the dark page (owner, 2026-12-12: 「guide里的文字错位了 … 很多
 * overlap」).
 */
export const TUTORIAL_PANEL = "rgba(22,24,23,0.97)";

export interface TutorialStep {
	target: TutorialTarget;
	/** The tab a `tab` step lights, by its key in the bar. */
	tab?: string;
	title: string;
	body: string;
}

export function tutorialSteps({
	deckLabel,
	shared,
	agent,
}: {
	/** The button over Explore ("Homes" / "Communities"), when the card has one. */
	deckLabel?: string | undefined;
	/** The card has a share disc. */
	shared: boolean;
	/** An agent's bar has an Agent tab. */
	agent: boolean;
}): TutorialStep[] {
	return [
		{
			target: "card",
			title: "Swipe to look around",
			body: "Swipe left for the next place. Swipe right to go back.",
		},
		{
			target: "heart",
			title: "Like it",
			body: "The heart keeps it in Saved and brings more places like it.",
		},
		{
			target: "down",
			title: "Not for you",
			body: "The thumbs-down hides it. You’ll see fewer like it.",
		},
		...(shared
			? [
					{
						target: "share" as const,
						title: "Share it",
						body: "Send this tour to a friend, or to a client.",
					},
				]
			: []),
		...(deckLabel
			? [
					deckLabel === "Homes"
						? {
								target: "deck" as const,
								title: "Homes for sale",
								body: "What’s for sale in this neighborhood right now.",
							}
						: {
								target: "deck" as const,
								title: "Communities",
								body: "The neighborhoods inside this city.",
							},
				]
			: []),
		{
			target: "explore",
			title: "Explore",
			body: "Schools, the commute and what’s nearby.",
		},
		{
			target: "tab",
			tab: "search",
			title: "Search",
			body: "Find places by budget, schools and the commute.",
		},
		{
			target: "tab",
			tab: "saved",
			title: "Saved",
			body: "Everything you liked, in one place.",
		},
		...(agent
			? [
					{
						target: "tab" as const,
						tab: "agent",
						title: "Agent",
						body: "Send picks to clients, look up a home, make your Spotlights.",
					},
				]
			: []),
		{
			target: "tab",
			tab: "you",
			title: "You",
			body: "Your answers and your settings.",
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

/**
 * Where the words' panel goes, as its top (phase994): in the largest stretch
 * of the page the lit windows leave free — snug against the window it is
 * about when that stretch is above or below them all, in the middle of a
 * stretch between two — and never past `topLimit` (the status bar) or
 * `bottomLimit`. `atFoot`: on the page's foot, over the tab it is about. No
 * window: the middle of the page.
 */
export function panelTop({
	holes,
	panelHeight,
	topLimit,
	bottomLimit,
	atFoot = false,
	gap = 16,
}: {
	holes: readonly Box[];
	panelHeight: number;
	topLimit: number;
	bottomLimit: number;
	atFoot?: boolean;
	gap?: number;
}): number {
	const clamp = (top: number) =>
		Math.max(topLimit, Math.min(top, bottomLimit - panelHeight));
	if (atFoot) return clamp(bottomLimit - panelHeight);
	if (holes.length === 0) {
		return clamp(topLimit + (bottomLimit - topLimit - panelHeight) / 2);
	}
	const sorted = [...holes].sort((a, b) => a.y - b.y);
	type Stretch = {
		from: number;
		to: number;
		place: "above" | "below" | "between";
	};
	const stretches: Stretch[] = [];
	const first = sorted[0] as Box;
	stretches.push({ from: topLimit, to: first.y - gap, place: "above" });
	let reach = first.y + first.height;
	for (const h of sorted.slice(1)) {
		if (h.y > reach)
			stretches.push({ from: reach + gap, to: h.y - gap, place: "between" });
		reach = Math.max(reach, h.y + h.height);
	}
	stretches.push({ from: reach + gap, to: bottomLimit, place: "below" });
	const room = (s: Stretch) => s.to - s.from;
	const fits = stretches.filter((s) => room(s) >= panelHeight);
	const pick = (fits.length > 0 ? fits : stretches).reduce((best, s) =>
		room(s) > room(best) ? s : best,
	);
	const top =
		pick.place === "above"
			? pick.to - panelHeight
			: pick.place === "below"
				? pick.from
				: pick.from + (room(pick) - panelHeight) / 2;
	return clamp(top);
}
