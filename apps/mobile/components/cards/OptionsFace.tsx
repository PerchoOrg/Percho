/**
 * OptionsFace — a list question's face: the question over two to four large
 * buttons, one to tap, and "Skip" in small type under them.
 *
 * The opening questions with more than two answers — why are you here, how
 * far along, near where, a price band (`content.ts`).
 *
 * ── The look (phase763; owner, 2026-12-07) ──────────────────────────────────
 *
 * phase759 drew this card as a green gradient field with outlined rows
 * floating in its middle, and the owner's word for it was 丑: 「背景和字还有在
 * 空间里的布局太丑了」. Of the samples that followed he chose A of
 * `/demos/question-card-v2` — 「要那种字大大的 看上去就像是button 然后可以skip
 * option」, 「a吧」, 「skip放到小字放在下面吧」:
 *
 *   · a white card, as the app's pages are, with a hairline round it;
 *   · the question large and bold at the top left, in ink;
 *   · each answer a solid button in the one green, its words 23pt bold in
 *     white — nothing else on the card is that colour, so they read as the
 *     things to press;
 *   · the buttons right under the question, the three — question, buttons,
 *     Skip — one block in the card's middle. Never more than four
 *     (`OPTIONS_MAX`);
 *   · the one chosen is ticked and the rest fade;
 *   · "Skip" under them, small — the question may be left, and says so.
 *
 * phase763 stood the buttons from the foot up and left the question at the
 * top; on a phone's card the white between them was most of it — 「问题和选
 * 项之间空隙太大了吧」 (owner, 2026-12-07). phase777 keeps them together.
 *
 * No gradient, no tint, no second colour: the rulings of the 2026-11-30
 * restyle (white, ink, one green as type and buttons) hold here too.
 *
 * ── How it answers ──────────────────────────────────────────────────────────
 *
 * By the deck's tap slot, as a door does: a touch arms the button and the
 * feed answers the question (a swipe turns the page). The button tapped is
 * marked at once from `opening`, on the UI thread; `chosen` arrives after the
 * answer is recorded and holds it. "Skip" arms its own target and the feed
 * turns the page.
 */
import { StyleSheet, View } from "react-native";
import Animated, {
	type SharedValue,
	useAnimatedStyle,
	withTiming,
} from "react-native-reanimated";
import type {
	QuestionOptionV3,
	TradeoffCardV3,
} from "../../lib/feed/card-types";
import {
	QUESTION_SKIP_TAP_TARGET,
	type TapSlot,
	optionTapTarget,
} from "../../lib/gesture/tap-slot";
import { colors, fonts, radii, redline } from "../../theme/tokens";
import { Text } from "../Text";
import { DOOR_OPEN_MS, type DoorOpening } from "./TradeoffFace";
import { RedlineIcon } from "./redline/RedlineChrome";

const BUTTON_MAX = 78;
const BUTTON_MIN = 44;
const BUTTON_GAP = 10;
/** From the question to the first button. */
const ASK_GAP = 26;
/** A button not chosen, once one is. */
const FADED = 0.32;
/** "Skip", in a touch target of its own. */
const SKIP_HEIGHT = 48;

interface OptionsFaceProps {
	card: TradeoffCardV3;
	/** The deck's tap slot. Absent → nothing on the card answers. */
	tapSlot?: SharedValue<TapSlot>;
	/** The option already chosen, by id: its button stays ticked. */
	chosen?: string | undefined;
	/** The button just tapped, written by the feed the moment the tap lands. */
	opening?: SharedValue<DoorOpening | null>;
}

function Button({
	option,
	index,
	cardId,
	chosen,
	tapSlot,
	opening,
}: {
	option: QuestionOptionV3;
	index: number;
	cardId: string;
	/** The chosen option's id, when the question is answered. */
	chosen: string | undefined;
	tapSlot?: SharedValue<TapSlot>;
	opening?: SharedValue<DoorOpening | null>;
}) {
	const on = chosen === option.id;
	const answered = chosen !== undefined;
	const body = useAnimatedStyle(() => {
		const now = opening?.value;
		const tapped = now?.cardId === cardId ? now.option : undefined;
		const mine = on || tapped === index;
		const any = answered || tapped !== undefined;
		return {
			opacity: withTiming(any && !mine ? FADED : 1, {
				duration: DOOR_OPEN_MS,
			}),
		};
	});
	const tick = useAnimatedStyle(() => {
		const now = opening?.value;
		const mine = on || (now?.cardId === cardId && now.option === index);
		return { opacity: withTiming(mine ? 1 : 0, { duration: DOOR_OPEN_MS }) };
	});
	return (
		<Animated.View
			style={[styles.button, body]}
			accessible
			accessibilityRole="button"
			accessibilityState={{ selected: on }}
			accessibilityLabel={option.label}
			{...(tapSlot
				? {
						onTouchStart: () => {
							tapSlot.value = { target: optionTapTarget(index) };
						},
					}
				: {})}
		>
			<View style={styles.words}>
				<Text
					style={styles.label}
					numberOfLines={1}
					adjustsFontSizeToFit
					minimumFontScale={0.7}
				>
					{option.label}
				</Text>
				{option.support !== undefined && (
					<Text style={styles.support} numberOfLines={1}>
						{option.support}
					</Text>
				)}
			</View>
			<Animated.View style={tick}>
				<RedlineIcon
					name="check"
					size={22}
					color={redline.onPhoto}
					weight="fill"
				/>
			</Animated.View>
		</Animated.View>
	);
}

export function OptionsFace({
	card,
	tapSlot,
	chosen,
	opening,
}: OptionsFaceProps) {
	const options = card.options ?? [];
	return (
		<View style={styles.face}>
			<View style={styles.block} pointerEvents="box-none">
				<View style={styles.top} pointerEvents="none">
					<Text style={styles.kicker}>QUESTION</Text>
					<Text
						style={styles.ask}
						numberOfLines={2}
						adjustsFontSizeToFit
						minimumFontScale={0.8}
					>
						{card.prompt}
					</Text>
				</View>
				<View style={styles.buttons}>
					{options.map((option, index) => (
						<Button
							key={option.id}
							option={option}
							index={index}
							cardId={card.id}
							chosen={chosen}
							{...(tapSlot ? { tapSlot } : {})}
							{...(opening ? { opening } : {})}
						/>
					))}
				</View>
				<View
					style={styles.skip}
					accessible
					accessibilityRole="button"
					accessibilityLabel="Skip this question"
					{...(tapSlot
						? {
								onTouchStart: () => {
									tapSlot.value = { target: QUESTION_SKIP_TAP_TARGET };
								},
							}
						: {})}
				>
					<Text style={styles.skipLabel}>Skip</Text>
				</View>
			</View>
		</View>
	);
}

const styles = StyleSheet.create({
	/** The page's white, a hairline round it: the feed's one card with an edge. */
	face: {
		flex: 1,
		backgroundColor: colors.surface,
		borderRadius: radii.card,
		borderWidth: 1,
		borderColor: colors.border,
		overflow: "hidden",
		justifyContent: "center",
		paddingHorizontal: 16,
		paddingVertical: 20,
	},
	/** Question, buttons, Skip: one block, in the middle of the card. */
	block: { flexShrink: 1, minHeight: 0 },
	top: { paddingHorizontal: 6 },
	kicker: {
		fontFamily: fonts.ui,
		fontSize: 12,
		fontWeight: "700",
		letterSpacing: 1.1,
		color: colors.ink3,
		marginBottom: 10,
	},
	/** No `lineHeight`: iOS clips auto-shrunk text against an explicit one. */
	ask: {
		fontFamily: fonts.ui,
		fontSize: 31,
		fontWeight: "700",
		letterSpacing: -0.6,
		color: colors.ink,
	},
	/** Right under the question; on a short card the buttons give way first. */
	buttons: {
		marginTop: ASK_GAP,
		flexShrink: 1,
		minHeight: 0,
		gap: BUTTON_GAP,
	},
	button: {
		height: BUTTON_MAX,
		flexShrink: 1,
		minHeight: BUTTON_MIN,
		borderRadius: radii.btn,
		backgroundColor: colors.accent,
		paddingHorizontal: 20,
		flexDirection: "row",
		alignItems: "center",
		justifyContent: "space-between",
		gap: 10,
	},
	words: { flexShrink: 1, minWidth: 0 },
	label: {
		fontFamily: fonts.ui,
		fontSize: 23,
		fontWeight: "700",
		letterSpacing: -0.3,
		color: redline.onPhoto,
	},
	support: {
		fontFamily: fonts.ui,
		fontSize: 14,
		fontWeight: "500",
		color: "rgba(255,255,255,0.78)",
		marginTop: 1,
	},
	/** A target of its own under the last button: not the card's whole width. */
	skip: {
		alignSelf: "center",
		marginTop: 4,
		height: SKIP_HEIGHT,
		paddingHorizontal: 36,
		justifyContent: "center",
	},
	skipLabel: {
		fontFamily: fonts.ui,
		fontSize: 14,
		fontWeight: "500",
		color: colors.ink2,
	},
});
