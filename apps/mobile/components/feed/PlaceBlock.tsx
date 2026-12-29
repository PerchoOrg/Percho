/**
 * The block above the feed card (phase378; moved up in phase379; larger and
 * set down on the card in phase380): where the place is, the Map button, and
 * up to three figures the film cannot show.
 *
 *     Alpharetta, GA · Fulton County  [◎ Map]             ← place   44 high
 *     $747K            Top 3%           25 mi             ← figures 48 high
 *     ZIP 30005 homes  schools nearby   north of Atlanta
 *                                                         14
 *     [card]
 *
 * ── What it replaced ────────────────────────────────────────────────────────
 *
 * `FeedHeader` (phase183): a breadcrumb over the card's name at 36pt. Owner
 * 2026-11-23: "感觉还是以填充为主 信息本身也和卡片有重合" — the name was on the
 * card already and its chevron opened the page Explore opens. So the name is
 * said once, on the card, and this says what the card does not.
 *
 * Where it sits took three passes: under the card ("方案2", phase378), then
 * above it in the header's own 86pt with the card unmoved ("numbers above
 * the card", phase379), then — "card下方空隙多了 整体向下或者增大上面的文字" —
 * set down on the card, which hangs 12 above the tab bar, with its text
 * larger. Where it sits is `theme/feed-page.ts`'s; this file only draws.
 *
 * ── Carried over from the header, on purpose ────────────────────────────────
 *
 *   · **Map control B**: the pale sage fill, an outlined pin and the word,
 *     no border and no shadow — at 64 × 30 since phase404.11. The handoff's
 *     84 × 44 was the row's whole height in green, the largest thing above
 *     the card (owner, 2026-11-27: 「map 还是有点突兀可能是背景绿色太大？」;
 *     phase379 had it at 72 × 32). The touch area is still the row's.
 *   · **Every number scales with the screen** (`theme/header-scale.ts`), so
 *     the proportion approved at 390 holds on the mini and the Max. That is
 *     why the sizes cannot live in a module-level `StyleSheet`: `sheet` is a
 *     factory of one, memoised per scale.
 *   · **The place row is one size, always** (owner, 2026-11-26: 「字体不统一
 *     如果社区或者city名字长 前半部分就很小 想想办法」). The place line and the
 *     Map pill are both `PLACE_SIZE`, and neither shrinks to fit: a line
 *     that shrank beside a pill read as a different face. What
 *     gives way instead is the line's second half ("· Fulton County"), which
 *     is left out whole when it does not fit — never cut mid-word; only a
 *     name too long for the row on its own ends in "…". Map follows the
 *     line's last word rather than sitting at the row's far edge. This replaces, for
 *     this row, the 2026-09-07 rule that text shrinks rather than being cut
 *     (said of the 36pt title the row used to sit under). The figures below
 *     still shrink to fit, each one alone in its column.
 *   · **Rows carry `minHeight`, not `height`**: iOS text scaling stays on, and
 *     a row with no text yet is as tall as a full one, so the card does not
 *     move when the first one lands.
 *   · **A rank above the stage's paper band** — see `wrap`.
 *
 * ── A question card's row (phase753) ───────────────────────────────────────
 *
 * Over a question the figures row is one line on what an answer does; over a
 * trade-off, that line and the way to the You tab. `place-block.ts` says
 * which; drawn at the figures row's height so the card does not move.
 *
 * ── One figures row, on every card (phase831) ─────────────────────────────
 *
 * Owner off `/demos/card-figures-v1`: 「做a 所有卡片都用这个format 具体的字
 * 不一样 但是格式要一致」. A community's, a city's and a home's figures are
 * drawn the same way: under a hairline, each figure over its words, a line
 * between each two. The figure 19 bold, the words 12.5 grey — the figure 17 since
 * phase1103, on every card (owner, 2026-12-21, off
 * `/demos/card-hoa-figure-v1`: 「17」), when a community's row became four
 * with its HOA fee: at 19 the four did not fit whole.
 *
 * Since phase1110 (owner, 2026-12-21: 「上面4个空格能不能平均分空间？community
 * tag和名字的左右两端能和下面这一行的最左右保持一致吗」, then 「词1 c」 off
 * `/demos/card-figures-even-v2`) the first figure and its words stand
 * against the left edge, the last against the right, the rest centred — and
 * the name stands at the right end of its line, after the tag — so the tag,
 * the name, Map and the figures all end on the same two edges. They had been
 * columns by share, each figure centred.
 *
 * Since phase1114 (owner, 2026-12-21: 「为啥感觉这四个部分不均匀呢？」, 「我只看
 * 到第一第二格之间有一条线 后面的没有」, then 「b」 off
 * `/demos/card-figure-gaps-v1`) each figure is as wide as its own text and
 * the space left over is shared out evenly, a line in the middle of each
 * share. phase1110's slots were each as wide as the widest text any card
 * puts there, so "Good" in the slot kept for "Top-rated" left a hole. The
 * lines now move a little from card to card; the space does not.
 *
 * ── Figures are ways in, when there is somewhere to go ──────────────────────
 *
 * A figure opens the place's Explore page on the part it belongs to. With no
 * page (`onOpenCell` absent) it is text and nothing dims under a finger.
 */
import type { GlanceCell } from "@percho/shared/glance";
import { Fragment, useMemo, useState } from "react";
import { Pressable, StyleSheet, View, useWindowDimensions } from "react-native";
import type { PlaceBlockModel } from "../../lib/feed/place-block";
import {
	cellAccessibilityLabel,
	deckProgress,
	figureAlign,
	mapAccessibilityLabel,
	placeAccessibilityLabel,
} from "../../lib/feed/place-block";
import { PAGE_DISC } from "../../lib/page-bar";
import { FACTS_ROW, GUTTER, PLACE_ROW, ROW_GAP } from "../../theme/feed-page";
import { headerScale } from "../../theme/header-scale";
import { colors, feedHeader, fonts } from "../../theme/tokens";
import { Text } from "../Text";
import { BackDisc } from "../page-bar/PageBar";
import { QuestionHeader } from "./QuestionHeader";

/**
 * "Header left = existing card left + 8", the handoff's rule for anything
 * above the card. The card's left is `GUTTER`.
 */
const CARD_EDGE_INSET = 8;
const EDGE = GUTTER + CARD_EDGE_INSET;

// ─── Type ────────────────────────────────────────────────────────────
const PLACE_SIZE = 17;
/** Wide enough to lay out any place line on one line, to learn its width. */
const MEASURE_WIDTH = 1000;

// ─── The figures row (phase831) ──────────────────────────────────────
const FIGURE_SIZE = 17;
const FIGURE_MIN_SCALE = 0.75;
const LABEL_SIZE = 12.5;
const LABEL_MIN_SCALE = 0.8;
/**
 * The line between two figures, in the middle of the gap. A point wide and a
 * fill: as a box with no width but its own hairline border, some of the three
 * were not drawn on his phone (phase1114).
 */
const RULE_WIDTH = 1;
const RULE_HEIGHT = 36;
/** Either side of a line, so no figure touches it. */
const RULE_PAD = 4;
/**
 * Given to the finger either side of a figure, which is only as wide as its
 * text: under half the narrowest gap on any card (23.7), so no two overlap.
 */
const FIGURE_SLOP = 11;

// ─── A community's card: its name first (phase795) ───────────────────
//
// Owner, 2026-12-08, off `/demos/card-header-v5` (「用方案x 但是对长名字缩小
// 字体 不要删掉city等信息」): the name alone and large, the city small and grey
// at the far end of its line, a hairline, then the three figures two sizes
// down. The rows keep the place row's and the figures row's heights, so the
// card under the block is where every other card is.
const NAME_SIZE = 26;
/** A long name gives up size, never its end and never the city beside it. */
const NAME_MIN_SCALE = 0.55;
const NAME_CITY_SIZE = 13;
const NAME_CITY_GAP = 12;

// ─── The kind, before the name (phase990) ────────────────────────────
//
// Owner, 2026-12-12, after word tags, drawn marks and a tag with a hole
// (`/demos/film-subtitles-v3` … `-v8`): 「还是要写字进去 不要图」, then 「b」 —
// the word in a deep-green tag with a pointed right end. The film no longer
// says its name and kind; they are said here. The grey words went under the
// name only when they did not fit beside it — which moved the tag; since
// phase1009 they are always there (below).
const KIND_HEIGHT = 24;
const KIND_SIZE = 12.3;
const KIND_PAD_LEFT = 11;
const KIND_PAD_RIGHT = 7;
/** How far the point reaches past the body. */
const KIND_POINT = 9;
const KIND_GAP = 9;

// ─── Two lines, always (phase1009) ───────────────────────────────────
//
// Owner, 2026-12-12: 「每张卡片上面的city community tag因长度位置在上小变化
// 有没有可能把第一行的位置固定」 — the tag and name sat one grey line higher
// on every card whose grey words wrapped, 36 of 74 on show. Off
// `/demos/card-name-row-v1` … `-v6`: the grey words always on a second line at
// the right (A, 「第二行靠右」), Map after them — the block's old pill at 0.8
// then, 「不要边框」, no outline and a solid pin (P2). The name's line sits
// where a wrapped one did, so the figures and the card do not move.
/** The name's line: its height, and its centre above the place row's top. */
const NAME_LINE = 31;
const NAME_LINE_CENTRE = 5;
/**
 * The second line: its height and top — halfway between a full-size name's
 * baseline (14.3) and the figures' hairline (52), ~6 either side (「map
 * button上下距离要一致」).
 */
const SECOND_LINE = 26;
const SECOND_TOP = 20;
/** The grey words → Map. */
const WHERE_MAP_GAP = 10;
const MAP_WORD_SIZE = 13.5;
/** Pin → "Map". */
const MAP_WORD_GAP = 4;
/** The solid pin: whole height, and the white dot in its head. */
const SOLID_PIN = 15;
const SOLID_PIN_DOT = 3.4;
/** What the 26-high line leaves of a 44 target, above and below Map. */
const NAMED_MAP_SLOP = (PLACE_ROW - SECOND_LINE) / 2;

// ─── A question card's row (phase753) ────────────────────────────────
const NOTE_SIZE = 15;

// ─── Map control B (handoff §4) ──────────────────────────────────────
const MAP_WIDTH = 68;
const MAP_HEIGHT = 32;
const MAP_RADIUS = 16;
/**
 * Smaller than the line beside it (owner, 2026-11-26: 「感觉map按键太突兀了」
 * — phase404.6 had made the two one size).
 */
const MAP_LABEL_SIZE = 14;
/** Pin → "Map". */
const MAP_GAP = 5;
const MAP_PAD = 10;
/** The pill's outline — it has no fill of its own on the white page. */
const MAP_STROKE = 1.5;
/** What the pill no longer covers of the row, given back to the finger. */
const MAP_SLOP = (PLACE_ROW - MAP_HEIGHT) / 2;
/** Place line → Map. */
const PLACE_MAP_GAP = 12;

// ─── A place's page: the header (phase404.9) ─────────────────────────
const HEADER_NAME_SIZE = 20;
const HEADER_SUB_SIZE = 13;
/** A long place name gives up size before letters; it is alone on its line. */
const HEADER_MIN_SCALE = 0.8;
const BACK_ARM = 9;
const BACK_STROKE = 2;
const MORE_DOT = 4;
const MORE_GAP = 3;
/** The homes deck's progress (phase834): segment height, this home's, gap. */
const TRACK_H = 4;
const TRACK_NOW_H = 6;
const TRACK_GAP = 3;
/** Between Back, the track, its "3/12" and Next. */
const TRACK_SIDE = 12;
const TRACK_COUNT_GAP = 10;
const TRACK_COUNT_SIZE = 13;

// ─── The pin (handoff §4: outlined; 14 tall since phase404.11) ───────
//
// Composed from `View`s: the app bundles no SVG renderer and the icon-font
// subset carries no pin. ONE box — a square with three corners rounded and
// the fourth left sharp, rotated 45° so the sharp corner points down. Sized
// by the whole icon (owner, 2026-09-07: 「Map icon is too big」), so the head
// is derived from it and the stroke comes down with it.
const PIN_SIZE = 14;
const PIN_TIP_RATIO = 1.207;
const PIN_HEAD = PIN_SIZE / PIN_TIP_RATIO;
const PIN_STROKE = 1.4;
const PIN_DOT = 3;
/** The solid pin's head (phase1009), drawn the same way. */
const SOLID_HEAD = SOLID_PIN / PIN_TIP_RATIO;

/** Below 390 the 44pt place row scales under the touch floor; this gives it back. */
const TOUCH_SLOP = 4;

type BlockStyles = ReturnType<typeof sheet>;

interface PlaceBlockProps {
	model: PlaceBlockModel;
	/** The figures row. False on a screen with room for the place row only. */
	facts: boolean;
	/** Open the map on the card's place. Absent → no Map button at all. */
	onOpenMap?: () => void;
	/**
	 * On a place's own page (phase404.9, option 1 of `/demos/feed-focus-v3`):
	 * the row is the page's header — a round way back, the place and what the
	 * page holds ("Suwanee" over "Communities"), Map — and the per-card place
	 * line is not drawn: every card on the page is in that place. One row at
	 * the place row's height, so the page is laid out exactly as the feed is.
	 */
	header?:
		| {
				title: string;
				subtitle: string;
				/** Absent: no way back from here, and the disc is not drawn. */
				onBack?: (() => void) | undefined;
				/**
				 * A home card's title (phase543; owner off `/demos/home-design-v5`:
				 * 「顶部title要怎么居中显示community名字 以及左返回 右more」): a "more"
				 * disc where Map sits.
				 */
				onMore?: (() => void) | undefined;
				/**
				 * A home on its neighbourhood's deck (phase826; owner off
				 * `/demos/deck-titles-v3`: 「顶部除了返回键就是 see next home之类的
				 * button」): the next card, where Map sits, and no title — the
				 * home's card says all of it. Since phase834 (his pick B off
				 * `/demos/next-home-v1`: 「那一行可以显示当前进度」) the row
				 * between Back and Next shows which home of how many this is,
				 * and Next is a disc that greys on the last home.
				 */
				next?:
					| { at: number; of: number; onPress?: (() => void) | undefined }
					| undefined;
		  }
		| undefined;
	/**
	 * A card in a place's own deck (phase823): the way back, before the card's
	 * name. The deck's cards open on their own names, as on the feed.
	 */
	onBack?: () => void;
	/** Open the Explore page on a figure's part. Absent → figures are text. */
	onOpenCell?: (cell: GlanceCell) => void;
	/** A trade-off's "You tab": where the answers are kept and changed. */
	onOpenYou?: () => void;
	/** A question card's "My picks" (phase979): every answer, to change. */
	onOpenPicks?: () => void;
}

export function PlaceBlock({
	model,
	facts,
	onOpenMap,
	onOpenCell,
	onOpenYou,
	onOpenPicks,
	onBack,
	header,
}: PlaceBlockProps) {
	const { width } = useWindowDimensions();
	const k = headerScale(width);
	const styles = useMemo(() => sheet(k), [k]);

	// What the row is wide and what Map takes of it, so the line knows its room.
	const [rowWidth, setRowWidth] = useState(0);
	const [mapWidth, setMapWidth] = useState(0);
	const mapRoom =
		onOpenMap === undefined
			? 0
			: (mapWidth || MAP_WIDTH * k) + PLACE_MAP_GAP * k;

	// A question card (phase979): the owner's header over the question
	// (`QuestionHeader`). Where the screen has room for one row only, the
	// question goes into the card (`QuestionFace`'s `titled`).
	if (header === undefined && model.tune !== null) {
		return (
			<View style={styles.wrap}>
				<QuestionHeader
					title={model.tune.title}
					withTitle={facts}
					k={k}
					edge={EDGE * k}
					{...(onOpenPicks ? { onOpenPicks } : {})}
				/>
			</View>
		);
	}

	// A community's or a city's card on the feed: its name, where it is and
	// Map, its three figures. In a place's own deck, no Map (phase829).
	const named = header === undefined ? model.named : null;
	if (named !== null) {
		return (
			<View style={styles.wrap}>
				<View style={styles.nameRow}>
					{onBack !== undefined && (
						<PlaceBack onPress={onBack} k={k} extra={styles.nameBack} />
					)}
					<NamedLine
						name={named.name}
						where={named.where}
						kind={
							model.metro
								? "Metro area"
								: model.kind === "city-tour"
									? "City"
									: "Community"
						}
						styles={styles}
						k={k}
						{...(onOpenMap
							? { onOpenMap, mapLabel: mapAccessibilityLabel(model) }
							: {})}
					/>
				</View>
				{facts && (
					<FiguresRow
						cells={named.cells}
						styles={styles}
						k={k}
						{...(onOpenCell ? { onOpenCell } : {})}
					/>
				)}
			</View>
		);
	}

	return (
		<View style={styles.wrap}>
			<View
				style={styles.placeRow}
				onLayout={(e) => setRowWidth(e.nativeEvent.layout.width)}
			>
				{header !== undefined ? (
					<>
						{header.onBack !== undefined && (
							<PlaceBack onPress={header.onBack} k={k} />
						)}
						{header.title !== "" && (
							<View
								style={styles.headerTitle}
								pointerEvents="none"
								accessible
								accessibilityRole="header"
								accessibilityLabel={`${header.title}, ${header.subtitle}`}
							>
								<Text
									style={styles.headerName}
									numberOfLines={1}
									adjustsFontSizeToFit
									minimumFontScale={HEADER_MIN_SCALE}
								>
									{header.title}
								</Text>
								<Text style={styles.headerSub} numberOfLines={1}>
									{header.subtitle}
								</Text>
							</View>
						)}
						{header.next !== undefined ? (
							<DeckTrack
								at={header.next.at}
								of={header.next.of}
								styles={styles}
							/>
						) : (
							<View style={styles.fill} />
						)}
					</>
				) : (
					<View
						style={styles.placeSlot}
						accessible={model.lead !== ""}
						accessibilityLabel={placeAccessibilityLabel(model)}
					>
						<PlaceLine
							model={model}
							styles={styles}
							room={rowWidth - mapRoom}
						/>
					</View>
				)}

				{header?.onMore !== undefined && (
					<Pressable
						onPress={header.onMore}
						accessibilityRole="button"
						accessibilityLabel="More"
						hitSlop={{
							top: MAP_SLOP + TOUCH_SLOP,
							bottom: MAP_SLOP + TOUCH_SLOP,
							left: MAP_SLOP,
							right: EDGE * k,
						}}
						style={({ pressed }) => [
							styles.backDisc,
							styles.moreDisc,
							pressed && styles.backPressed,
						]}
					>
						<View style={styles.moreDot} />
						<View style={styles.moreDot} />
						<View style={styles.moreDot} />
					</Pressable>
				)}

				{header?.next !== undefined && (
					<Pressable
						onPress={header.next.onPress}
						disabled={header.next.onPress === undefined}
						accessibilityRole="button"
						accessibilityLabel="Next home"
						accessibilityState={{
							disabled: header.next.onPress === undefined,
						}}
						hitSlop={{
							top: MAP_SLOP + TOUCH_SLOP,
							bottom: MAP_SLOP + TOUCH_SLOP,
							left: MAP_SLOP,
							right: EDGE * k,
						}}
						style={({ pressed }) => [
							styles.backDisc,
							header.next?.onPress === undefined
								? null
								: pressed
									? styles.nextPressed
									: styles.nextDisc,
						]}
					>
						<View
							style={[
								styles.nextArm,
								header.next.onPress === undefined && styles.nextArmOff,
							]}
						/>
					</Pressable>
				)}

				{onOpenMap !== undefined && (
					<Pressable
						onPress={onOpenMap}
						onLayout={(e) => setMapWidth(e.nativeEvent.layout.width)}
						accessible
						accessibilityRole="button"
						accessibilityLabel={mapAccessibilityLabel(model)}
						hitSlop={{
							top: MAP_SLOP + TOUCH_SLOP,
							bottom: MAP_SLOP + TOUCH_SLOP,
							left: MAP_SLOP,
						}}
						style={({ pressed }) => [styles.map, pressed && styles.mapPressed]}
					>
						<View style={styles.pinBox}>
							<View style={styles.pinDrop} />
							<View style={styles.pinDot} />
						</View>
						<Text style={styles.mapLabel} numberOfLines={1}>
							Map
						</Text>
					</Pressable>
				)}
			</View>

			{facts && model.question !== null && (
				<View style={styles.questionRow}>
					<Text style={styles.note} numberOfLines={1}>
						{model.question.note}
					</Text>
					{model.question.toYou && onOpenYou !== undefined && (
						<Text style={styles.note} numberOfLines={1}>
							Your answers are on the{" "}
							<Text
								style={styles.noteLink}
								onPress={onOpenYou}
								accessibilityRole="link"
							>
								You tab
							</Text>
							.
						</Text>
					)}
				</View>
			)}

			{facts && model.question === null && (
				<FiguresRow
					cells={model.cells}
					styles={styles}
					k={k}
					{...(onOpenCell ? { onOpenCell } : {})}
				/>
			)}
		</View>
	);
}

/**
 * Which home of how many (phase834): a segment per home — passed, this one,
 * ahead — then "3/12". Past `DECK_SEGMENTS_MAX` homes, one bar.
 */
function DeckTrack({
	at,
	of,
	styles,
}: {
	at: number;
	of: number;
	styles: BlockStyles;
}) {
	const progress = deckProgress(at, of);
	return (
		<View
			style={styles.track}
			accessible
			accessibilityLabel={`Home ${at} of ${of}`}
		>
			{progress.kind === "segments" ? (
				<View style={styles.trackLine}>
					{progress.marks.map((mark, i) => (
						<View
							// biome-ignore lint/suspicious/noArrayIndexKey: a segment IS its position in the deck
							key={i}
							style={[
								styles.segment,
								mark === "seen" && styles.segmentSeen,
								mark === "now" && styles.segmentNow,
							]}
						/>
					))}
				</View>
			) : (
				<View style={[styles.trackLine, styles.segment]}>
					<View
						style={[styles.segmentNow, { width: `${progress.share * 100}%` }]}
					/>
				</View>
			)}
			<Text style={styles.trackCount} numberOfLines={1}>
				{`${at}/${of}`}
			</Text>
		</View>
	);
}

/**
 * The way back: the shared page bar's disc (phase915), at this block's scale
 * and at the row's left edge.
 */
function PlaceBack({
	onPress,
	k,
	extra,
}: {
	onPress: () => void;
	k: number;
	extra?: BlockStyles["nameBack"];
}) {
	return (
		<BackDisc
			onPress={onPress}
			scale={k}
			hitSlop={{
				top: MAP_SLOP + TOUCH_SLOP,
				bottom: MAP_SLOP + TOUCH_SLOP,
				left: EDGE * k,
				right: MAP_SLOP,
			}}
			style={extra}
		/>
	);
}

/**
 * The figures, the space between them shared out evenly: each a way into its
 * part of the place's page when there is one (`onOpenCell`), text when there
 * is not. A line in the middle of each gap.
 */
function FiguresRow({
	cells,
	styles,
	k,
	onOpenCell,
}: {
	cells: readonly GlanceCell[];
	styles: BlockStyles;
	k: number;
	onOpenCell?: (cell: GlanceCell) => void;
}) {
	return (
		<View style={styles.figuresRow}>
			{cells.map((cell, i) => {
				const align = figureAlign(i, cells.length);
				const cellStyle = [
					styles.cell,
					align === "start" && styles.cellStart,
					align === "end" && styles.cellEnd,
				];
				return (
					<Fragment key={cell.label}>
						{i > 0 && <View style={styles.rule} />}
						{onOpenCell !== undefined ? (
							<Pressable
								onPress={() => onOpenCell(cell)}
								accessibilityRole="button"
								accessibilityLabel={cellAccessibilityLabel(cell)}
								hitSlop={{ left: FIGURE_SLOP * k, right: FIGURE_SLOP * k }}
								style={({ pressed }) => [...cellStyle, pressed && styles.dim]}
							>
								<Figure cell={cell} align={align} styles={styles} />
							</Pressable>
						) : (
							<View
								style={cellStyle}
								accessible
								accessibilityLabel={cellAccessibilityLabel(cell)}
							>
								<Figure cell={cell} align={align} styles={styles} />
							</View>
						)}
					</Fragment>
				);
			})}
		</View>
	);
}

/** A figure over what it is a figure of, both on the side `align` says. */
function Figure({
	cell,
	align,
	styles,
}: {
	cell: GlanceCell;
	align: "start" | "center" | "end";
	styles: BlockStyles;
}) {
	const side =
		align === "start"
			? styles.textStart
			: align === "end"
				? styles.textEnd
				: null;
	return (
		<>
			<Text
				style={[styles.figure, side]}
				numberOfLines={1}
				adjustsFontSizeToFit
				minimumFontScale={FIGURE_MIN_SCALE}
			>
				{cell.value}
			</Text>
			<Text
				style={[styles.label, side]}
				numberOfLines={1}
				adjustsFontSizeToFit
				minimumFontScale={LABEL_MIN_SCALE}
			>
				{cell.label}
			</Text>
		</>
	);
}

/**
 * `Alpharetta, GA · Fulton County`, at `PLACE_SIZE` whatever is beside it.
 * The second half is shown whole or not at all: both halves are measured
 * off-screen at their own widths, and the second is drawn only when the two
 * fit the room the row has for the line. Nothing is laid out in its place
 * when it is not, so Map sits right after whatever the line says.
 */
function PlaceLine({
	model,
	styles,
	room,
}: {
	model: PlaceBlockModel;
	styles: BlockStyles;
	/** The width the row has for the line, Map and its gap taken off. */
	room: number;
}) {
	const rest = model.rest === "" ? "" : ` · ${model.rest}`;
	const [leadWidth, setLeadWidth] = useState(0);
	const [restWidth, setRestWidth] = useState(0);
	const fits =
		rest !== "" &&
		leadWidth > 0 &&
		restWidth > 0 &&
		leadWidth + restWidth <= room + 0.5;
	return (
		<View style={styles.line}>
			<Text style={[styles.place, styles.placeLead]} numberOfLines={1}>
				{model.lead}
			</Text>
			{fits && (
				<Text style={styles.place} numberOfLines={1}>
					{rest}
				</Text>
			)}
			<View style={styles.measure} pointerEvents="none">
				<Text
					style={[styles.place, styles.placeLeadWeight]}
					numberOfLines={1}
					onLayout={(e) => setLeadWidth(e.nativeEvent.layout.width)}
				>
					{model.lead}
				</Text>
				<Text
					style={styles.place}
					numberOfLines={1}
					onLayout={(e) => setRestWidth(e.nativeEvent.layout.width)}
				>
					{rest}
				</Text>
			</View>
		</View>
	);
}

/**
 * The kind's tag and the name on the first line, the grey words and Map at
 * the right of the second — on every card, whatever the name's length
 * (phase1009). A name too long for its line gives up size, never its end.
 * The tag at the left end, the name at the right (phase1110).
 */
function NamedLine({
	name,
	where,
	kind,
	styles,
	k,
	onOpenMap,
	mapLabel,
}: {
	name: string;
	where: string;
	kind: "Community" | "City" | "Metro area";
	styles: BlockStyles;
	k: number;
	/** Absent in a place's own deck: no Map there. */
	onOpenMap?: () => void;
	mapLabel?: string;
}) {
	return (
		<View style={styles.namedBox}>
			<View
				style={styles.namedTop}
				accessible
				accessibilityRole="header"
				accessibilityLabel={`${kind}: ${where ? `${name}, ${where}` : name}`}
			>
				<View style={styles.kind}>
					<View style={styles.kindBody}>
						<Text style={styles.kindWord} numberOfLines={1}>
							{kind}
						</Text>
					</View>
					<View style={styles.kindPoint} />
				</View>
				<Text
					style={styles.name}
					numberOfLines={1}
					adjustsFontSizeToFit
					minimumFontScale={NAME_MIN_SCALE}
				>
					{name}
				</Text>
			</View>
			<View style={styles.namedSecond}>
				<Text
					style={styles.nameCity}
					numberOfLines={1}
					// Said with the name, in the header's label.
					accessibilityElementsHidden
					importantForAccessibility="no-hide-descendants"
				>
					{where}
				</Text>
				{onOpenMap !== undefined && (
					<Pressable
						onPress={onOpenMap}
						accessibilityRole="button"
						accessibilityLabel={mapLabel}
						hitSlop={{
							top: NAMED_MAP_SLOP * k,
							bottom: NAMED_MAP_SLOP * k,
							left: NAMED_MAP_SLOP * k,
							right: EDGE * k,
						}}
						style={({ pressed }) => [styles.namedMap, pressed && styles.dim]}
					>
						<View style={styles.solidPin}>
							<View style={styles.solidPinDrop} />
							<View style={styles.solidPinDot} />
						</View>
						<Text style={styles.namedMapWord} numberOfLines={1}>
							Map
						</Text>
					</Pressable>
				)}
			</View>
		</View>
	);
}

/** The block's sheet at one scale. Memoised by the component. */
function sheet(k: number) {
	return StyleSheet.create({
		/**
		 * ── Why this needs a z-index (owner on device, 2026-08-31) ────────────
		 *
		 * `SwipeStack`'s `stageClip` is an OPAQUE paper band 120pt ABOVE the
		 * stage, and no ancestor clips it. It carries `pointerEvents="none"`, so
		 * it paints over anything up here while leaving the touch targets
		 * working: "看不到卡片上方的东西 但是点击空白居然可以弹窗". Every header
		 * above the stage has out-ranked it at 100, and this block is the
		 * header's successor.
		 *
		 * `backgroundColor` is the page's own white: no panel, border or shadow.
		 */
		wrap: {
			zIndex: 100,
			paddingHorizontal: EDGE * k,
			backgroundColor: colors.bg,
		},
		placeRow: {
			minHeight: PLACE_ROW * k,
			flexDirection: "row",
			alignItems: "center",
		},
		/**
		 * The line's box: as wide as what it says and no wider, so Map follows
		 * the words (phase404.12; owner, 2026-11-27: 「把map放到title后面」) —
		 * it used to fill the row and push Map to the far edge.
		 */
		placeSlot: {
			flexShrink: 1,
			minWidth: 0,
			minHeight: PLACE_ROW * k,
			flexDirection: "row",
			alignItems: "center",
		},
		/** A place's page: what keeps Map at the far edge of its header. */
		fill: { flex: 1 },
		/** A place's page: More and Next, at the Map pill's height — the twins
		 * of the way back (the shared `BackDisc` since phase915). */
		backDisc: {
			width: MAP_HEIGHT * k,
			minHeight: MAP_HEIGHT * k,
			borderRadius: MAP_RADIUS * k,
			flexShrink: 0,
			alignItems: "center",
			justifyContent: "center",
			backgroundColor: feedHeader.backFill,
		},
		backPressed: { backgroundColor: feedHeader.backPressed },
		/** "More": the back disc's twin at the other end, three dots across. */
		moreDisc: { flexDirection: "row", gap: MORE_GAP * k },
		moreDot: {
			width: MORE_DOT * k,
			height: MORE_DOT * k,
			borderRadius: (MORE_DOT / 2) * k,
			backgroundColor: feedHeader.backArm,
		},
		/**
		 * Centred on the SCREEN, not between the two controls — the disc is
		 * narrower than Map — so it lies over the row and keeps Map's width clear
		 * on both sides.
		 */
		headerTitle: {
			position: "absolute",
			left: 0,
			right: 0,
			top: 0,
			bottom: 0,
			paddingHorizontal: (MAP_WIDTH + PLACE_MAP_GAP) * k,
			alignItems: "center",
			justifyContent: "center",
		},
		headerName: {
			fontFamily: fonts.display,
			fontSize: HEADER_NAME_SIZE * k,
			fontWeight: "600",
			color: feedHeader.title,
		},
		headerSub: {
			fontFamily: fonts.ui,
			fontSize: HEADER_SUB_SIZE * k,
			fontWeight: "400",
			color: feedHeader.context,
		},
		/** Pressed feedback for the text controls. The Map pill darkens
		 * instead — a filled control must not fade. */
		dim: { opacity: 0.6 },
		/** The place line: its two halves side by side, not one run of text. */
		line: {
			flexShrink: 1,
			minWidth: 0,
			flexDirection: "row",
			alignItems: "center",
		},
		place: {
			fontFamily: fonts.ui,
			fontSize: PLACE_SIZE * k,
			fontWeight: "400",
			color: feedHeader.context,
		},
		placeLead: { flexShrink: 1, fontWeight: "600", color: feedHeader.title },
		/** The lead's weight alone, for measuring it where nothing can shrink it. */
		placeLeadWeight: { fontWeight: "600" },
		/** Off the row: where each half is laid out at its own width. */
		measure: {
			position: "absolute",
			left: 0,
			top: 0,
			width: MEASURE_WIDTH * k,
			flexDirection: "row",
			alignItems: "flex-start",
			opacity: 0,
		},

		/** `minWidth` rather than `width`, so the pill widens for a scaled-up
		 * label instead of clipping it. */
		map: {
			minWidth: MAP_WIDTH * k,
			minHeight: MAP_HEIGHT * k,
			marginLeft: PLACE_MAP_GAP * k,
			flexShrink: 0,
			paddingHorizontal: MAP_PAD * k,
			borderRadius: MAP_RADIUS * k,
			borderWidth: MAP_STROKE * k,
			borderColor: feedHeader.accent,
			backgroundColor: feedHeader.mapFill,
			flexDirection: "row",
			alignItems: "center",
			justifyContent: "center",
			gap: MAP_GAP * k,
		},
		mapPressed: { backgroundColor: feedHeader.mapPressed },
		/** Next on the homes deck: Back's twin, filled green; grey when last. */
		nextDisc: { backgroundColor: feedHeader.accent },
		nextPressed: { backgroundColor: feedHeader.nextPressed },
		/** Back's chevron turned to point right, white on the green. */
		nextArm: {
			width: BACK_ARM * k,
			height: BACK_ARM * k,
			marginRight: (BACK_ARM / 3) * k,
			borderRightWidth: BACK_STROKE * k,
			borderTopWidth: BACK_STROKE * k,
			borderColor: feedHeader.mapFill,
			transform: [{ rotate: "45deg" }],
		},
		nextArmOff: { borderColor: feedHeader.trackOff },
		/** Between Back and Next: the segments, then "3/12". */
		track: {
			flex: 1,
			minWidth: 0,
			flexDirection: "row",
			alignItems: "center",
			marginHorizontal: TRACK_SIDE * k,
			gap: TRACK_COUNT_GAP * k,
		},
		trackLine: {
			flex: 1,
			flexDirection: "row",
			alignItems: "center",
			gap: TRACK_GAP * k,
		},
		segment: {
			flex: 1,
			height: TRACK_H * k,
			borderRadius: (TRACK_H / 2) * k,
			overflow: "hidden",
			backgroundColor: feedHeader.trackAhead,
		},
		segmentSeen: { backgroundColor: feedHeader.trackSeen },
		segmentNow: {
			height: TRACK_NOW_H * k,
			borderRadius: (TRACK_NOW_H / 2) * k,
			backgroundColor: feedHeader.accent,
		},
		trackCount: {
			fontFamily: fonts.ui,
			fontSize: TRACK_COUNT_SIZE * k,
			fontWeight: "600",
			fontVariant: ["tabular-nums"],
			color: feedHeader.accent,
		},
		mapLabel: {
			fontFamily: fonts.ui,
			fontSize: MAP_LABEL_SIZE * k,
			fontWeight: "600",
			color: feedHeader.accent,
		},
		pinBox: { width: PIN_HEAD * k, height: PIN_SIZE * k },
		/** The teardrop: one outlined box, three corners round, rotated. */
		pinDrop: {
			position: "absolute",
			left: 0,
			top: 0,
			width: PIN_HEAD * k,
			height: PIN_HEAD * k,
			borderWidth: PIN_STROKE * k,
			borderColor: feedHeader.accent,
			borderTopLeftRadius: (PIN_HEAD / 2) * k,
			borderTopRightRadius: (PIN_HEAD / 2) * k,
			borderBottomLeftRadius: (PIN_HEAD / 2) * k,
			borderBottomRightRadius: 0,
			transform: [{ rotate: "45deg" }],
		},
		/** The hole, on the head's centre — which the rotation leaves put. */
		pinDot: {
			position: "absolute",
			left: ((PIN_HEAD - PIN_DOT) / 2) * k,
			top: ((PIN_HEAD - PIN_DOT) / 2) * k,
			width: PIN_DOT * k,
			height: PIN_DOT * k,
			borderRadius: (PIN_DOT / 2) * k,
			backgroundColor: feedHeader.accent,
		},

		/** The figures row's height and place, under a hairline. */
		figuresRow: {
			minHeight: FACTS_ROW * k,
			marginTop: ROW_GAP * k,
			flexDirection: "row",
			alignItems: "center",
			justifyContent: "space-between",
			borderTopWidth: StyleSheet.hairlineWidth,
			borderTopColor: colors.border,
		},
		/** As wide as its text; it gives way before it overflows the row. */
		cell: {
			flexShrink: 1,
			minWidth: 0,
			alignItems: "center",
		},
		cellStart: { alignItems: "flex-start" },
		cellEnd: { alignItems: "flex-end" },
		textStart: { textAlign: "left" },
		textEnd: { textAlign: "right" },
		/** In the middle of the gap between two figures. */
		rule: {
			width: RULE_WIDTH,
			height: RULE_HEIGHT * k,
			marginHorizontal: RULE_PAD * k,
			backgroundColor: feedHeader.figureRule,
		},
		/**
		 * No `lineHeight` on either line: iOS clips auto-shrunk text against an
		 * explicit one (found on the header's title, phase183.3). The row's
		 * `minHeight` holds the block's height instead.
		 */
		figure: {
			fontFamily: fonts.ui,
			fontSize: FIGURE_SIZE * k,
			fontWeight: "700",
			letterSpacing: -0.3,
			color: feedHeader.figure,
			fontVariant: ["tabular-nums"],
			textAlign: "center",
		},
		label: {
			marginTop: 2 * k,
			fontFamily: fonts.ui,
			fontSize: LABEL_SIZE * k,
			color: feedHeader.context,
			textAlign: "center",
		},

		/** A community's name and, at the far end of its line, its city. */
		nameRow: {
			minHeight: PLACE_ROW * k,
			flexDirection: "row",
			alignItems: "stretch",
		},
		/** In a place's deck: the back disc, then the name — on its line. */
		nameBack: {
			alignSelf: "flex-start",
			marginTop: (NAME_LINE_CENTRE - PAGE_DISC / 2) * k,
			marginRight: NAME_CITY_GAP * k,
		},
		/** The row's whole height; its two lines are placed in it. */
		namedBox: { flex: 1, minWidth: 0 },
		/** The tag and the name: one place on every card, up into the room above. */
		namedTop: {
			position: "absolute",
			left: 0,
			right: 0,
			top: (NAME_LINE_CENTRE - NAME_LINE / 2) * k,
			height: NAME_LINE * k,
			flexDirection: "row",
			alignItems: "center",
		},
		/** The grey words and Map, at the right of the second line. */
		namedSecond: {
			position: "absolute",
			left: 0,
			right: 0,
			top: SECOND_TOP * k,
			height: SECOND_LINE * k,
			flexDirection: "row",
			alignItems: "center",
			justifyContent: "flex-end",
		},
		kind: {
			flexDirection: "row",
			flexShrink: 0,
			marginRight: KIND_GAP * k,
		},
		kindBody: {
			height: KIND_HEIGHT * k,
			justifyContent: "center",
			paddingLeft: KIND_PAD_LEFT * k,
			paddingRight: KIND_PAD_RIGHT * k,
			borderTopLeftRadius: 4 * k,
			borderBottomLeftRadius: 4 * k,
			backgroundColor: colors.accent,
		},
		kindWord: {
			fontFamily: fonts.ui,
			fontSize: KIND_SIZE * k,
			fontWeight: "600",
			color: "#FFFFFF",
		},
		/** The point: a triangle drawn with borders, the body's green. */
		kindPoint: {
			width: 0,
			height: 0,
			borderTopWidth: (KIND_HEIGHT / 2) * k,
			borderBottomWidth: (KIND_HEIGHT / 2) * k,
			borderLeftWidth: KIND_POINT * k,
			borderTopColor: "transparent",
			borderBottomColor: "transparent",
			borderLeftColor: colors.accent,
		},
		/**
		 * Shrinks to the room its line has; the city is never cut. At the
		 * line's right end (phase1110): the room after the tag goes before it,
		 * so the name ends where Map and the figures end.
		 */
		name: {
			flexShrink: 1,
			minWidth: 0,
			marginLeft: "auto",
			textAlign: "right",
			fontFamily: fonts.ui,
			fontSize: NAME_SIZE * k,
			fontWeight: "700",
			letterSpacing: -0.5,
			color: feedHeader.title,
		},
		nameCity: {
			flexShrink: 0,
			fontFamily: fonts.ui,
			fontSize: NAME_CITY_SIZE * k,
			color: feedHeader.context,
		},
		/** Map without an outline (P2): a solid pin and the word, in green. */
		namedMap: {
			height: SECOND_LINE * k,
			flexShrink: 0,
			marginLeft: WHERE_MAP_GAP * k,
			flexDirection: "row",
			alignItems: "center",
			gap: MAP_WORD_GAP * k,
		},
		namedMapWord: {
			fontFamily: fonts.ui,
			fontSize: MAP_WORD_SIZE * k,
			fontWeight: "700",
			color: feedHeader.accent,
		},
		solidPin: { width: SOLID_HEAD * k, height: SOLID_PIN * k },
		/** The drop, filled: the outlined pin's box with no hole but the dot. */
		solidPinDrop: {
			position: "absolute",
			left: 0,
			top: 0,
			width: SOLID_HEAD * k,
			height: SOLID_HEAD * k,
			borderTopLeftRadius: (SOLID_HEAD / 2) * k,
			borderTopRightRadius: (SOLID_HEAD / 2) * k,
			borderBottomLeftRadius: (SOLID_HEAD / 2) * k,
			borderBottomRightRadius: 0,
			backgroundColor: feedHeader.accent,
			transform: [{ rotate: "45deg" }],
		},
		solidPinDot: {
			position: "absolute",
			left: ((SOLID_HEAD - SOLID_PIN_DOT) / 2) * k,
			top: ((SOLID_HEAD - SOLID_PIN_DOT) / 2) * k,
			width: SOLID_PIN_DOT * k,
			height: SOLID_PIN_DOT * k,
			borderRadius: (SOLID_PIN_DOT / 2) * k,
			backgroundColor: "#FFFFFF",
		},
		/** The figures row's height and place, holding a line or two. */
		questionRow: {
			minHeight: FACTS_ROW * k,
			marginTop: ROW_GAP * k,
			gap: 2 * k,
		},
		note: {
			fontFamily: fonts.ui,
			fontSize: NOTE_SIZE * k,
			color: feedHeader.context,
		},
		noteLink: { color: feedHeader.accent, fontWeight: "600" },
	});
}
