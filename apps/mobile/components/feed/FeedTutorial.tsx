/**
 * The feed's first-visit tutorial (phase416): one thing a step since phase989
 * (owner, 2026-12-12: 「一次一个」), and three steps since phase1084 — the
 * card (the swipe), the heart, and since phase1326 the swipe up to the
 * place's page, which is done on the card to be done with. With the in-card
 * page set aside (`PAGE_IN_CARD`) the third is the Explore button, as before.
 *
 * The steps are data (`lib/feed/tutorial.ts`). This file only knows where on
 * the card each control is — which it reads from the same constants the card
 * draws them with. The page itself is `TutorialOverlay` (phase758, shared
 * with the Search tab's walk-through).
 */
import { useEffect, useState } from "react";
import { StyleSheet } from "react-native";
import Animated, {
	Easing,
	useAnimatedStyle,
	useSharedValue,
	withRepeat,
	withTiming,
} from "react-native-reanimated";
import { TUTORIAL_STEPS, type TutorialTarget } from "../../lib/feed/tutorial";
import { DRAWER_STRIP } from "../../lib/gesture/drawer";
import { trackUsage } from "../../lib/usage/track";
import { useTutorialStore } from "../../state/tutorial";
import { colors } from "../../theme/tokens";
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
	/** The rest was walked through before the last step was in it. */
	lastOnly: boolean;
	/** The page is up: the last step is done. */
	opened: boolean;
	/** The last step done, or Skip. */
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
	// The page's top, showing under the film.
	const bar: TutorialBox = {
		x: card.x,
		y: card.y + card.height - DRAWER_STRIP,
		width: card.width,
		height: DRAWER_STRIP,
	};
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
		// The row reads mute, heart, share: the heart is one in
		// from the corner when the card can be shared.
		case "heart":
			return [padded(disc(shared ? 1 : 0))];
		case "page":
			return [bar];
		case "explore":
			return [padded(explore)];
	}
}

export function FeedTutorial({
	card,
	shared,
	lastOnly,
	opened,
	onDone,
}: FeedTutorialProps) {
	const steps = lastOnly ? TUTORIAL_STEPS.slice(-1) : TUTORIAL_STEPS;
	const [index, setIndex] = useState(0);

	const step = steps[Math.min(index, steps.length - 1)];
	// The tab bar is not on this page: it dims with it, from the store
	// (`TabBar`'s `spot`).
	const setBarSpot = useTutorialStore((s) => s.setBarSpot);
	useEffect(() => {
		setBarSpot([]);
		return () => setBarSpot(null);
	}, [setBarSpot]);
	const doing = step?.target === "page";
	const done = doing && opened;
	// biome-ignore lint/correctness/useExhaustiveDependencies: the page coming up is the trigger
	useEffect(() => {
		if (done) end(false);
	}, [done]);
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
			{...(doing
				? {
						doing: {
							top: card.y + 16,
							arrow: "↑",
							show: <Finger card={card} />,
						},
					}
				: {})}
		/>
	);
}

/** Where the finger goes: from over the bar up a quarter of the card. */
function Finger({ card }: { card: TutorialBox }) {
	const at = useSharedValue(0);
	useEffect(() => {
		at.value = withRepeat(
			withTiming(1, {
				duration: FINGER_MS,
				easing: Easing.inOut(Easing.cubic),
			}),
			-1,
		);
	}, [at]);
	const travel = card.height * 0.25;
	const style = useAnimatedStyle(() => ({
		// In at the start, out at the end, so the jump back is not seen.
		opacity: Math.min(1, at.value * 6, (1 - at.value) * 6),
		transform: [{ translateY: -travel * at.value }],
	}));
	return (
		<Animated.View
			pointerEvents="none"
			style={[
				styles.finger,
				{
					left: card.x + card.width / 2 - FINGER / 2,
					top: card.y + card.height - DRAWER_STRIP - FINGER * 1.5,
				},
				style,
			]}
		/>
	);
}

const FINGER = 50;
const FINGER_MS = 1700;

const styles = StyleSheet.create({
	finger: {
		position: "absolute",
		width: FINGER,
		height: FINGER,
		borderRadius: FINGER / 2,
		borderWidth: 2.5,
		borderColor: colors.onCard,
		backgroundColor: "rgba(255,255,255,0.32)",
	},
});
