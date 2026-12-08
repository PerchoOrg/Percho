/**
 * The feed's first-visit tutorial (phase416; owner, 2026-11-28: 「第一次使用
 * 应该给一套教程」). One page since phase784 (owner, off `/demos/tutorial-v1`:
 * 「c+d」): over the first film, the thumbs-down and the heart, Explore (and
 * the button over it) and the Search, Saved and You tabs are lit at once,
 * each with a few words beside it; "Swipe for the next place" in the middle.
 * A tap anywhere closes it.
 *
 * The words are data (`lib/feed/tutorial.ts`). This file only knows where on
 * the card each control is — which it reads from the same constants the card
 * draws them with (`cardControls`, which the one-line tips use too). The page
 * itself is `TutorialOverlay`.
 */
import { useEffect } from "react";
import { StyleSheet, Text, View } from "react-native";
import { FEED_PAGE, deckWords, union } from "../../lib/feed/tutorial";
import { trackUsage } from "../../lib/usage/track";
import { useTutorialStore } from "../../state/tutorial";
import { textStyles } from "../../theme/typography";
import {
	GotIt,
	TUTORIAL_LABEL_LINE,
	type TutorialBox,
	TutorialOverlay,
	padded,
	tutorialLabel,
} from "../TutorialOverlay";
import { CORNER_DISC, CORNER_GAP, CORNER_INSET } from "../cards/CardCorner";
import {
	ACTIONS_BOTTOM,
	ACTIONS_RIGHT,
	ACTIONS_WIDTH,
	ACTION_CELL,
	ACTION_GAP,
} from "../cards/CommunityFace";

/** Where the card's controls are, in the coordinates the card box is in. */
export interface CardControls {
	dislike: TutorialBox;
	heart: TutorialBox;
	explore: TutorialBox;
	/** The button over Explore (`Homes` / `Community`). */
	deck: TutorialBox;
}

export function cardControls(
	card: TutorialBox,
	/** The card has a share disc, which sits in the corner past the heart. */
	shared: boolean,
): CardControls {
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
	// The row reads mute, thumbs-down, heart, share: the heart is one in from
	// the corner when the card can be shared.
	return {
		heart: disc(shared ? 1 : 0),
		dislike: disc(shared ? 2 : 1),
		explore: action(0),
		deck: action(1),
	};
}

/** A label's width beside the column. */
const SIDE_LABEL = 200;
/** A label under a corner disc. */
const DISC_LABEL = 64;
/** The tabs the page lights. */
const LIT_TABS = FEED_PAGE.tabs.map((t) => t.key);
/** The bar's four tabs, in order — where each lit tab's words sit. */
const BAR_ORDER = ["feed", "search", "saved", "you"];

interface FeedTutorialProps {
	/** The card in front, in the coordinates of the view this fills. */
	card: TutorialBox;
	shared: boolean;
	/** The button over Explore, when the card has one. */
	deckLabel?: string;
	onDone: () => void;
}

export function FeedTutorial({
	card,
	shared,
	deckLabel,
	onDone,
}: FeedTutorialProps) {
	// The tab bar is not on this page: it dims, and lights the three tabs,
	// from the store (`TabBar`'s `spot`).
	const setBarSpot = useTutorialStore((s) => s.setBarSpot);
	useEffect(() => {
		setBarSpot(LIT_TABS);
		return () => setBarSpot(null);
	}, [setBarSpot]);

	const c = cardControls(card, shared);
	const row = padded(union(c.dislike, c.heart));
	const column = padded(deckLabel ? union(c.deck, c.explore) : c.explore);
	// The view this fills is the card's width and a gutter each side.
	const pageWidth = card.x * 2 + card.width;
	const tabWidth = pageWidth / BAR_ORDER.length;
	const underDisc = (b: TutorialBox) => ({
		left: b.x + b.width / 2 - DISC_LABEL / 2,
		top: row.y + row.height + 6,
		width: DISC_LABEL,
	});
	const besideColumn = (b: TutorialBox, lines: number) => ({
		left: column.x - 10 - SIDE_LABEL,
		top: b.y + b.height / 2 - (lines * TUTORIAL_LABEL_LINE) / 2,
		width: SIDE_LABEL,
	});

	const done = () => {
		trackUsage({ type: "tutorial_end", step: 0, steps: 1, skipped: false });
		onDone();
	};

	return (
		<TutorialOverlay
			holes={[row, column]}
			closeLabel="How the feed works. Tap to start exploring."
			onDone={done}
		>
			<Text style={[styles.under, underDisc(c.dislike)]}>
				{FEED_PAGE.dislike}
			</Text>
			<Text style={[styles.under, underDisc(c.heart)]}>{FEED_PAGE.heart}</Text>
			{deckLabel && (
				<Text style={[styles.side, besideColumn(c.deck, 1)]}>
					{deckWords(deckLabel)} →
				</Text>
			)}
			<Text style={[styles.side, besideColumn(c.explore, 2)]}>
				{FEED_PAGE.explore} →
			</Text>
			<View
				style={[
					styles.middle,
					{ left: card.x, width: card.width, top: card.y + card.height * 0.26 },
				]}
			>
				<Text style={styles.arrows}>←　　→</Text>
				<Text style={styles.swipe}>{FEED_PAGE.swipe}</Text>
				<View style={styles.gotIt}>
					<GotIt />
				</View>
			</View>
			{FEED_PAGE.tabs.map((t) => (
				<Text
					key={t.key}
					style={[
						styles.tab,
						{ left: BAR_ORDER.indexOf(t.key) * tabWidth, width: tabWidth },
					]}
				>
					{t.words}
				</Text>
			))}
		</TutorialOverlay>
	);
}

const styles = StyleSheet.create({
	under: { ...tutorialLabel, position: "absolute", textAlign: "center" },
	side: { ...tutorialLabel, position: "absolute", textAlign: "right" },
	middle: { position: "absolute", alignItems: "center" },
	arrows: { fontSize: 44, lineHeight: 52, color: "#FFFFFF" },
	swipe: {
		...textStyles.title2,
		color: "#FFFFFF",
		marginTop: 8,
		textAlign: "center",
	},
	gotIt: { marginTop: 40 },
	/** Just over the bar, over the tab it is about. */
	tab: {
		...tutorialLabel,
		position: "absolute",
		bottom: 8,
		fontSize: 13,
		lineHeight: 17,
		textAlign: "center",
	},
});
