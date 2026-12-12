/**
 * QuestionFace — a question card in the owner's own design (phase979).
 *
 * He drew it as `Percho-V4.html`; `/demos/question-cards-v5` put it in the
 * feed, `/demos/question-cards-v6` gave the card an edge after
 * 「白色和背景混在一起 完全看不出是卡片了」 (he chose B: white, a hairline, the
 * stack's own shadow), and `/demos/question-cards-v7` showed all eight cards
 * that way — 「可以」.
 *
 * The block above the card carries his header and the question
 * (`PlaceBlock`, `model.tune`); the card carries the rest:
 *
 *   · one line on what an answer does;
 *   · the answers, in one of three looks (`card.look`) — four pictures in a
 *     square, a picture over a list of answers with glyphs, or two pictures
 *     side by side (a door question's two sides);
 *   · a foot: "Skip for now", and once an answer is given, what it did —
 *     "Next up · Lakes and trails", which opens what comes next, and an arrow
 *     that takes it back.
 *
 * An answer shows on the foot for a moment, then the feed turns the page by
 * itself (phase989, `QUESTION_ADVANCE_MS`); "Skip for now" turns it at once.
 * Back on an answered card, a tap on the answer chosen takes it back and a tap
 * on another changes it.
 *
 * ── How it answers ──────────────────────────────────────────────────────────
 *
 * By the deck's tap slot, as the older faces do: a touch arms a target and
 * the feed acts on it. The answer tapped is marked at once from `tapped`, on
 * the UI thread; `chosen` arrives once the answer is recorded and holds it.
 */
import { Image, StyleSheet, Text, View } from "react-native";
import Animated, {
	type SharedValue,
	useAnimatedStyle,
	withTiming,
} from "react-native-reanimated";
import type {
	QuestionGlyphName,
	TradeoffCardV3,
} from "../../lib/feed/card-types";
import {
	DOOR_LEFT_TAP_TARGET,
	DOOR_RIGHT_TAP_TARGET,
	QUESTION_NEXT_TAP_TARGET,
	QUESTION_SKIP_TAP_TARGET,
	QUESTION_UNDO_TAP_TARGET,
	type TapSlot,
	optionTapTarget,
} from "../../lib/gesture/tap-slot";
import { fonts, questionCard as q, radii } from "../../theme/tokens";
import { QuestionGlyph } from "./QuestionGlyph";

const SCENES = {
	commute: require("../../assets/questions/commute.png"),
	school: require("../../assets/questions/school.png"),
} as const;

/** How long a choice takes to show. */
const MARK_MS = 180;
const ANSWER_RADIUS = 17;
const GAP = 12;
const LIST_GAP = 11;
const ROW = 86;
const FOOT = 64;

/** The answer just tapped, before it is recorded; `index` −1 takes it back. */
export interface QuestionTap {
	cardId: string;
	index: number;
}

/** One answer as the face draws it — an option, or one side of a door question. */
interface Answer {
	label: string;
	support?: string | undefined;
	detail?: string | undefined;
	photo?: string | undefined;
	glyph?: QuestionGlyphName | undefined;
	/** What comes next once it is chosen; absent → the label. */
	next?: string | undefined;
	/** Narrows nothing: the foot says "Got it" and opens nothing. */
	open: boolean;
	target: string;
}

function answersOf(card: TradeoffCardV3): Answer[] {
	if (card.look === "duo") {
		return (["left", "right"] as const).map((side) => {
			const s = card[side];
			return {
				label: s.label,
				support: s.support,
				photo: s.photos?.[0]?.url,
				next: s.next,
				open: s.open === true,
				target: side === "left" ? DOOR_LEFT_TAP_TARGET : DOOR_RIGHT_TAP_TARGET,
			};
		});
	}
	return (card.options ?? []).map((o, i) => ({
		label: o.label,
		support: o.support,
		detail: o.detail,
		photo: o.frame,
		glyph: o.glyph,
		next: o.next,
		open: o.open === true,
		target: optionTapTarget(i),
	}));
}

/** What the foot says once the card is answered or skipped, or null. */
export function replyOf(
	card: TradeoffCardV3,
	chosen: number | null,
	skipped: boolean,
): {
	lead: string;
	text: string;
	opens: boolean;
	glyph: "play" | "check" | "skip";
} | null {
	if (chosen !== null) {
		const a = answersOf(card)[chosen];
		if (a === undefined) return null;
		return a.open
			? {
					lead: "Got it",
					text: a.next ?? a.label,
					opens: false,
					glyph: "check",
				}
			: {
					lead: "Next up",
					text: a.next ?? a.label,
					opens: true,
					glyph: "play",
				};
	}
	if (skipped) {
		return {
			lead: "Skipped",
			text: "Feed unchanged",
			opens: false,
			glyph: "skip",
		};
	}
	return null;
}

interface QuestionFaceProps {
	card: TradeoffCardV3;
	/** The answer recorded, by index (a door question: 0 left, 1 right). */
	chosen: number | null;
	/** "Skip for now" pressed on this card this visit. */
	skipped: boolean;
	/** The question on the card itself — when the block above has no room. */
	titled: boolean;
	tapSlot?: SharedValue<TapSlot>;
	tapped?: SharedValue<QuestionTap | null>;
}

export function QuestionFace({
	card,
	chosen,
	skipped,
	titled,
	tapSlot,
	tapped,
}: QuestionFaceProps) {
	const answers = answersOf(card);
	const arm = (target: string) =>
		tapSlot
			? {
					onTouchStart: () => {
						tapSlot.value = { target };
					},
				}
			: {};
	const reply = replyOf(card, chosen, skipped);
	const look = card.look ?? "list";
	const bare = look === "list" && card.scene === undefined;

	const tile = (a: Answer, i: number) => (
		<Choice
			key={a.target}
			answer={a}
			index={i}
			cardId={card.id}
			look={look}
			bare={bare}
			chosen={chosen}
			{...(tapped ? { tapped } : {})}
			arm={arm(a.target)}
		/>
	);

	return (
		<View style={styles.face}>
			{titled && (
				<Text style={styles.title} numberOfLines={2}>
					{card.title ?? card.prompt}
				</Text>
			)}
			{card.hint !== undefined && (
				<Text style={styles.hint} numberOfLines={2}>
					{card.hint}
				</Text>
			)}
			<View style={styles.answers}>
				{look === "grid" ? (
					<>
						<View style={styles.pair}>{answers.slice(0, 2).map(tile)}</View>
						<View style={styles.pair}>
							{answers.slice(2, 4).map((a, i) => tile(a, i + 2))}
						</View>
					</>
				) : look === "duo" ? (
					<View style={styles.pair}>{answers.map(tile)}</View>
				) : (
					<>
						{card.scene !== undefined && (
							<View style={styles.scene}>
								<Image
									source={SCENES[card.scene]}
									style={StyleSheet.absoluteFill}
									resizeMode="cover"
								/>
							</View>
						)}
						{answers.map(tile)}
					</>
				)}
			</View>
			<View style={styles.foot}>
				{reply === null ? (
					<View
						style={styles.skip}
						accessible
						accessibilityRole="button"
						accessibilityLabel="Skip for now"
						{...arm(QUESTION_SKIP_TAP_TARGET)}
					>
						<Text style={styles.skipLabel}>Skip for now</Text>
					</View>
				) : (
					<View style={styles.reply}>
						<View
							style={styles.next}
							accessible
							{...(reply.opens
								? {
										accessibilityRole: "button" as const,
										accessibilityLabel: `See what's next: ${reply.text}`,
										...arm(QUESTION_NEXT_TAP_TARGET),
									}
								: {})}
						>
							<QuestionGlyph name={reply.glyph} size={17} color={q.green} />
							<Text style={styles.nextText} numberOfLines={2}>
								<Text style={styles.nextLead}>{reply.lead}</Text>
								{` · ${reply.text}`}
							</Text>
						</View>
						<View
							style={styles.undo}
							accessible
							accessibilityRole="button"
							accessibilityLabel="Undo"
							{...arm(QUESTION_UNDO_TAP_TARGET)}
						>
							<QuestionGlyph name="undo" size={18} color={q.green} />
						</View>
					</View>
				)}
			</View>
		</View>
	);
}

function Choice({
	answer,
	index,
	cardId,
	look,
	bare,
	chosen,
	tapped,
	arm,
}: {
	answer: Answer;
	index: number;
	cardId: string;
	look: "grid" | "list" | "duo";
	bare: boolean;
	chosen: number | null;
	tapped?: SharedValue<QuestionTap | null>;
	arm: { onTouchStart?: () => void };
}) {
	const recorded = chosen ?? -1;
	const pictured = look !== "list";
	// Which answer is marked: the one just tapped, else the one recorded.
	const mark = useAnimatedStyle(() => {
		const t = tapped?.value;
		const now = t?.cardId === cardId ? t.index : recorded;
		return {
			opacity: withTiming(now === index ? 1 : 0, { duration: MARK_MS }),
		};
	});
	const dim = useAnimatedStyle(() => {
		const t = tapped?.value;
		const now = t?.cardId === cardId ? t.index : recorded;
		return {
			opacity: withTiming(now >= 0 && now !== index ? 1 : 0, {
				duration: MARK_MS,
			}),
		};
	});
	const on = chosen === index;

	return (
		<View
			style={[
				styles.choice,
				pictured ? styles.choicePictured : bare ? styles.rowBare : styles.row,
			]}
			accessible
			accessibilityRole="button"
			accessibilityState={{ selected: on }}
			accessibilityLabel={[answer.label, answer.support, answer.detail]
				.filter(Boolean)
				.join(", ")}
			{...arm}
		>
			{/* Behind everything: the pale green of an answer chosen. */}
			<Animated.View style={[styles.chosenFill, mark]} pointerEvents="none" />
			{pictured ? (
				<View style={styles.pic}>
					{answer.photo !== undefined && (
						<Image
							source={{ uri: answer.photo }}
							style={StyleSheet.absoluteFill}
							resizeMode="cover"
						/>
					)}
					<Animated.View style={[styles.picDim, dim]} pointerEvents="none" />
				</View>
			) : (
				answer.glyph !== undefined && (
					<View style={styles.symbol}>
						<Animated.View style={[styles.symbolOn, mark]} />
						<QuestionGlyph
							name={answer.glyph}
							size={25}
							color={q.glyph}
							strokeWidth={1.65}
						/>
					</View>
				)
			)}
			<View
				style={
					pictured
						? look === "duo"
							? styles.capDuo
							: styles.cap
						: styles.capRow
				}
			>
				<Text
					style={[
						styles.label,
						look === "duo" && styles.labelDuo,
						bare && styles.labelBare,
						on && styles.labelOn,
					]}
					numberOfLines={2}
				>
					{answer.label}
				</Text>
				{answer.support !== undefined && (
					<Text
						style={[styles.support, on && styles.supportOn]}
						numberOfLines={2}
					>
						{answer.support}
						{answer.detail !== undefined ? `\n${answer.detail}` : ""}
					</Text>
				)}
			</View>
			{/*
			 * The tick: its ring as drawn unchosen, and over it the brand green
			 * disc with its check, faded in with the rest of the mark. Opacity
			 * only — a colour worked out on the UI thread from a timing crashed
			 * the app (phase979.2).
			 */}
			<View
				style={[
					styles.tick,
					pictured ? styles.tickOnPhoto : styles.tickInRow,
					pictured ? styles.tickOffPhoto : styles.tickOffRow,
				]}
				pointerEvents="none"
			>
				<Animated.View style={[styles.tickOn, mark]}>
					<QuestionGlyph
						name="check"
						size={pictured ? 18 : 16}
						color={q.white}
					/>
				</Animated.View>
			</View>
			{/* The ring: a hairline, and the brand green round an answer chosen. */}
			<View style={styles.ring} pointerEvents="none" />
			<Animated.View style={[styles.ringOn, mark]} pointerEvents="none" />
		</View>
	);
}

const styles = StyleSheet.create({
	/** White, with a hairline: the stack draws the shadow (look B). */
	face: {
		flex: 1,
		backgroundColor: q.white,
		borderRadius: radii.card,
		borderWidth: 1,
		borderColor: q.edge,
		overflow: "hidden",
		paddingTop: 14,
		paddingHorizontal: 12,
	},
	title: {
		fontFamily: fonts.ui,
		fontSize: 27,
		lineHeight: 30,
		fontWeight: "700",
		letterSpacing: -1.2,
		color: q.ink,
		paddingBottom: 6,
	},
	hint: {
		fontFamily: fonts.ui,
		fontSize: 15.6,
		lineHeight: 21,
		letterSpacing: -0.3,
		color: q.soft,
		paddingHorizontal: 2,
		paddingBottom: 14,
	},
	answers: { flex: 1, minHeight: 0, gap: LIST_GAP },
	pair: { flex: 1, flexDirection: "row", gap: GAP },
	scene: {
		flex: 1,
		minHeight: 0,
		borderRadius: ANSWER_RADIUS,
		overflow: "hidden",
		backgroundColor: q.sceneFill,
	},
	choice: {
		borderRadius: ANSWER_RADIUS,
		overflow: "hidden",
		backgroundColor: q.white,
	},
	choicePictured: { flex: 1, minWidth: 0 },
	row: {
		height: ROW,
		flexDirection: "row",
		alignItems: "center",
		gap: 13,
		paddingLeft: 13,
		paddingRight: 15,
	},
	rowBare: {
		flex: 1,
		minHeight: 0,
		maxHeight: 120,
		flexDirection: "row",
		alignItems: "center",
		gap: 13,
		paddingLeft: 13,
		paddingRight: 15,
	},
	chosenFill: { ...StyleSheet.absoluteFill, backgroundColor: q.chosenFill },
	pic: {
		flex: 1,
		minHeight: 0,
		overflow: "hidden",
		backgroundColor: q.photoFill,
	},
	picDim: { ...StyleSheet.absoluteFill, backgroundColor: q.dim },
	cap: { paddingTop: 12, paddingHorizontal: 12.5, paddingBottom: 13.5 },
	capDuo: { paddingTop: 15.5, paddingHorizontal: 11.3, paddingBottom: 17 },
	capRow: { flex: 1, minWidth: 0 },
	symbol: {
		width: 45,
		height: 45,
		borderRadius: 13.6,
		backgroundColor: q.glyphFill,
		alignItems: "center",
		justifyContent: "center",
		overflow: "hidden",
	},
	symbolOn: { ...StyleSheet.absoluteFill, backgroundColor: q.glyphFillOn },
	label: {
		fontFamily: fonts.ui,
		fontSize: 17,
		lineHeight: 21,
		fontWeight: "700",
		letterSpacing: -0.6,
		color: q.ink,
	},
	labelDuo: { fontSize: 18.3, lineHeight: 22 },
	labelBare: { fontSize: 19, lineHeight: 23 },
	labelOn: { color: q.chosenInk },
	support: {
		marginTop: 3,
		fontFamily: fonts.ui,
		fontSize: 13.9,
		lineHeight: 18,
		letterSpacing: -0.3,
		color: q.soft,
	},
	supportOn: { color: q.chosenSoft },
	tick: {
		borderRadius: 12,
		borderWidth: 1.8,
		alignItems: "center",
		justifyContent: "center",
	},
	tickOnPhoto: {
		position: "absolute",
		top: 11,
		right: 11,
		width: 22.6,
		height: 22.6,
		shadowColor: q.shadow,
		shadowOpacity: 0.22,
		shadowRadius: 3,
		shadowOffset: { width: 0, height: 1 },
	},
	tickInRow: { width: 20.7, height: 20.7 },
	tickOffPhoto: { backgroundColor: q.tickOnPhoto, borderColor: q.white },
	tickOffRow: { backgroundColor: q.clear, borderColor: q.tickRing },
	/** The chosen tick, laid over the ring and its border. */
	tickOn: {
		position: "absolute",
		top: -1.8,
		left: -1.8,
		right: -1.8,
		bottom: -1.8,
		borderRadius: 12,
		backgroundColor: q.brand,
		borderWidth: 1.8,
		borderColor: q.white,
		alignItems: "center",
		justifyContent: "center",
	},
	ring: {
		...StyleSheet.absoluteFill,
		borderRadius: ANSWER_RADIUS,
		borderWidth: 1,
		borderColor: q.answerEdge,
	},
	ringOn: {
		...StyleSheet.absoluteFill,
		borderRadius: ANSWER_RADIUS,
		borderWidth: 2.4,
		borderColor: q.brand,
	},
	foot: { height: FOOT, alignItems: "center", justifyContent: "center" },
	skip: {
		minHeight: 44,
		paddingHorizontal: 24,
		justifyContent: "center",
	},
	skipLabel: {
		fontFamily: fonts.ui,
		fontSize: 15.7,
		fontWeight: "700",
		letterSpacing: -0.3,
		color: q.skip,
	},
	reply: {
		alignSelf: "stretch",
		minHeight: 47,
		borderRadius: 13.8,
		backgroundColor: q.glow,
		flexDirection: "row",
		alignItems: "center",
	},
	next: {
		flex: 1,
		minHeight: 44,
		flexDirection: "row",
		alignItems: "center",
		gap: 8,
		paddingLeft: 12,
	},
	nextText: {
		flex: 1,
		fontFamily: fonts.ui,
		fontSize: 13.9,
		lineHeight: 17,
		letterSpacing: -0.2,
		color: q.green,
	},
	nextLead: { fontWeight: "700" },
	undo: {
		width: 44,
		height: 44,
		alignItems: "center",
		justifyContent: "center",
	},
});
