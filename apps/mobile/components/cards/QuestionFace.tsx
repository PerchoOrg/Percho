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
 *   · under a list's answers, a row that goes somewhere instead of answering
 *     (`card.link`, phase1514): the first question's "I'm a real estate
 *     agent", as tall as an answer and with an arrow where its tick would be
 *     (owner, 2026-12-29: 「四个部分应该平均分空间」, and no colour of its own —
 *     「不要用绿色的阴影」), and not drawn for someone who is one (phase1517);
 *   · a foot: "Skip for now" until an answer is given, then nothing — the
 *     feed turns the page by itself a moment later (phase989,
 *     `QUESTION_ADVANCE_MS`), so a line on what comes next only flashed past
 *     (owner, 2026-12-20: 「每次选择答案后不要在底部显示那个next up啥的 因为会
 *     自动切换下一个」, phase1075). "Skip for now" turns the page at once; back
 *     on a skipped card the foot says so, with an arrow that takes it back.
 *
 * Back on an answered card, a tap on the answer chosen takes it back and a tap
 * on another changes it.
 *
 * ── How it answers ──────────────────────────────────────────────────────────
 *
 * By the deck's tap slot, as the older faces do: a touch arms a target and
 * the feed acts on it. The answer tapped is marked at once from `tapped`, on
 * the UI thread; `chosen` arrives once the answer is recorded and holds it.
 */
import { Image, StyleSheet, View } from "react-native";
import Animated, {
	type SharedValue,
	useAnimatedStyle,
	withTiming,
} from "react-native-reanimated";
import { useIsAgent } from "../../hooks/use-is-agent";
import type {
	QuestionGlyphName,
	TradeoffCardV3,
} from "../../lib/feed/card-types";
import { QUESTION_FRAMES } from "../../lib/feed/question-frames";
import {
	DOOR_LEFT_TAP_TARGET,
	DOOR_RIGHT_TAP_TARGET,
	QUESTION_LINK_TAP_TARGET,
	QUESTION_SKIP_TAP_TARGET,
	QUESTION_UNDO_TAP_TARGET,
	type TapSlot,
	optionTapTarget,
} from "../../lib/gesture/tap-slot";
import { fonts, questionCard as q, radii } from "../../theme/tokens";
import { Text, useTx } from "../Text";
import { QuestionGlyph } from "./QuestionGlyph";

/** The photo over a list question's answers — fixed files, as the doors' are. */
const SCENES = {
	commute: QUESTION_FRAMES.drive[0],
	school: QUESTION_FRAMES.schools[0],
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
		target: optionTapTarget(i),
	}));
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
	const isAgent = useIsAgent();
	/** The agent's way in: nothing for someone who is one. */
	const link = isAgent ? undefined : card.link;
	const arm = (target: string) =>
		tapSlot
			? {
					onTouchStart: () => {
						tapSlot.value = { target };
					},
				}
			: {};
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
									resizeMethod="resize"
									source={{ uri: SCENES[card.scene] }}
									style={StyleSheet.absoluteFill}
									resizeMode="cover"
								/>
							</View>
						)}
						{answers.map(tile)}
						{link !== undefined && (
							<View
								style={[styles.choice, bare ? styles.rowBare : styles.row]}
								accessible
								accessibilityRole="button"
								accessibilityLabel={`${link.label}, ${link.support}`}
								{...arm(QUESTION_LINK_TAP_TARGET)}
							>
								<View style={styles.symbol}>
									<QuestionGlyph
										name={link.glyph}
										size={25}
										color={q.glyph}
										strokeWidth={1.65}
									/>
								</View>
								<View style={styles.capRow}>
									<Text
										style={[styles.label, bare && styles.labelBare]}
										numberOfLines={2}
									>
										{link.label}
									</Text>
									<Text style={styles.support} numberOfLines={2}>
										{link.support}
									</Text>
								</View>
								<Text style={styles.go}>›</Text>
								<View style={styles.ring} pointerEvents="none" />
							</View>
						)}
					</>
				)}
			</View>
			<View style={styles.foot}>
				{chosen !== null ? null : !skipped ? (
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
						<View style={styles.next} accessible>
							<QuestionGlyph name="skip" size={17} color={q.green} />
							<Text style={styles.nextText} numberOfLines={2}>
								<Text style={styles.nextLead}>Skipped</Text>
								{" · Feed unchanged"}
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
	const say = useTx();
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
							resizeMethod="resize"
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
						{answer.detail === undefined
							? answer.support
							: `${say(answer.support)}\n${say(answer.detail)}`}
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
	/** The arrow of a row that goes somewhere, in the tick's place. */
	go: {
		width: 20.7,
		textAlign: "center",
		fontFamily: fonts.ui,
		fontSize: 26,
		lineHeight: 28,
		color: q.soft,
	},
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
