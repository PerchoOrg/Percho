/**
 * The feed's first-visit tutorial (phase416; owner, 2026-11-28: 「第一次使用
 * 应该给一套教程」): four steps over the first card since phase785 — the
 * swipe, the heart and thumbs-down lit together, Explore and the button over
 * it lit together, then the Search, Saved and You tabs in the bar.
 *
 * The steps are data (`lib/feed/tutorial.ts`). This file only knows where on
 * the card each control is — which it reads from the same constants the card
 * draws them with. The page itself is `TutorialOverlay` (phase758, shared
 * with the Search tab's walk-through).
 */
import { useEffect, useState } from "react";
import {
	TUTORIAL_TABS,
	type TutorialTarget,
	tutorialSteps,
	union,
} from "../../lib/feed/tutorial";
import { trackUsage } from "../../lib/usage/track";
import { useTutorialStore } from "../../state/tutorial";
import { type TutorialBox, TutorialOverlay, padded } from "../TutorialOverlay";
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

/** The windows a step lights on the card; none for a step not about it. */
function windowsFor(
	target: TutorialTarget,
	card: TutorialBox,
	shared: boolean,
	hasDeck: boolean,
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
	// The column at the card's lower right: Explore, and the deck over it
	// when the card has one. `fromBottom` counts buttons up from the lowest.
	const action = (fromBottom: number): TutorialBox => ({
		x: card.x + card.width - ACTIONS_RIGHT - ACTIONS_WIDTH,
		y:
			card.y +
			card.height -
			ACTIONS_BOTTOM -
			(fromBottom + 1) * ACTION_CELL -
			fromBottom * ACTION_GAP,
		width: ACTIONS_WIDTH,
		height: ACTION_CELL,
	});
	switch (target) {
		case "none":
		case "tabs":
			return [];
		// The row reads mute, thumbs-down, heart, share: the heart is one in
		// from the corner when the card can be shared.
		case "verdicts":
			return [padded(union(disc(shared ? 2 : 1), disc(shared ? 1 : 0)))];
		case "actions":
			return [padded(hasDeck ? union(action(1), action(0)) : action(0))];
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
	// The tab bar is not on this page: it dims, and lights the tabs step's
	// tabs, from the store (`TabBar`'s `spot`).
	const setBarSpot = useTutorialStore((s) => s.setBarSpot);
	const target = step?.target ?? "none";
	useEffect(() => {
		setBarSpot(target === "tabs" ? TUTORIAL_TABS : []);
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
			holes={windowsFor(step.target, card, shared, !!deckLabel)}
			title={step.title}
			body={step.body}
			arrows={step.target === "none"}
			captionAtFoot={step.target === "tabs"}
			dots={steps.map((s) => s.target)}
			index={index}
			lastLabel="Start exploring"
			skipLabel="Skip the tutorial"
			onNext={() => (last ? end(false) : setIndex(index + 1))}
			onSkip={() => end(true)}
		/>
	);
}
