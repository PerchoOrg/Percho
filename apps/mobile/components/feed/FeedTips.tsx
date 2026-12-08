/**
 * The feed's one-line tips (phase784; which and when: `lib/feed/tutorial.ts`),
 * each by the control it is about: the swipe over the card's lower part, the
 * heart under its disc, Explore to the left of its button, Saved just over
 * its tab. Positions come from the card's own constants (`cardControls`).
 */
import { FEED_TIP_WORDS, type FeedTip } from "../../lib/feed/tutorial";
import { TipBubble } from "../TipBubble";
import type { TutorialBox } from "../TutorialOverlay";
import { CORNER_INSET } from "../cards/CardCorner";
import { cardControls } from "./FeedTutorial";

/** Bubble ↔ control. */
const GAP = 10;
/** About half a one-line bubble's height. */
const HALF_LINE = 21;

export function FeedTips({
	tip,
	card,
	shared,
	onDismiss,
}: {
	tip: FeedTip;
	/** The card in front, in the coordinates of the view this fills. */
	card: TutorialBox;
	shared: boolean;
	onDismiss: () => void;
}) {
	const c = cardControls(card, shared);
	// The view this fills is the card's width and a gutter each side, and
	// ends at the tab bar.
	const pageWidth = card.x * 2 + card.width;
	const place = (() => {
		switch (tip) {
			case "swipe":
				return {
					left: card.x + 24,
					maxWidth: card.width - 48,
					top: card.y + card.height * 0.6,
				};
			case "heart":
				return {
					right: card.x + CORNER_INSET,
					maxWidth: 250,
					top: c.heart.y + c.heart.height + GAP,
				};
			case "explore":
				return {
					right: pageWidth - c.explore.x + GAP,
					maxWidth: c.explore.x - card.x - 24,
					top: c.explore.y + c.explore.height / 2 - HALF_LINE,
				};
			case "saved": {
				// Its arrow, the last thing in the line, over the Saved tab.
				const savedCentre = (pageWidth * 2.5) / 4;
				return { right: pageWidth - savedCentre - 20, bottom: GAP };
			}
		}
	})();
	return (
		<TipBubble
			words={FEED_TIP_WORDS[tip]}
			place={place}
			onDismiss={onDismiss}
		/>
	);
}
