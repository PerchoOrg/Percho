/**
 * The feed's first-visit tutorial (phase416): one thing a step since phase989
 * (owner, 2026-12-12: 「一次一个」), and four steps since phase1083 — the card
 * (the swipe), the heart, the thumbs-down, Explore.
 *
 * The steps are data (`lib/feed/tutorial.ts`). This file only knows where on
 * the card each control is — which it reads from the same constants the card
 * draws them with. The page itself is `TutorialOverlay` (phase758, shared
 * with the Search tab's walk-through).
 */
import { useEffect, useState } from "react";
import { TUTORIAL_STEPS, type TutorialTarget } from "../../lib/feed/tutorial";
import { trackUsage } from "../../lib/usage/track";
import { useTutorialStore } from "../../state/tutorial";
import { type TutorialBox, TutorialOverlay, padded } from "../TutorialOverlay";
import { CORNER_DISC, CORNER_GAP, CORNER_INSET } from "../cards/CardCorner";
import {
	ACTIONS_BOTTOM,
	ACTIONS_RIGHT,
	ACTIONS_WIDTH,
	ACTION_CELL,
} from "../cards/CommunityFace";

interface FeedTutorialProps {
	/** The card in front, in the coordinates of the view this fills. */
	card: TutorialBox;
	/** The card has a share disc, which sits in the corner past the heart. */
	shared: boolean;
	/** The last step's button, or Skip. */
	onDone: () => void;
}

/** The windows a step lights on the card; none for a step not about it. */
function windowsFor(
	target: TutorialTarget,
	card: TutorialBox,
	shared: boolean,
): TutorialBox[] {
	const disc = (fromRight: number): TutorialBox => ({
		x:
			card.x +
			card.width -
			CORNER_INSET -
			CORNER_DISC -
			fromRight * (CORNER_DISC + CORNER_GAP),
		y: card.y + CORNER_INSET,
		width: CORNER_DISC,
		height: CORNER_DISC,
	});
	// Explore: the lowest button of the column at the card's lower right.
	const explore: TutorialBox = {
		x: card.x + card.width - ACTIONS_RIGHT - ACTIONS_WIDTH,
		y: card.y + card.height - ACTIONS_BOTTOM - ACTION_CELL,
		width: ACTIONS_WIDTH,
		height: ACTION_CELL,
	};
	switch (target) {
		// The swipe is the whole card's: no window, the words and the arrows in
		// the middle of the page (phase994 — a lit card left no room for them).
		case "card":
			return [];
		// The row reads mute, thumbs-down, heart, share: the heart is one in
		// from the corner when the card can be shared.
		case "heart":
			return [padded(disc(shared ? 1 : 0))];
		case "down":
			return [padded(disc(shared ? 2 : 1))];
		case "explore":
			return [padded(explore)];
	}
}

export function FeedTutorial({ card, shared, onDone }: FeedTutorialProps) {
	const steps = TUTORIAL_STEPS;
	const [index, setIndex] = useState(0);

	const step = steps[Math.min(index, steps.length - 1)];
	// The tab bar is not on this page: it dims with it, from the store
	// (`TabBar`'s `spot`).
	const setBarSpot = useTutorialStore((s) => s.setBarSpot);
	useEffect(() => {
		setBarSpot([]);
		return () => setBarSpot(null);
	}, [setBarSpot]);
	if (!step) return null;
	const last = index >= steps.length - 1;
	const end = (skipped: boolean) => {
		trackUsage({
			type: "tutorial_end",
			step: index,
			steps: steps.length,
			skipped,
		});
		onDone();
	};

	return (
		<TutorialOverlay
			holes={windowsFor(step.target, card, shared)}
			title={step.title}
			body={step.body}
			arrows={step.target === "card"}
			dots={steps.map((s) => s.target)}
			index={index}
			lastLabel="Start exploring"
			skipLabel="Skip the tutorial"
			onNext={() => (last ? end(false) : setIndex(index + 1))}
			onSkip={() => end(true)}
		/>
	);
}
