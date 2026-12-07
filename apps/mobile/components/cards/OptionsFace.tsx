/**
 * OptionsFace (phase759) — a list question's face: the question over three to
 * six rows, one to tap.
 *
 * The opening questions that have more than two answers — why are you here,
 * how far along, near where, a price band — as `/demos/feed-questions-v2`
 * drew them and the owner approved (2026-12-07: 「可以」). The two-door face
 * (`TradeoffFace`) cannot hold five price bands, and a band is not a picture.
 *
 * What it keeps of that face, so the two read as one kind of card: the frosted
 * QUESTION badge at 12/12, the serif question at 27/29 under it, "tap one" at
 * the foot, no corner controls. There is no photograph: the rows are the
 * content, on the deep green the app's type is set in.
 *
 * A row answers by the deck's tap slot, as a door does: a touch arms the row
 * and the feed answers the question (a swipe turns the page). The row tapped
 * fills at once from `opening`, on the UI thread; `chosen` arrives after the
 * answer is recorded and holds it.
 */
import { LinearGradient } from "expo-linear-gradient";
import { StyleSheet, Text, View } from "react-native";
import Animated, {
	type SharedValue,
	useAnimatedStyle,
	withTiming,
} from "react-native-reanimated";
import type {
	QuestionOptionV3,
	TradeoffCardV3,
} from "../../lib/feed/card-types";
import { type TapSlot, optionTapTarget } from "../../lib/gesture/tap-slot";
import { colors, redline, redlineRadii } from "../../theme/tokens";
import { redlineText } from "../../theme/typography";
import { DOOR_OPEN_MS, type DoorOpening } from "./TradeoffFace";

/** The field: the accent, deepened to near black at the foot. */
const FIELD = ["#1F4A3B", "#0B1F18"] as const;
const ROW_GAP = 8;
const ROW_MAX = 56;
const ROW_MIN = 40;

interface OptionsFaceProps {
	card: TradeoffCardV3;
	/** The deck's tap slot. Absent → the rows do not answer. */
	tapSlot?: SharedValue<TapSlot>;
	/** The option already chosen, by id: its row stays filled. */
	chosen?: string | undefined;
	/** The row just tapped, written by the feed the moment the tap lands. */
	opening?: SharedValue<DoorOpening | null>;
}

function Row({
	option,
	index,
	cardId,
	on,
	tapSlot,
	opening,
}: {
	option: QuestionOptionV3;
	index: number;
	cardId: string;
	on: boolean;
	tapSlot?: SharedValue<TapSlot>;
	opening?: SharedValue<DoorOpening | null>;
}) {
	const fill = useAnimatedStyle(() => {
		const now = opening?.value;
		const picked = on || (now?.cardId === cardId && now.option === index);
		return { opacity: withTiming(picked ? 1 : 0, { duration: DOOR_OPEN_MS }) };
	});
	return (
		<View
			style={styles.row}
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
			<Animated.View style={[styles.rowFill, fill]} pointerEvents="none" />
			<Text style={styles.label} numberOfLines={1} adjustsFontSizeToFit>
				{option.label}
			</Text>
			{option.support !== undefined && (
				<Text style={styles.support} numberOfLines={1}>
					{option.support}
				</Text>
			)}
		</View>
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
			<LinearGradient
				colors={FIELD}
				start={{ x: 0, y: 0 }}
				end={{ x: 0.6, y: 1 }}
				style={StyleSheet.absoluteFill}
			/>
			<View style={styles.badgeSlot} pointerEvents="none">
				<View style={styles.badge}>
					<Text style={styles.badgeLabel}>QUESTION</Text>
				</View>
			</View>
			<Text style={styles.ask} numberOfLines={2}>
				{card.prompt}
			</Text>
			<View style={styles.rows}>
				{options.map((option, index) => (
					<Row
						key={option.id}
						option={option}
						index={index}
						cardId={card.id}
						on={chosen === option.id}
						{...(tapSlot ? { tapSlot } : {})}
						{...(opening ? { opening } : {})}
					/>
				))}
			</View>
			<Text style={styles.hint}>tap one</Text>
		</View>
	);
}

const styles = StyleSheet.create({
	face: { flex: 1, backgroundColor: colors.cardPlainTo, overflow: "hidden" },
	badgeSlot: { position: "absolute", top: 12, left: 12 },
	/** The LISTING / COMMUNITY badge verbatim, as the two-door face wears it. */
	badge: {
		alignSelf: "flex-start",
		backgroundColor: "rgba(255,255,255,0.92)",
		borderRadius: redlineRadii.badge,
		paddingVertical: 7,
		paddingHorizontal: 10,
		overflow: "hidden",
	},
	badgeLabel: {
		...redlineText.listingCard.badge,
		fontSize: 12,
		color: "#181B18",
	},
	/** The two-door face's question: same place, same size. */
	ask: {
		position: "absolute",
		top: 48,
		left: 22,
		right: 22,
		...redlineText.question,
		fontSize: 27,
		lineHeight: 29,
		color: redline.onPhoto,
	},
	/**
	 * From under a two-line question to over the hint. The rows share the
	 * height: full size where there is room, shorter on a small card with six.
	 */
	rows: {
		position: "absolute",
		top: 122,
		left: 16,
		right: 16,
		bottom: 40,
		justifyContent: "center",
		gap: ROW_GAP,
	},
	row: {
		flexGrow: 1,
		flexShrink: 1,
		minHeight: ROW_MIN,
		maxHeight: ROW_MAX,
		borderRadius: 14,
		borderWidth: 1,
		borderColor: "rgba(255,255,255,0.28)",
		backgroundColor: "rgba(255,255,255,0.08)",
		paddingHorizontal: 16,
		justifyContent: "center",
		overflow: "hidden",
	},
	/** The chosen row: a lighter fill over its own. */
	rowFill: {
		...StyleSheet.absoluteFill,
		backgroundColor: colors.pos,
	},
	label: {
		...redlineText.subtext,
		fontSize: 17,
		fontWeight: "600",
		color: redline.onPhoto,
	},
	support: {
		...redlineText.subtext,
		fontSize: 12,
		color: "rgba(255,255,255,0.7)",
		marginTop: 1,
	},
	hint: {
		position: "absolute",
		left: 0,
		right: 0,
		bottom: 13,
		...redlineText.micro,
		fontSize: 12,
		color: "rgba(255,255,255,0.6)",
		textAlign: "center",
	},
});
