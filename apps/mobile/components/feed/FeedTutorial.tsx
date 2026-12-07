/**
 * The feed's first-visit tutorial (phase416; owner, 2026-11-28: 「第一次使用
 * 应该给一套教程」): a few steps over the first card, each one lighting the
 * control it is about, then two about tabs in the bar (phase756).
 *
 * The steps are data (`lib/feed/tutorial.ts`). This file only knows where on
 * the card each control is — which it reads from the same constants the card
 * draws them with. The page itself is `TutorialOverlay` (phase758, shared
 * with the Search tab's walk-through).
 */
import { useEffect, useState } from "react";
import {
	type TutorialTarget,
	isTabTarget,
	tutorialSteps,
} from "../../lib/feed/tutorial";
import { trackUsage } from "../../lib/usage/track";
import { useTutorialStore } from "../../state/tutorial";
import {
	type TutorialBox,
	TutorialOverlay,
	WINDOW_PAD,
} from "../TutorialOverlay";
import { CORNER_DISC, CORNER_GAP, CORNER_INSET } from "../cards/CardCorner";
import {
	ACTIONS_BOTTOM,
	ACTIONS_RIGHT,
	ACTIONS_WIDTH,
	ACTION_CELL,
	ACTION_GAP,
} from "../cards/CommunityFace";

interface FeedTutorialProps {
	/** The card in front, in the coordinates of the view this fills. */
	card: TutorialBox;
	/** The card has a share disc, which sits in the corner past the heart. */
	shared: boolean;
	/** The button over Explore, when the card has one. */
	deckLabel?: string;
	/** The last step's button, or Skip. */
	onDone: () => void;
}

/** Where a step's control is on the card; null for a step that is not about one. */
function windowFor(
	target: TutorialTarget,
	card: TutorialBox,
	shared: boolean,
): TutorialBox | null {
	const disc = (fromRight: number): TutorialBox => ({
		x:
			card.x +
			card.width -
			CORNER_INSET -
			CORNER_DISC -
			fromRight * (CORNER_DISC + CORNER_GAP) -
			WINDOW_PAD,
		y: card.y + CORNER_INSET - WINDOW_PAD,
		width: CORNER_DISC + WINDOW_PAD * 2,
		height: CORNER_DISC + WINDOW_PAD * 2,
	});
	// The column at the card's lower right: Explore, and the deck over it
	// when the card has one. `fromBottom` counts buttons up from the lowest.
	const action = (fromBottom: number): TutorialBox => ({
		x: card.x + card.width - ACTIONS_RIGHT - ACTIONS_WIDTH,
		y:
			card.y +
			card.height -
			ACTIONS_BOTTOM -
			(fromBottom + 1) * ACTION_CELL -
			fromBottom * ACTION_GAP -
			WINDOW_PAD,
		width: ACTIONS_WIDTH,
		height: ACTION_CELL + WINDOW_PAD * 2,
	});
	switch (target) {
		case "none":
		case "you":
		case "search":
			return null;
		// The row reads mute, thumbs-down, heart, share: the heart is one in
		// from the corner when the card can be shared.
		case "heart":
			return disc(shared ? 1 : 0);
		case "dislike":
			return disc(shared ? 2 : 1);
		case "explore":
			return action(0);
		case "deck":
			return action(1);
	}
}

export function FeedTutorial({
	card,
	shared,
	deckLabel,
	onDone,
}: FeedTutorialProps) {
	const steps = tutorialSteps(deckLabel);
	const [index, setIndex] = useState(0);

	const step = steps[Math.min(index, steps.length - 1)];
	// The tab bar is not on this page: it dims, and lights a step's tab, from
	// the store (`TabBar`'s `spot`).
	const setBarSpot = useTutorialStore((s) => s.setBarSpot);
	const target = step?.target ?? "none";
	useEffect(() => {
		setBarSpot(isTabTarget(target) ? target : "none");
	}, [target, setBarSpot]);
	useEffect(() => () => setBarSpot(null), [setBarSpot]);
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
			hole={windowFor(step.target, card, shared)}
			title={step.title}
			body={step.body}
			arrows={step.target === "none"}
			captionAtFoot={isTabTarget(step.target)}
			dots={steps.map((s) => s.target)}
			index={index}
			lastLabel="Start exploring"
			skipLabel="Skip the tutorial"
			onNext={() => (last ? end(false) : setIndex(index + 1))}
			onSkip={() => end(true)}
		/>
	);
}
