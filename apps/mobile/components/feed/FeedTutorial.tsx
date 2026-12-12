/**
 * The feed's first-visit tutorial (phase416): one thing a step since phase989
 * — the card (the swipe), the heart, the thumbs-down, share, the place's own
 * deck, Explore, then each tab in the bar on its own (owner, 2026-12-12:
 * 「一次一个」). phase785 lit neighbouring controls together.
 *
 * The steps are data (`lib/feed/tutorial.ts`). This file only knows where on
 * the card each control is — which it reads from the same constants the card
 * draws them with. The page itself is `TutorialOverlay` (phase758, shared
 * with the Search tab's walk-through).
 */
import { useEffect, useState } from "react";
import { type TutorialTarget, tutorialSteps } from "../../lib/feed/tutorial";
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
	/** An agent's bar has an Agent tab, and the walk-through a step for it. */
	agent: boolean;
	/** The last step's button, or Skip. */
	onDone: () => void;
}

/** Room the swipe step's words need above the card, to light the card. */
const CARD_CAPTION_ROOM = 140;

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
		case "tab":
			return [];
		// The card lit, its words over it — where there is room above it for
		// them; on a short screen the whole page stays dark, as before phase989.
		case "card":
			return card.y >= CARD_CAPTION_ROOM ? [card] : [];
		// The row reads mute, thumbs-down, heart, share: the heart is one in
		// from the corner when the card can be shared.
		case "heart":
			return [padded(disc(shared ? 1 : 0))];
		case "down":
			return [padded(disc(shared ? 2 : 1))];
		case "share":
			return [padded(disc(0))];
		case "deck":
			return hasDeck ? [padded(action(1))] : [];
		case "explore":
			return [padded(action(0))];
	}
}

export function FeedTutorial({
	card,
	shared,
	deckLabel,
	agent,
	onDone,
}: FeedTutorialProps) {
	const steps = tutorialSteps({ deckLabel, shared, agent });
	const [index, setIndex] = useState(0);

	const step = steps[Math.min(index, steps.length - 1)];
	// The tab bar is not on this page: it dims, and lights a tab step's one
	// tab, from the store (`TabBar`'s `spot`).
	const setBarSpot = useTutorialStore((s) => s.setBarSpot);
	const target = step?.target ?? "card";
	const tab = step?.tab;
	useEffect(() => {
		setBarSpot(target === "tab" && tab !== undefined ? [tab] : []);
	}, [target, tab, setBarSpot]);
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
			arrows={step.target === "card"}
			captionAtFoot={step.target === "tab"}
			dots={steps.map((s) => s.tab ?? s.target)}
			index={index}
			lastLabel="Start exploring"
			skipLabel="Skip the tutorial"
			onNext={() => (last ? end(false) : setIndex(index + 1))}
			onSkip={() => end(true)}
		/>
	);
}
