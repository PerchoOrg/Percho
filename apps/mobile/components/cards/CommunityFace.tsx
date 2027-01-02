import type { FilmSubtitle } from "@percho/shared/subtitles";
/**
 * CommunityFace (§1.4) — the community (subdivision) front face.
 *
 * ── 2026-08-16 redesign: immersive full-bleed, same as the CITY card ─────────
 *
 * The owner's ask: the community card becomes an EXPERIENCE card like
 * `AreaFace` — media fills the ENTIRE card, text sits on a bottom scrim, and
 * the white text block under the media is gone. Deliberately NOT
 * `ListingFace`'s layout (media + white block below).
 *
 *   · COMMUNITY pill top-left (kept — the frosted badge, relabelled).
 *   · bookmark disc top-right — the CITY card's translucent white disc +
 *     dark bookmark (owner: 保留 bookmark).
 *   · bottom scrim — `LinearGradient` transparent → rgba(0,0,0,0.5),
 *     exactly the CITY card's scrim (locations [0.55, 1]).
 *   · bottom info, 3 layers (24pt gutters):
 *       a. name (serif 24/600 white — same class as the CITY name)
 *       b. chips — up to TWO lifestyle signal pills, white-on-scrim
 *       c. `Explore →` right-aligned (owner: CTA → "Explore →"; the old
 *          "Why people love it" text link is gone with the white block).
 *     No white bottom information container; no hairline; no place line —
 *     the subdivision's key info is the name + signals, on the photo.
 *
 *   NOTE (2026-08-22): (a)–(c) are no longer three layers. They are ONE line —
 *   see the 08-22 block below, which supersedes this one on the bottom info.
 *   Kept because the rest of the description (full-bleed media, the badge, the
 *   scrim) is still exactly what this file does.
 *
 * ── 2026-08-22 (later): one line, and glyphs instead of pills ───────────────
 *
 * Owner, on device: "community and explore should be aligned, community name
 * size can be bigger, lets add icons to the left of community name for now".
 *
 * The bottom info is now a single centred row — the name at 27pt, its signal
 * GLYPHS, and `Explore` on the right. The pill row is gone; the glyphs are what
 * is left of it, which is the "or just make them some icons to save space"
 * half of the same instruction. A signal with no honest glyph in the 14-glyph
 * subset font draws nothing rather than borrowing one.
 *
 * Revised the same day: the glyphs sit to the RIGHT of the name, and the name
 * wraps to two lines instead of ellipsizing. It is the card's headline and the
 * one string on it a buyer cannot infer from context — a wrapped name costs
 * height the card has, a truncated one costs the name.
 *
 * The cost, stated plainly: a pill could say "3 parks nearby" and a glyph
 * cannot say "3". The owner's own earlier note on this row was 「图标里要有干货
 * 数据 比如33个餐厅」, so the counts are a real loss — accepted "for now".
 *
 * ── 2026-08-22: the card serves the TOUR ─────────────────────────────────────
 *
 * `videosOnly` (2026-08-21) means every community card on the phone now plays
 * an assembled community tour, up to 90 seconds of it. Two consequences:
 *
 *   · A progress hairline along the card's bottom edge. Ninety seconds with no
 *     clock is a blind commitment on a surface whose whole job is deciding
 *     whether to stay; the bar is the cheapest possible answer and costs the
 *     photography nothing. It is drawn HERE rather than inside `CardVideo`
 *     because the scrim above reaches 0.92 black at exactly that edge.
 *   · The `Explore` link breathes once playback passes 82%. `CardVideo` has
 *     fired `onNearEnd` for this since it was written and NOTHING in the feed
 *     was listening — the only consumer in the repo was `dev-foundation`.
 *
 * The `StatBar` that used to sit in the bottom row is GONE from this card
 * (owner 2026-08-22: "remove from front page, but move it to the explore
 * page"), and gone from the explore page too (phase129): its four values were
 * `place-stats.ts` placeholders, and the module was deleted with it.
 *
 * ── 2026-08-23: that hairline is a scrubber ─────────────────────────────────
 *
 * The bar is now 3pt, inset on the card's own 24pt gutter, and cut into one
 * dash per place. It can be dragged or tapped. Three notes, one per day it
 * cost:
 *
 *   · A scrub and a swipe are the same horizontal drag.
 *     `blocksExternalGesture(deckGesture)` makes the deck wait for this
 *     gesture; without it, whichever activates first wins and the card the
 *     buyer was rewinding flies off the stack instead.
 *   · A TAP is a pan that never travels. It never activates, the deck takes
 *     the touch, and `onFinalize` never runs — so the seek is asked for in
 *     `onBegin` and the release comes off `onTouchesUp` (the raw pointer
 *     lift), with `onFinalize` only as a backstop.
 *   · The seek itself belongs to `CardVideo` (the `seekTo` channel), and it is
 *     deliberately TOLERANT rather than frame-accurate — see `applySeek`
 *     there for why a precise seek on HLS can simply never happen.
 *
 * ── 2026-09-05 (phase174): the corners become the listing card's ────────────
 *
 * Owner: "Community card top right has poi name, this is not aligned with top
 * left community label, and it pushes the sound and saved icons below, it is
 * not consistent with listing, can you redesign this?" Then, on the layout:
 * "move it down to the right side of the community name, make it a cute label
 * here instead top… we can show poi and distance on the top left, and keep the
 * sound and saved button on the top right", and finally "put community label on
 * top of the community name".
 *
 * What that resolves to, and why each part:
 *
 *   · The place label was never THIS FILE's. The render worker BURNED it into
 *     every tour (`_render_label_png`), scaled from a fixed 361pt reference
 *     card while the card plays with `fit="cover"` — so its size followed the
 *     video's crop rather than the card and it could not sit on the badge's
 *     line on any device. It is drawn here now, from `tourSegments`, which the
 *     card already had for the dashed bar. The five rendered films were
 *     re-assembled without it (scripts/admin/reassemble-community-tours.ts).
 *   · Top-LEFT is that place pill: the COMMUNITY badge's own shape and inset,
 *     carrying the place name and its distance. A community with no film shows
 *     NOTHING there — the corner is simply empty, which is what it was before
 *     any of this and what ~all 8,679 communities will render.
 *   · Top-RIGHT is `CardCorner` with BOTH controls at 12/12, the listing card's
 *     capsule verbatim. The bookmark comes back after 2026-08-20 removed it;
 *     the reason it was removed (the burned pill under it) is gone.
 *   · Since phase367.2 the pill and the capsule are DARK glass and the
 *     COMMUNITY tag is plain capitals: four things wore the same white pill
 *     (place, capsule, tag, Explore) and only Explore is the next thing to
 *     press. It is the one white object on the card now (owner, off
 *     `/demos/ui-accent-v1`: 「都做」).
 *   · COMMUNITY moves to an EYEBROW above the name. Beside the name it would
 *     have cost the two signal glyphs, and on a long name the name itself —
 *     "Apremont – Highcroft" ellipsized at the ~125pt the tag left it, which
 *     the 2026-08-22 no-truncation rule forbids. Above it, the tag competes for
 *     no width at all, so ONE rule serves every name length and the glyphs stay.
 *
 * ── Data, not sample copy ────────────────────────────────────────────────────
 *
 * Three sources for the chip row, in descending confidence, exactly one of
 * which renders:
 *
 *   1. `signals` — the server's per-community lifestyle signals ("Mature
 *      trees", "3 parks nearby"), computed in `apps/web/lib/feed/community-
 *      signals.ts`
 *   2. `reasons` — what residents said, verbatim
 *   3. `dims`    — Percho's category labels, for the 9.4% with no reason
 *   4. `pills`   — authored strings
 *
 * Mixing them would put two registers of claim in one row. A community with
 * none of the four renders NO chip row — fewer chips is the correct answer,
 * never a placeholder.
 *
 * The facts are not lost — `app/community/[slug]` renders every reason with
 * its evidence, and that screen is where the CTA goes.
 *
 * ── 2026-11-21: no glyphs, no arrow ─────────────────────────────────────────
 *
 * Owner: "去掉community name旁边的小label 没啥用" — the signal glyphs beside
 * the name are gone, and with them the name-width measuring that kept them
 * snug to a wrapped name. `Explore` is the city card's white pill without the
 * arrow ("保留explore 不要箭头"). The notes above that describe the glyphs are
 * history.
 */
import { LinearGradient } from "expo-linear-gradient";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
	type LayoutChangeEvent,
	Text as NativeText,
	Pressable,
	StyleSheet,
	View,
} from "react-native";
import {
	Gesture,
	GestureDetector,
	type GestureType,
} from "react-native-gesture-handler";
import Animated, {
	Easing,
	runOnJS,
	type SharedValue,
	useAnimatedReaction,
	useAnimatedStyle,
	useSharedValue,
	withRepeat,
	withTiming,
} from "react-native-reanimated";
import { useCommunityAround } from "../../hooks/use-community-around";
import { useFilmWords } from "../../hooks/use-film-words";
import { askPlace, contactAgent } from "../../lib/agent/contact";
import { aroundStopAt } from "../../lib/community/around";
import { awayDistance } from "../../lib/community/explore";
import type { CommunityCardV3 } from "../../lib/feed/card-types";
import { turnTo } from "../../lib/feed/film-turn";
import { homesButtonWords } from "../../lib/feed/place-deck";
import { SUBTITLE_SIZE } from "../../lib/feed/subtitles";
import {
	AGENT_TAP_TARGET,
	DECK_TAP_TARGET,
	SHARE_TAP_TARGET,
	SOUND_TAP_TARGET,
	type TapSlot,
} from "../../lib/gesture/tap-slot";
import { useSubtitles } from "../../lib/lang/use-subtitles";
import type { TourPlace } from "../../lib/place/tour-ask";
import { noteReached, noteSkim } from "../../lib/usage/film-skim";
import { useAroundStore } from "../../state/around";
import { useFilmTurnStore } from "../../state/film-turn";
import { type SavedKind, useSavedStore } from "../../state/saved";
import { useSoundStore } from "../../state/sound";
import { useSubtitlesStore } from "../../state/subtitles";
import { colors, fonts, redline, redlineRadii } from "../../theme/tokens";
import { redlineText } from "../../theme/typography";
import { CardPhoto } from "../CardPhoto";
import { CardVideo } from "../CardVideo";
import { FrameCredit } from "../FrameCredit";
import { Text } from "../Text";
import { AroundPage } from "../community/AroundPage";
import { ActionGlyph } from "./ActionGlyph";
import {
	CORNER_DISC,
	CORNER_GAP,
	CORNER_INSET,
	CardCorner,
} from "./CardCorner";
import { SubtitlesDisc, useSubtitlesNote } from "./SubtitlesDisc";
import { TourButtons } from "./TourButtons";
import {
	EXPLORE_TAP_TARGET,
	SAVE_TAP_TARGET,
	SUBTITLES_TAP_TARGET,
} from "./tap-targets";

/**
 * Tour progress. 3pt and inset, up from a 2pt hairline flush with the card's
 * edge — the owner could not find that one (2026-08-22: "ugly and not easy to
 * find"). Rounded ends and a gap between dashes need a bar thick enough for
 * the radius to read at all.
 */
const PROGRESS_H = 3;
/** A film whose places are not known, or not yet: a plain bar. */
const NO_SEGMENTS: NonNullable<CommunityCardV3["tourSegments"]> = [];
/** A film with no Google photo credits nothing; one array, so the memo holds. */
const NO_CREDITS: readonly FilmSubtitle[] = [];
/** Between dashes. Wide enough to separate, narrow enough to still read as
 *  one bar rather than as a row of pills. */
const DASH_GAP = 3;

/**
 * The 82% nudge on the `Explore` link — `CardSkeleton`'s breath, borrowed
 * because the app already means "alive, waiting for you" with it.
 *
 * FINITE, unlike the skeleton's `-1`. A skeleton pulses until its content
 * arrives and then stops existing; this link stays on screen for as long as
 * the buyer keeps watching, and a CTA that never stops moving reads as a nag.
 * Six half-cycles is three breaths, and an even count lands back on opacity 1.
 */
const BREATH_MS = 900;
const BREATH_DIM = 0.5;
const BREATH_CYCLES = 6;

/**
 * Armed into `tapSlot` by a touch on the progress bar. Handled by nobody: it
 * exists so the deck's tap gesture does not read a bar tap as a bare card tap.
 */
const SCRUB_TAP_TARGET = "scrub";
/** How far a finger may drift on a part before the touch is a slide, in points. */
const CHAPTER_TAP_SLOP = 8;
/**
 * Sideways travel past which a touch on the rail is a swipe of the deck, not a
 * tap. Under the deck pan's own 10pt: the rail has to know the touch is not
 * its own BEFORE the deck takes it, or the cancel that follows reads as a tap.
 */
const RAIL_SWIPE_SLOP = 6;
/**
 * Armed into `tapSlot` by a touch on a city card's rail of parts. The rail
 * seeks the film itself; the feed's only part is to un-pause — a jump into a
 * paused film would look like nothing happened.
 */
export const CHAPTER_TAP_TARGET = "chapter";
/**
 * Where that rail runs, down the card's right edge: from under the top-right
 * controls to above the name row.
 */
const RAIL_TOP = 58;
const RAIL_BOTTOM = 92;
/**
 * The card's two ways on — Explore, and the place's own deck — as round
 * buttons with their words, one over the other at the card's lower right, beside
 * the name (phase580; down from above the name in phase581 —
 * 「右下角button移到靠近下方的进度条上 如果有一个button 不要留出空位」; owner off `/demos/card-explore-button-v1`, pick "B", after
 * 「explore page 太隐蔽了 根本找不到」 of the name-as-link). `FeedTutorial`
 * points at them with these.
 */
export const ACTIONS_RIGHT = 2;
/**
 * The lowest button's word stands on the name's baseline, so both are the
 * same distance over the progress bar (phase595; owner: 「最下面一个button和
 * 进程条的距离应该和左边title和进程条的距离一样」). The name's box ends 24 up
 * and its 30pt serif sets the baseline 10 above that; the word's is 3 above
 * its own box. At 22 the word sat 9pt under the name.
 */
export const ACTIONS_BOTTOM = 31;
/**
 * The column: wide enough for "Communities" under its disc (phase1529; owner,
 * 2026-12-30: 「那也改communities」 — it was cut short at 72 and said
 * "Community"). It grew to both sides of its middle, 44 off the card's edge,
 * so the discs and the subtitle beside them are where they were.
 */
export const ACTIONS_WIDTH = 84;
export const ACTION_DISC = 46;
/** What is on the deck's disc, by its word; two houses for a city's communities. */
const DECK_GLYPH: Record<string, "home" | "cities"> = {
	Homes: "home",
	Cities: "cities",
};
const ACTION_LABEL_GAP = 5;
const ACTION_LABEL_LINE = 14;
/** One button: its disc and its word. */
export const ACTION_CELL = ACTION_DISC + ACTION_LABEL_GAP + ACTION_LABEL_LINE;
export const ACTION_GAP = 14;
/**
 * What the name's block keeps clear on its right when the column is there: the
 * lowest button — its disc, in the column's middle, which is wider than
 * "Explore" and "Homes" under it (phase1451) — and 8 of air. "Communities"
 * fills the column.
 */
const INFO_RIGHT_BESIDE_DISC =
	ACTIONS_RIGHT + (ACTIONS_WIDTH + ACTION_DISC) / 2 + 8;
const INFO_RIGHT_BESIDE_COLUMN = ACTIONS_RIGHT + ACTIONS_WIDTH + 8;

/**
 * The place pill's right edge: clear of the corner discs and 8pt of air.
 * A card with fewer controls than its kind allows keeps the same edge, so the
 * pill does not change width from one card to the next.
 */
const placeRight = (discs: number) =>
	12 + discs * CORNER_DISC + (discs - 1) * CORNER_GAP + 8;
const PLACE_RIGHT = placeRight(3);
/**
 * How far a long name may shrink to stay on one line: 27pt → 16pt, which
 * keeps "Sugarloaf Country Club" whole beside its disc and a pill on the
 * narrowest phone. Past that it is cut.
 */
const NAME_MIN_SCALE = 0.6;
/** A film with no subtitles; one array, so a card without any is not drawn again. */
const NO_WORDS: readonly FilmSubtitle[] = [];
/** A subtitle line that runs past the width shrinks this far, then is cut. */
const SUBTITLE_MIN_SCALE = 0.8;
/** Lifts the subtitle's baseline onto Explore's word's (see `subtitleBox`). */
const SUBTITLE_LIFT = 5;
/**
 * The two buttons of a place with no film (phase1554), across the card's foot
 * over the progress bar (owner, 2026-12-30: 「放在卡里面」); what stood there is
 * raised by the row and its air.
 */
const TOUR_INSET = 14;
const TOUR_BOTTOM = 26;
const TOUR_RAISE = 49;

interface CommunityFaceProps {
	card: CommunityCardV3;
	isTop: boolean;
	/** The feed screen is not in front (see `CardVideoProps.suspended`). */
	suspended?: boolean;
	/**
	 * Opens the place's Explore page: the white round button on the right
	 * (phase580). The name opens it too, as it has since phase404.9, but no
	 * longer wears a disc — as the only way in it could not be found (owner,
	 * 2026-12-02: 「explore page 太隐蔽了 根本找不到」).
	 */
	onExplore?: () => void;
	/**
	 * The way into the place's own deck — a city's neighbourhoods, a
	 * neighbourhood's homes — as the white button above Explore. Absent for a
	 * card with nothing one level down.
	 */
	deck?: { label: string; accessibilityLabel: string; onPress: () => void };
	/**
	 * The stack's tap slots (see `lib/gesture/tap-slot.ts`), same contract as
	 * `ListingFace`: the CTA writes its id into `tapSlot` on touch start and
	 * the pan's `onEnd` decides whether the release was a tap. A `Pressable`
	 * inside the pan gesture area silently stops firing (RNGH #3172), which is
	 * why the link cannot just use `onPress` in the feed. Absent outside the
	 * stack (dev-foundation), where `onExplore` runs through `onPress` instead.
	 */
	tapSlot?: SharedValue<TapSlot>;
	/**
	 * The deck's pan, so the progress bar's own drag can block it. Without this
	 * the scrub and the swipe race for the same horizontal drag — see
	 * `CardRenderArgs.deckGesture`. Absent outside the stack, where there is no
	 * competing gesture and the scrub simply works.
	 */
	deckGesture?: GestureType;
	/**
	 * The eyebrow over the name, and what a save is filed as. A CITY with a
	 * film wears this face too (phase329, owner: "你再看看community card, 要保持
	 * 一致") — the place label, the progress bar and the bottom row are this
	 * face's, and a second face kept drifting from it.
	 */
	tag?: string;
	saveKind?: SavedKind;
	/**
	 * No page after the film (phase1461): a metro area wears a city's face,
	 * and that page is read by a city's slug.
	 */
	noAround?: boolean;
	/**
	 * Lines under the name — a home's specs, then its address and FMLS number
	 * (`lib/feed/home-film-card.ts`). A community and a city have none.
	 */
	lines?: readonly string[];
	/**
	 * Opens the share sheet (phase335). Absent for a card with no page to send
	 * someone to; the corner then shows no share cell.
	 */
	onShare?: () => void;
	/** The film passed `CardVideo`'s 82% mark — the buyer watched it through. */
	onWatched?: () => void;
	/**
	 * The block above the card names this place (phase990): its name is not
	 * said again on the film, and the film's subtitles take the name's place
	 * in the lower left (owner, 2026-12-11/12: 「去掉卡片上的community 名字如何
	 * 上面已经有了 然后替换成字幕」). The name stays where the block is not
	 * drawn or does not name this card. With no subtitles, or with them
	 * switched off in Settings, the lower left is empty (phase1083) — until
	 * then the name was drawn there a second time.
	 */
	nameAbove?: boolean;
	/** With `card.stills`: what its two buttons ask for (`TourButtons`). */
	tour?: TourPlace | null;
}

export function CommunityFace({
	card,
	isTop,
	suspended,
	onExplore,
	deck,
	tapSlot,
	deckGesture,
	tag = "COMMUNITY",
	saveKind = "community",
	noAround = false,
	lines,
	onShare,
	onWatched,
	nameAbove = false,
	tour,
}: CommunityFaceProps) {
	const saved = useSavedStore((s) => s.isSaved(card.id));
	const toggleSaved = useSavedStore((s) => s.toggle);
	const soundOn = useSoundStore((s) => s.soundOn);
	const toggleSound = useSoundStore((s) => s.toggle);

	/** 0..1 playback position, written by `CardVideo` off the UI thread. */
	const progress = useSharedValue(0);
	const fill = useAnimatedStyle(() => ({ width: `${progress.value * 100}%` }));
	/** The same position, for a city card's rail: it runs top to bottom. */
	const railFill = useAnimatedStyle(() => ({
		height: `${progress.value * 100}%`,
	}));
	/** What is drawn over the film, asked for as the card is mounted. */
	const film = useFilmWords(card.videoUrl);
	const segments = film?.segments ?? card.tourSegments ?? NO_SEGMENTS;
	const plays = !!card.videoUrl;
	/** A place with no film: one photograph, and nothing that plays (phase1557). */
	const still = !plays && !!card.stills;
	/**
	 * A city film is told in PARTS — five at most — and its card names them
	 * down a rail on its right edge instead of cutting a bar into a dash per
	 * shot (owner 2026-11-16: "可视化视频进度 模块化内容 可以让人自主选择"; on the right
	 * since phase360, the band across the foot having gone stale: "审美疲劳 放在
	 * 右边怎么样"). Everything else
	 * is cut by place, as it always was. The place LABEL follows `segments`
	 * either way.
	 */
	const chapters = card.tourChapters ?? [];
	const byChapter = chapters.length > 0;
	const bars = byChapter ? chapters : segments;

	/* ── Scrubbing ────────────────────────────────────────────────────────── */

	/**
	 * Measured length of the bar, so a touch can become a fraction: its width,
	 * or the HEIGHT of a city card's rail, which is dragged up and down.
	 */
	const barWidth = useSharedValue(0);
	/** True while a finger is down on the bar; `CardVideo` stops writing then. */
	const scrubbing = useSharedValue(false);
	/** 0..1 seek request for `CardVideo`; -1 = none. It disarms the channel. */
	const seekTo = useSharedValue(-1);
	/** Which dash the finger is over, or -1. Drives the floating label. */
	const scrubIndex = useSharedValue(-1);
	/** Where a touch on a city card's rail began, and whether it can still be a tap. */
	const railTouch = useSharedValue({ x: 0, y: 0, live: false });
	const [scrubbedName, setScrubbedName] = useState<string | null>(null);

	/**
	 * The dash boundaries as a plain number array.
	 *
	 * A worklet may only close over values Reanimated can serialise, and this is
	 * read on the UI thread on every move. Numbers, not the segment objects.
	 */
	const bounds = useMemo(() => bars.map((bar) => bar.endFraction), [bars]);
	/** The PLACE boundaries, for the top-left pill — the same array as `bounds`
	 *  unless the bar is cut by chapter. */
	const placeBounds = useMemo(
		() => segments.map((seg) => seg.endFraction),
		[segments],
	);

	/**
	 * Name the finger's dash, on the JS thread, only when it CHANGES.
	 *
	 * Not `runOnJS` per move: a drag fires at display rate and this would be a
	 * cross-thread hop and a React render per frame. Crossing into a new place
	 * is the only moment the label has anything new to say.
	 */
	useAnimatedReaction(
		() => scrubIndex.value,
		(index, previous) => {
			if (index === previous) return;
			runOnJS(setScrubbedName)(index < 0 ? null : (bars[index]?.name ?? null));
		},
		[bars],
	);

	/**
	 * Which place the film is ON — the top-left pill's content (phase174).
	 *
	 * Derived from `progress` rather than tracked separately, so the pill, the
	 * bar's fill and the video are the same one number and cannot disagree. It
	 * follows a SCRUB too, because a scrub writes `progress`: dragging the bar
	 * renames the pill under your finger, which is the honest answer to "where
	 * am I now".
	 *
	 * The comparison is on the derived INDEX, not on `progress`: the mapper runs
	 * on the UI thread at display rate, and only crossing into a new place has
	 * anything new to say to React. A 90-second film crosses ~20 times.
	 */
	// Stored WITH the card it belongs to, for the reason `measured` above is:
	// a face is reused across cards at the same deck index, so a bare number
	// would name the PREVIOUS community's place on this one until the next
	// frame moved it. Falling back to 0 is not a guess — a card that has not
	// played yet is showing its first clip.
	const [playing, setPlaying] = useState<{ id: string; index: number } | null>(
		null,
	);
	const placeIndex = playing?.id === card.id ? playing.index : 0;
	useAnimatedReaction(
		() => {
			const ratio = progress.value;
			for (let i = 0; i < placeBounds.length; i++) {
				if (ratio <= (placeBounds[i] ?? 1)) return i;
			}
			return placeBounds.length - 1;
		},
		(index, previous) => {
			if (index === previous) return;
			runOnJS(setPlaying)({ id: card.id, index });
		},
		[placeBounds, card.id],
	);
	const place = segments[placeIndex];

	/**
	 * The phrase being spoken (phase990), read off `progress` as the place is.
	 * Stored with its card, as the place is, and for the same reason.
	 */
	const subtitlesOn = useSubtitlesStore((s) => s.subtitlesOn);
	/** How wide the line is on this phone, once laid out. */
	const [wordRoom, setWordRoom] = useState(0);
	const onInfoLayout = useCallback((e: LayoutChangeEvent) => {
		// Nothing while the page after the film is up and the block is gone.
		const { width } = e.nativeEvent.layout;
		if (width > 0) setWordRoom(width);
	}, []);
	const words = useSubtitles(film?.subtitles ?? NO_WORDS, film?.said, wordRoom);
	/** The film has words to show here: their line and their button are drawn. */
	const captioned = nameAbove && !lines && !still && words.length > 0;
	const subtitles = useMemo(
		// Nor is it anybody's speech: it shows with subtitles off.
		() => (nameAbove && (subtitlesOn || still) && !lines ? words : []),
		[nameAbove, subtitlesOn, still, lines, words],
	);
	const toggleSubtitles = useSubtitlesStore((s) => s.toggle);
	const subtitlesNote = useSubtitlesNote();
	/**
	 * The tag and the name are drawn on the film only where the block above
	 * the card does not say them (phase1083): with subtitles off, or a film
	 * that has none, they were said twice.
	 */
	const nameOnFilm = !nameAbove || !!lines;
	/** `[from, to, from, to, …]` — plain numbers for the worklet. */
	const subtitleBounds = useMemo(
		() => subtitles.flatMap((sub) => [sub.from, sub.to]),
		[subtitles],
	);
	const [spoken, setSpoken] = useState<{ id: string; index: number } | null>(
		null,
	);
	useAnimatedReaction(
		() => {
			const at = progress.value;
			for (let i = 0; i + 1 < subtitleBounds.length; i += 2) {
				if (at < (subtitleBounds[i] ?? 1)) return -1;
				if (at < (subtitleBounds[i + 1] ?? 0)) return i / 2;
			}
			return -1;
		},
		(index, previous) => {
			if (index === previous) return;
			runOnJS(setSpoken)({ id: card.id, index });
		},
		[subtitleBounds, card.id],
	);
	const subtitle =
		spoken?.id === card.id && spoken.index >= 0
			? subtitles[spoken.index]
			: undefined;

	/**
	 * Who took the Google photo on screen (phase1067), read off `progress` as
	 * the phrase is — always, whatever the subtitles setting.
	 */
	const credits = film?.credits ?? card.frameCredits ?? NO_CREDITS;
	const creditBounds = useMemo(
		() => credits.flatMap((c) => [c.from, c.to]),
		[credits],
	);
	const [credited, setCredited] = useState<{
		id: string;
		index: number;
	} | null>(null);
	useAnimatedReaction(
		() => {
			const at = progress.value;
			for (let i = 0; i + 1 < creditBounds.length; i += 2) {
				if (at < (creditBounds[i] ?? 1)) return -1;
				if (at < (creditBounds[i + 1] ?? 0)) return i / 2;
			}
			return -1;
		},
		(index, previous) => {
			if (index === previous) return;
			runOnJS(setCredited)({ id: card.id, index });
		},
		[creditBounds, card.id],
	);
	const credit =
		credited?.id === card.id && credited.index >= 0
			? credits[credited.index]
			: undefined;

	/**
	 * Which part the film is in — the lit word on the rail. Same derivation as
	 * the place above, and stored with its card for the same reason.
	 */
	const [chapterAt, setChapterAt] = useState<{
		id: string;
		index: number;
	} | null>(null);
	useAnimatedReaction(
		() => {
			if (!byChapter) return -1;
			const ratio = progress.value;
			for (let i = 0; i < bounds.length; i++) {
				if (ratio <= (bounds[i] ?? 1)) return i;
			}
			return bounds.length - 1;
		},
		(index, previous) => {
			if (index === previous || index < 0) return;
			runOnJS(setChapterAt)({ id: card.id, index });
		},
		[bounds, byChapter, card.id],
	);
	const chapterIndex = chapterAt?.id === card.id ? chapterAt.index : 0;
	/**
	 * Where each part starts in the film (0..1), as plain numbers for the
	 * gesture's worklets — a hair INSIDE the part: exactly on the boundary still
	 * reads as the part before it, and the word that lights would be the wrong
	 * one.
	 */
	const partStarts = useMemo(
		() =>
			chapters.map((_, i) =>
				i === 0 ? 0 : Math.min((chapters[i - 1]?.endFraction ?? 0) + 0.002, 1),
			),
		[chapters],
	);

	/**
	 * Drag the bar to move through the film.
	 *
	 * `blocksExternalGesture(deckGesture)` is load-bearing: a scrub is a
	 * horizontal drag and so is a swipe. Without the relation, whichever
	 * activates first wins — and losing that race means the card the buyer was
	 * trying to rewind flies off the deck instead.
	 *
	 * `useMemo` with narrow deps for the reason `useSwipeCard` documents:
	 * replacing a live `Gesture.Pan` mid-drag drops the in-flight touch, so
	 * `onFinalize` never runs and `scrubbing` would be left stuck true — which
	 * would freeze the bar for the rest of the card's life.
	 */
	const noteDrag = useCallback(() => noteSkim(card.id, "drags"), [card.id]);
	const scrub = useMemo(() => {
		/** `at` is the touch along the bar: x, or y on a city card's rail. */
		const locate = (at: number) => {
			"worklet";
			const length = barWidth.value;
			if (length <= 0) return 0;
			return Math.min(Math.max(at / length, 0), 1);
		};
		const dashAt = (ratio: number) => {
			"worklet";
			for (let i = 0; i < bounds.length; i++) {
				if (ratio <= (bounds[i] ?? 1)) return i;
			}
			return bounds.length - 1;
		};
		const track = (x: number) => {
			"worklet";
			const ratio = locate(x);
			progress.value = ratio;
			scrubIndex.value = dashAt(ratio);
		};
		/**
		 * A touch on the rail lands on the first frame of the part under the
		 * finger: the rail is offering "watch Schools", and Schools from the
		 * middle of a sentence is not that. The rail is a timeline — each word
		 * sits beside its own stretch of the film — so the part under the finger
		 * is the part playing at that point.
		 */
		const snap = (x: number) => {
			"worklet";
			progress.value = partStarts[dashAt(locate(x))] ?? 0;
		};
		/**
		 * Hand the bar back to playback and ask the film to go where the finger
		 * left it.
		 *
		 * `scrubbing` doubles as the "this touch is still mine" latch, so the
		 * three callbacks below can all call this and only the first one lands.
		 * They are three because a TAP does not reliably reach `onFinalize`: a
		 * pan that never travels far enough to activate is failed by the deck's
		 * gesture winning the touch, and the release we were waiting for goes to
		 * the winner. That left `scrubbing` stuck true (the bar frozen and the
		 * place label stuck on screen) and no seek requested at all — the owner's
		 * 2026-08-23 report, "if you drag it will move, if you click, it will
		 * not". `onTouchesUp` is the raw pointer lift and arrives whatever the
		 * gesture's own state machine decides.
		 */
		const commit = () => {
			"worklet";
			if (!scrubbing.value) return;
			seekTo.value = progress.value;
			scrubbing.value = false;
			scrubIndex.value = -1;
		};
		/*
		 * The RAIL runs up and down and the deck pages sideways, so the two do
		 * not have to contend — and since phase414 they must not: the rail is a
		 * 112pt column down the card's right side, which is where a swipe to the
		 * next card starts, and while its pan claimed every touch that landed on
		 * it and blocked the deck's, those swipes went nowhere (owner,
		 * 2026-11-28: 「在右侧经常影响滑动」).
		 *
		 * It claims only an up-and-down drag now, gives up the moment a touch
		 * travels sideways, and blocks nothing. A tap still starts the part under
		 * the finger, but when the touch ENDS: seeking on touch-down, as the bar
		 * below does, would move the film under every swipe that began here.
		 */
		if (byChapter) {
			/**
			 * The touch is over. Lifted — or let go of by the gesture system, which
			 * is how a still tap usually ends here: the deck's own tap wins it —
			 * without a drag and without going sideways, it was a tap, and the part
			 * under the finger starts. All three endings call this; the first lands.
			 */
			const finish = () => {
				"worklet";
				if (!scrubbing.value && railTouch.value.live) {
					scrubbing.value = true;
					snap(railTouch.value.y);
				}
				railTouch.value = { x: 0, y: 0, live: false };
				commit();
			};
			return Gesture.Pan()
				.enabled(isTop && !!card.videoUrl)
				.activeOffsetY([-CHAPTER_TAP_SLOP, CHAPTER_TAP_SLOP])
				.failOffsetX([-RAIL_SWIPE_SLOP, RAIL_SWIPE_SLOP])
				.onBegin((e) => {
					// A still tap here also reaches the deck as a card tap, which
					// would pause the film it just sought: arm the target that only
					// makes it play.
					if (tapSlot) tapSlot.value = { target: CHAPTER_TAP_TARGET };
					railTouch.value = { x: e.x, y: e.y, live: true };
				})
				.onTouchesMove((e) => {
					const touch = e.allTouches[0];
					const began = railTouch.value;
					if (
						touch &&
						began.live &&
						Math.abs(touch.x - began.x) > RAIL_SWIPE_SLOP
					) {
						railTouch.value = { x: began.x, y: began.y, live: false };
					}
				})
				.onStart((e) => {
					scrubbing.value = true;
					track(e.y);
				})
				.onUpdate((e) => {
					track(e.y);
				})
				.onTouchesUp(finish)
				.onTouchesCancelled(finish)
				.onFinalize(finish);
		}
		let gesture = Gesture.Pan()
			.enabled(isTop && plays)
			// A scrub starts where the finger lands, so the bar jumps under it on
			// touch-down rather than waiting for movement.
			.minDistance(0)
			.onBegin((e) => {
				// The deck's tap gesture runs alongside this pan (only the deck's
				// PAN is blocked below), so a still tap on the bar would also
				// dispatch as a bare card tap and pause the film it just sought.
				// Arm a target the feed does not handle — or, on a city card's
				// rail, one that only makes it play.
				if (tapSlot) {
					tapSlot.value = { target: SCRUB_TAP_TARGET };
				}
				scrubbing.value = true;
				// One touch on the bar, a tap or a drag, for the usage record.
				runOnJS(noteDrag)();
				track(e.x);
				// Seek from touch-DOWN, not only from the release. This is the one
				// callback a tap is guaranteed to reach — it is what draws the fill
				// and names the place, both of which the owner sees on a tap that
				// moves nothing. A drag seeks again on release; two tolerant seeks
				// a few hundred ms apart cost nothing, and jumping the film to
				// where the finger pressed is what the bar is promising anyway.
				seekTo.value = progress.value;
			})
			.onUpdate((e) => {
				track(e.x);
			})
			// The pointer lift, ahead of any gesture-state decision.
			.onTouchesUp(commit)
			// A pointer that stops being tracked for any other reason.
			.onTouchesCancelled(commit)
			// And the backstop, for a gesture cancelled without a touch event:
			// `onFinalize`, not `onEnd`, so a cancel releases the bar too.
			.onFinalize(commit);
		if (deckGesture) gesture = gesture.blocksExternalGesture(deckGesture);
		return gesture;
	}, [
		bounds,
		byChapter,
		partStarts,
		isTop,
		card.videoUrl,
		plays,
		deckGesture,
		tapSlot,
		barWidth,
		progress,
		scrubbing,
		seekTo,
		scrubIndex,
		railTouch,
		noteDrag,
	]);

	const onBarLayout = (e: LayoutChangeEvent) => {
		const { width, height } = e.nativeEvent.layout;
		barWidth.value = byChapter ? height : width;
	};

	/** True once this card's tour has passed `CardVideo`'s 82% mark. */
	const [nearEnd, setNearEnd] = useState(false);
	const breath = useSharedValue(1);

	/*
	 * The nudge belongs to one viewing, not to the card. A face that leaves the
	 * top and comes back must be able to invite again — and assigning `breath`
	 * cancels a repeat still in flight, so a mid-breath swipe does not leave the
	 * next card's link stuck at half opacity.
	 */
	useEffect(() => {
		if (isTop) return;
		setNearEnd(false);
		breath.value = 1;
	}, [isTop, breath]);

	useEffect(() => {
		if (!nearEnd) return;
		breath.value = withRepeat(
			withTiming(BREATH_DIM, {
				duration: BREATH_MS,
				easing: Easing.inOut(Easing.quad),
			}),
			BREATH_CYCLES,
			true,
		);
	}, [nearEnd, breath]);

	const breathing = useAnimatedStyle(() => ({ opacity: breath.value }));

	/** See `ListingFace.arm` — no gate here; the tap decision happens at release. */
	const arm = (target: string) => () => {
		if (!tapSlot) return;
		tapSlot.value = { target };
	};

	/*
	 * The page after the film (phase663): the film stops where its name card
	 * would begin and the card shows the places around the community instead
	 * (`AroundPage`). Percho's own films only — a community's, and since
	 * phase714 a city's, read by the city's slug; a Spotlight ends on its
	 * agent's card. Without places, or without the server saying where the
	 * name card starts, the film plays to its end as before.
	 */
	const cityFilm = saveKind === "area";
	const aroundOn =
		(saveKind === "community" || cityFilm) &&
		!noAround &&
		!!card.videoUrl &&
		!card.spotlightBy;
	const around = useCommunityAround(
		cityFilm ? card.slug : card.id,
		aroundOn && isTop,
		cityFilm ? "city" : "community",
	);
	const setRead = useAroundStore((s) => s.setRead);
	useEffect(() => {
		if (around) setRead(card.id, around);
	}, [around, card.id, setRead]);
	// Where the end card begins, from the server (phase668): the last place's
	// segment runs to 1, so the segments cannot say.
	const stopAt = aroundStopAt(around, card.videoUrl);
	const [ended, setEnded] = useState(false);
	const aroundMode = useAroundStore((s) => s.mode[card.id] ?? "photos");
	const aroundLevel = useAroundStore((s) => s.level[card.id] ?? "city");
	const showAround = ended && !!around;
	const replay = useAroundStore((s) => s.replay[card.id] ?? 0);
	// A card that leaves the top starts over when it comes back (the play-gate
	// rewinds it), so the page goes with it.
	useEffect(() => {
		if (!isTop) setEnded(false);
	}, [isTop]);
	// "Watch again": from the start, page closed.
	useEffect(() => {
		if (replay === 0) return;
		setEnded(false);
		seekTo.value = 0;
	}, [replay, seekTo]);

	/*
	 * A tap on the picture turns to the next one, or to the one before
	 * (phase1685, `lib/feed/film-turn.ts`): the feed hears the tap and asks
	 * here, where the film's place is. The seek is exact in this expo-video —
	 * `seekBy` goes through the player's `seekTolerance`, which is zero unless
	 * set — and it has to be: the films have a keyframe every four seconds and
	 * a picture lasts two to six, so the nearest keyframe is often in another
	 * picture. On from the last picture is the page after the film, or the
	 * film's end where there is none.
	 */
	const turn = useFilmTurnStore((s) =>
		s.asked?.cardId === card.id ? s.asked : null,
	);
	const turnMade = useFilmTurnStore((s) => s.made);
	// biome-ignore lint/correctness/useExhaustiveDependencies: an ask is made once, as it comes — where the film is and how it is cut are read then
	useEffect(() => {
		if (!turn || !isTop) return;
		turnMade();
		if (bounds.length < 2 || showAround) return;
		const to = turnTo(bounds, progress.value, turn.step, stopAt);
		seekTo.value = to;
		noteReached(card.id, to);
		noteSkim(card.id, turn.step === 1 ? "turns" : "backs");
	}, [turn]);

	/** The agent whose Spotlight this film is, for the button under the heart. */
	const spotlightBy = card.spotlightBy;

	return (
		<View style={styles.face}>
			{/* Media — fills the ENTIRE card (owner 2026-08-16: full-image style) */}
			{card.videoUrl ? (
				<CardVideo
					watchId={card.id}
					url={card.videoUrl}
					poster={card.posterUrl ?? card.heroUrl}
					isTop={isTop}
					suspended={suspended || ended}
					progress={progress}
					scrubbing={scrubbing}
					seekTo={seekTo}
					stopAt={stopAt}
					onStop={() => setEnded(true)}
					onNearEnd={() => {
						setNearEnd(true);
						onWatched?.();
					}}
					/*
					 * `cover`, unconditionally. NOT the measured `frameAspect` path:
					 * that makes the fit a RUNTIME decision, and `mediaFit` returns
					 * `contain` for any source wider than the frame — which uncovers
					 * `CardVideo`'s blurred-poster backdrop, i.e. the "black gap" the
					 * owner reported four times. A landscape source is cropped here,
					 * deliberately; the fix if it ever matters is re-rendering that
					 * row, not re-deriving the fit.
					 */
					fit="cover"
				/>
			) : (
				/*
				 * Same rule for the photo path. Only 1 of 8,679 communities has a
				 * video, so ~every community card renders through HERE.
				 */
				<CardPhoto url={card.heroUrl} fit="cover" />
			)}

			{/* Top-LEFT: the place the film is on, in the COMMUNITY badge's old
			    slot and its exact shape (phase174). The render worker used to
			    burn this into the video; drawing it here is what lets it line up
			    with the card instead of with the video's crop.

			    Only when the film HAS structure. A community with no tour, or a
			    tour whose clip list could not be read, shows nothing — an empty
			    corner, not a placeholder. */}
			{place && !!place.name && (
				<View style={styles.badgeSlot}>
					{/* One line, the distance first (phase581; owner: 「左上角的
					    距离number放到location前面 一行就够」). Leading, it is
					    always whole, and a long name is what gets cut. */}
					{/* A tap opened the map on the place until phase1593 (owner,
					    2026-12-31: 「我感觉没人会用 … 我们可以干掉它」); one here
					    is the film's now, as anywhere else on it. */}
					<View style={styles.placePill} pointerEvents="none">
						<PinIcon />
						{!!awayDistance(place.distance) && (
							<>
								<Text style={styles.placeDistance}>{place.distance}</Text>
								<View style={styles.placeRule} />
							</>
						)}
						<Text style={styles.placeName} numberOfLines={1}>
							{place.name}
						</Text>
					</View>
				</View>
			)}

			{/* The page after the film (phase663). Under the row of discs and the
			    round buttons, which stay on it (phase681; owner: 「除了watch
			    again 应该还是要提供dont like, like, and share buttons, explore
			    and potential home buttons」); over the place label. The name,
			    the scrim and the bar — a city's rail of parts — step out while
			    it is up. */}
			{showAround && around && (
				<AroundPage
					around={around}
					poster={card.heroUrl}
					mode={aroundMode}
					level={aroundLevel}
					arm={arm}
					top={CORNER_INSET}
					{...(onExplore
						? {
								more: {
									target: EXPLORE_TAP_TARGET,
									label: `Explore ${card.name}`,
									words: cityFilm
										? "Explore this\ncity"
										: "Explore this\ncommunity",
								},
							}
						: {})}
					{...(deck
						? {
								deck: {
									target: DECK_TAP_TARGET,
									label:
										deck.label === "Homes"
											? `Homes for sale in ${card.name}`
											: deck.accessibilityLabel,
									words:
										deck.label === "Homes"
											? homesButtonWords(card.homesForSale)
											: "Communities\nin this city",
									icon: deck.label === "Homes" ? "home" : "homes",
								},
							}
						: {})}
				/>
			)}

			{/* Top-RIGHT: mute, save and share, three discs in one row
			    (phase394, owner pick "C" off `/demos/card-actions-v1`). A
			    community with no film passes no `sound`. */}
			<CardCorner
				// No sound disc over the page after the film (phase1083): the
				// film is stopped there.
				{...(card.videoUrl && !showAround
					? {
							sound: {
								on: soundOn,
								onPress: toggleSound,
								...(tapSlot ? { onTouchStart: arm(SOUND_TAP_TARGET) } : {}),
							},
						}
					: {})}
				save={{
					saved,
					onPress: () => toggleSaved(card.id, saveKind, undefined, card.name),
					...(tapSlot ? { onTouchStart: arm(SAVE_TAP_TARGET) } : {}),
				}}
				{...(onShare
					? {
							share: {
								onPress: onShare,
								...(tapSlot ? { onTouchStart: arm(SHARE_TAP_TARGET) } : {}),
							},
						}
					: {})}
				{...(spotlightBy
					? {
							agent: {
								name: spotlightBy.name,
								photoUrl: spotlightBy.photoUrl,
								...(card.spotlightPortrait ? { portrait: true } : {}),
								onPress: () => contactAgent(spotlightBy, askPlace(card)),
								...(tapSlot ? { onTouchStart: arm(AGENT_TAP_TARGET) } : {}),
							},
						}
					: {})}
			/>

			{/* Bottom scrim — transparent until ~55% down, then darkening to a
			    deep 0.92 at the bottom (owner 2026-08-19: 底部渐变 + 信息文字条,
			    same as the listing card). */}
			<LinearGradient
				colors={["transparent", "rgba(0,0,0,0.5)", "rgba(0,0,0,0.92)"]}
				locations={[0.55, 0.78, 1]}
				start={{ x: 0, y: 0 }}
				end={{ x: 0, y: 1 }}
				style={[styles.scrim, showAround && styles.gone]}
				pointerEvents="none"
			/>

			{/* Bottom info — the community name on a line of its own; the two
			    buttons that shared it are the column above its right end
			    (phase580).

			    The name is the only thing that gives when space runs out —
			    `flexShrink: 0` on the link, `minWidth: 0` on the name. It gives
			    by WRAPPING to a second line (owner 2026-08-22: no truncation).

			    ABOVE that row sits the COMMUNITY tag (owner 2026-09-05: "put
			    community label on top of the community name"). It came down from
			    the top-left corner, which the place pill now owns. As an eyebrow
			    it takes no width from the row, so the name keeps all of it. */}
			<View
				onLayout={onInfoLayout}
				style={[
					styles.info,
					!!tour && styles.infoRaised,
					showAround && styles.gone,
					(!!onExplore || !!deck) && {
						right:
							onExplore || deck?.label === "Homes"
								? INFO_RIGHT_BESIDE_DISC
								: INFO_RIGHT_BESIDE_COLUMN,
					},
				]}
			>
				{captioned ? (
					// The narrator's words where the name was (phase990), one line
					// filled to the width (phase997) as this phone has it
					// (phase1451); one that runs over shrinks a little rather than
					// wrap.
					// Between two spoken lines, and with the subtitles off, the
					// place is empty; their button stays over it (phase1607).
					<>
						<View style={styles.subtitlesDisc}>
							<SubtitlesDisc
								on={subtitlesOn}
								onPress={toggleSubtitles}
								{...(tapSlot
									? { onTouchStart: arm(SUBTITLES_TAP_TARGET) }
									: {})}
							/>
						</View>
						<View style={styles.subtitleBox} pointerEvents="none">
							{!subtitle && subtitlesNote ? (
								<Text style={styles.subtitle} numberOfLines={1}>
									{subtitlesNote}
								</Text>
							) : (
								<NativeText
									style={styles.subtitle}
									numberOfLines={1}
									adjustsFontSizeToFit
									minimumFontScale={SUBTITLE_MIN_SCALE}
									accessibilityLiveRegion="polite"
								>
									{subtitle?.text ?? ""}
								</NativeText>
							)}
						</View>
					</>
				) : subtitles.length > 0 ? (
					// A photograph's words, written for the card, in full: up to two
					// lines. Nobody's speech, so no button.
					<View style={styles.subtitleBox} pointerEvents="none">
						<Text style={styles.subtitle} numberOfLines={2}>
							{subtitle?.text ?? ""}
						</Text>
					</View>
				) : nameOnFilm ? (
					<View style={styles.tagRow}>
						<Text style={styles.badgeLabel}>{tag}</Text>
					</View>
				) : null}
				<View style={[styles.infoRow, !nameOnFilm && styles.gone]}>
					<View style={styles.infoLeft}>
						{/* ONE line, and a long name gives up size before letters
					    (phase404.12; owner, 2026-11-27, on "Sugarloaf Country /
					    Club": 「名字太长两行不好看 控制在一行」). It wrapped to two
					    lines from 2026-08-22, when a name that did not fit was cut
					    — "Hidden Lakes at Sug…" — and his rule since 2026-09-07 is
					    the one applied here: 「Don't cut the community name if it is
					    too long, use smaller size instead」. */}
						{onExplore ? (
							<Pressable
								onTouchStart={arm(EXPLORE_TAP_TARGET)}
								onPress={tapSlot ? undefined : onExplore}
								accessibilityRole="link"
								accessibilityLabel={`Explore ${card.name}`}
								hitSlop={12}
								style={({ pressed }) => [
									styles.nameLink,
									pressed && styles.ctaPressed,
								]}
							>
								<Text
									style={styles.name}
									numberOfLines={1}
									adjustsFontSizeToFit
									minimumFontScale={NAME_MIN_SCALE}
								>
									{card.name}
								</Text>
							</Pressable>
						) : (
							<Text
								style={styles.name}
								numberOfLines={1}
								adjustsFontSizeToFit
								minimumFontScale={NAME_MIN_SCALE}
							>
								{card.name}
							</Text>
						)}
					</View>
				</View>
				{lines?.map((line, i) => (
					<Text
						key={line}
						style={i === 0 ? styles.line : styles.lineQuiet}
						numberOfLines={1}
					>
						{line}
					</Text>
				))}
			</View>

			{/* Explore and the place's own deck: round buttons with their words,
			    one over the other at the lower right, standing on the progress
			    bar (phase580–581). Both are white (phase618; owner: 「都白色」).
			    Explore is what breathes at 82%, and the LOWER of the two (phase583; owner: 「explore在下」),
			    so it is in the same place on a card with one button and a card
			    with two. */}
			{/* On the page after the film both are in its head (phase690, 692). */}
			{(!!onExplore || !!deck) && !showAround && (
				<View style={[styles.actions, !!tour && styles.actionsRaised]}>
					{!!deck && (
						<Pressable
							onTouchStart={arm(DECK_TAP_TARGET)}
							onPress={tapSlot ? undefined : deck.onPress}
							accessibilityRole="button"
							accessibilityLabel={deck.accessibilityLabel}
							style={({ pressed }) => [
								styles.action,
								pressed && styles.ctaPressed,
							]}
						>
							<View
								style={[
									styles.actionDisc,
									showAround ? styles.actionDiscGreen : styles.actionDiscWhite,
								]}
							>
								<ActionGlyph
									name={DECK_GLYPH[deck.label] ?? "homes"}
									color={showAround ? "#FFFFFF" : "#181B18"}
								/>
							</View>
							<Text
								style={[
									styles.actionLabel,
									showAround && styles.actionLabelInk,
								]}
								numberOfLines={1}
							>
								{deck.label}
							</Text>
						</Pressable>
					)}
					{!!onExplore && (
						<Animated.View style={breathing}>
							<Pressable
								onTouchStart={arm(EXPLORE_TAP_TARGET)}
								onPress={tapSlot ? undefined : onExplore}
								accessibilityRole="button"
								accessibilityLabel={`Explore ${card.name}`}
								style={({ pressed }) => [
									styles.action,
									pressed && styles.ctaPressed,
								]}
							>
								<View
									style={[
										styles.actionDisc,
										showAround
											? styles.actionDiscGreen
											: styles.actionDiscWhite,
									]}
								>
									<ActionGlyph
										name="explore"
										color={showAround ? "#FFFFFF" : "#181B18"}
									/>
								</View>
								<Text
									style={[
										styles.actionLabel,
										showAround && styles.actionLabelInk,
									]}
									numberOfLines={1}
								>
									Explore
								</Text>
							</Pressable>
						</Animated.View>
					)}
				</View>
			)}

			{/* Tour progress — one continuous line (phase1084; owner, 2026-12-20:
			    「下面的进度条连续线条会好看吗」; it was a dash per place from
			    2026-08-23). Still draggable, and a touch still names the place
			    under the finger. Only for a card that actually plays something. */}
			{/* A city film's parts: a rail down the card's left edge (the right
			    until phase581, when Explore's buttons took that side), and a
			    timeline read top to bottom. The line is the film's progress, a
			    dot marks where one part hands over to the next, and each part's
			    name sits level beside its own stretch (the owner's pick of
			    `/demos/city-card-right-rail-v1/`, 2026-11-20). The playing word
			    is lit; nothing moves inside a word. A touch on a word starts
			    that part; a drag along the rail scrubs — up and down, which the
			    deck's sideways swipe does not contend for.

			    The planner keeps every section to 15% of the film
			    (`MIN_SECTION_SHARE`), which is about 56pt of this rail: room for
			    a word's line and a gap either side. */}
			{!!card.videoUrl && byChapter && !showAround && (
				<>
					<LinearGradient
						colors={["rgba(0,0,0,0.5)", "rgba(0,0,0,0.22)", "transparent"]}
						locations={[0, 0.2, 0.38]}
						start={{ x: 0, y: 0 }}
						end={{ x: 1, y: 0 }}
						style={styles.scrim}
						pointerEvents="none"
					/>
					<GestureDetector gesture={scrub}>
						<View style={styles.rail} onLayout={onBarLayout}>
							{chapters.map((c, i) => (
								<View
									key={`${c.name}-${c.endFraction}`}
									style={[
										styles.railCell,
										{
											flexGrow:
												c.endFraction - (chapters[i - 1]?.endFraction ?? 0),
										},
									]}
								>
									<Text
										style={[
											styles.railWord,
											i === chapterIndex && styles.railWordOn,
										]}
										numberOfLines={1}
									>
										{c.name}
									</Text>
								</View>
							))}
							<View style={styles.railTrack}>
								<Animated.View style={[styles.railFill, railFill]} />
							</View>
							{chapters.slice(0, -1).map((c) => (
								<RailDot
									key={`dot-${c.endFraction}`}
									progress={progress}
									at={c.endFraction}
								/>
							))}
						</View>
					</GestureDetector>
				</>
			)}
			{!!tour && (
				<View style={styles.tour}>
					<TourButtons place={tour} onCard arm={tapSlot ? arm : undefined} />
				</View>
			)}

			{/* Tour progress — a dash a picture again (phase1685; owner, 2027-01-01,
			    「做 A」 told that it takes back the one line of phase1084): a tap
			    turns to the next picture, and the dashes say how many there are
			    and which this is. One line for a film that came with no cut.
			    Still draggable, and a touch still names the place under the
			    finger. Only for a card that actually plays something. */}
			{(plays || still) && !showAround && (
				<FrameCredit
					{...(still ? { line: credit?.text } : { author: credit?.text })}
					style={styles.frameCredit}
				/>
			)}
			{plays && !byChapter && !showAround && (
				<GestureDetector gesture={scrub}>
					{/* The TOUCH target, not the art: a 3pt bar cannot be hit. The
					    padding gives it a ~28pt band while the bar stays 3pt, which
					    is why this view is transparent and the row inside is what
					    you see. */}
					<View style={styles.progressHit}>
						{/* The place under the finger (owner 2026-08-22: "should show
						    something when hover"). There is no hover on a phone, so
						    it appears on TOUCH and follows the drag — a label that
						    could only be summoned by a mouse would never be seen. */}
						{scrubbedName !== null && scrubbedName !== "" && (
							<View style={styles.scrubLabel}>
								<Text style={styles.scrubLabelText} numberOfLines={1}>
									{scrubbedName}
								</Text>
							</View>
						)}
						<View style={styles.progressRow} onLayout={onBarLayout}>
							{segments.length > 1 ? (
								segments.map((seg, i) => (
									<ProgressDash
										key={`${seg.name}-${seg.endFraction}`}
										progress={progress}
										start={i === 0 ? 0 : (segments[i - 1]?.endFraction ?? 0)}
										end={seg.endFraction}
									/>
								))
							) : (
								<View style={styles.dashTrack}>
									<Animated.View style={[styles.dashFill, fill]} />
								</View>
							)}
						</View>
					</View>
				</GestureDetector>
			)}
		</View>
	);
}

/**
 * A dot on the rail's progress line, where one part of a city film hands over
 * to the next. White once the film has passed it. Its own component for the
 * reason `ProgressDash` is: one `useAnimatedStyle` each.
 */
function RailDot({
	progress,
	at,
}: {
	progress: SharedValue<number>;
	at: number;
}) {
	const style = useAnimatedStyle(() => ({
		backgroundColor: progress.value >= at ? "#FFFFFF" : "#8E918E",
	}));
	return (
		<View
			style={[styles.railDotRing, { top: `${at * 100}%` }]}
			pointerEvents="none"
		>
			<Animated.View style={[styles.railDot, style]} />
		</View>
	);
}

/**
 * One dash of the film's progress bar — one picture of it.
 *
 * A component rather than a loop body because each dash needs its OWN
 * `useAnimatedStyle`, and hooks cannot be called in a map.
 *
 * The dash is flexed by its SHARE of the film, so a picture the film lingers
 * on gets a wider dash than one it passes through. Reading `progress` (0..1 of
 * the whole film) against this dash's own span turns the shared value into a
 * local 0..1 with no extra state and no second listener.
 */
function ProgressDash({
	progress,
	start,
	end,
}: {
	progress: SharedValue<number>;
	start: number;
	end: number;
}) {
	const span = Math.max(end - start, 1e-6);
	const style = useAnimatedStyle(() => {
		const local = (progress.value - start) / span;
		return { width: `${Math.min(Math.max(local, 0), 1) * 100}%` };
	});
	return (
		<View style={[styles.dashTrack, { flexGrow: span }]}>
			<Animated.View style={[styles.dashFill, style]} />
		</View>
	);
}

/** Line weight of the outline art (the bookmark). */
const OUTLINE_STROKE = 1.75;
/**
 * The map pin in the place pill.
 *
 * The burned-in label drew Phosphor's `map-pin-fill` from `brand/icons`, and
 * the app CAN reach that font — `RedlineIcon` renders it. But its 14-glyph
 * subset (`redline/icon-font.ts`) carries no pin, so this is composed from two
 * `View`s at Lucide's geometry, the technique the arrow and the bookmark
 * already use: a ring for the head (x 4..20, y 2..18) and a rotated square for
 * the point that hangs below it. Filled, not outlined — at 11pt an outlined
 * pin's hole closes up into a dot.
 */
const PIN_SIZE = 11;
const PIN_HEAD = PIN_SIZE * 0.82;
/** The tail: a square rotated 45°, half-buried in the head. */
const PIN_TAIL = PIN_SIZE * 0.44;
/** White, on the place pill's dark glass. */
const PIN_INK = redline.onPhoto;

export function PinIcon() {
	return (
		<View style={styles.pinBox}>
			<View style={styles.pinTail} />
			<View style={styles.pinHead} />
			<View style={styles.pinHole} />
		</View>
	);
}

/** The listing card's bookmark, recoloured dark like the CITY card's (saved
 * state fills the body). */
const BOOKMARK_SIZE = 16;
const BOOKMARK_K = BOOKMARK_SIZE / 24;
const BM_LEFT = 5 * BOOKMARK_K;
const BM_WIDTH = 14 * BOOKMARK_K;
const BM_TOP = 3 * BOOKMARK_K;
const BM_BOTTOM = 21 * BOOKMARK_K;
const BM_NOTCH = 16 * BOOKMARK_K;
const BM_RUN = BM_WIDTH / 2;
const BM_RISE = BM_BOTTOM - BM_NOTCH;
const BM_DIAG = Math.hypot(BM_RUN, BM_RISE);
const BM_ANGLE = (Math.atan2(BM_RISE, BM_RUN) * 180) / Math.PI;
/** Same dark ink as the COMMUNITY pill label. */
const BOOKMARK_INK = "#181B18";

const styles = StyleSheet.create({
	face: { flex: 1, backgroundColor: redline.card, overflow: "hidden" },
	/**
	 * Top-left. It held the COMMUNITY badge until phase174 and now holds the
	 * PLACE the film is on — same corner, same inset, so nothing about the
	 * card's frame moved when the content did.
	 *
	 * `right` bounds it: place names run long ("Publix Super Market at The
	 * Village at Flynn Crossing" is 54 characters) and the pill has to stop
	 * before the top-right capsule rather than slide under it. 68 = the
	 * capsule's 12 inset + its ~74 width at two cells, halved to leave the pill
	 * the majority of the card and a real gap.
	 */
	badgeSlot: {
		position: "absolute",
		top: CORNER_INSET,
		left: 12,
		right: PLACE_RIGHT,
		// As tall as the discs in the other corner and centred in that
		// height, so the label and the buttons share one middle line
		// (phase595; owner: 「label中线应该和右边的几个按钮中线水平一致」).
		height: CORNER_DISC,
		justifyContent: "center",
		zIndex: 2,
	},
	/**
	 * The place pill — the COMMUNITY badge's fill, radius and padding, because
	 * it is the same object in the same slot with different words in it.
	 *
	 * `alignSelf: flex-start` keeps it hugging its text inside the bounded slot;
	 * without it the pill would stretch to `right: 68` on every short name.
	 */
	placePill: {
		alignSelf: "flex-start",
		maxWidth: "100%",
		flexDirection: "row",
		alignItems: "center",
		gap: 5,
		backgroundColor: redline.photoPill,
		borderRadius: redlineRadii.badge,
		paddingVertical: 7,
		paddingHorizontal: 10,
		overflow: "hidden",
	},
	/**
	 * The name. `flexShrink: 1` + `minWidth: 0` so a long one ellipsizes INSIDE
	 * the pill rather than pushing the distance out of it — unlike the community
	 * name below, this string changes every few seconds and the distance beside
	 * it is the half a buyer cannot infer.
	 */
	placeName: {
		...redlineText.listingCard.tag,
		fontSize: 12,
		color: redline.onPhoto,
		flexShrink: 1,
		minWidth: 0,
	},
	/** Hairline between the place and its distance — the burned pill's rule. */
	placeRule: {
		width: 1,
		height: 12,
		backgroundColor: "rgba(255,255,255,0.35)",
	},
	/** The distance, one step quieter than the name it qualifies. */
	placeDistance: {
		...redlineText.listingCard.tag,
		fontSize: 12,
		fontWeight: "400",
		color: redline.onPhotoDim,
	},
	/** Plain capitals on the scrim — a label, so it wears no pill. */
	badgeLabel: {
		...redlineText.listingCard.badge,
		fontSize: 12,
		color: redline.onPhotoDim,
	},
	/**
	 * Bottom scrim — `overflow: hidden` on `face` clips it to the card's
	 * rounded corner. Same as the CITY card's.
	 */
	scrim: {
		...StyleSheet.absoluteFill,
		zIndex: 1,
	},
	/**
	 * The bottom block: the COMMUNITY eyebrow, then the name row. A COLUMN
	 * since phase174 — it was the name row itself until the tag moved in above
	 * it.
	 */
	info: {
		position: "absolute",
		left: 24,
		right: 24,
		bottom: 24,
		zIndex: 2,
	},
	infoRaised: { bottom: 24 + TOUR_RAISE },
	actionsRaised: { bottom: ACTIONS_BOTTOM + TOUR_RAISE },
	tour: {
		position: "absolute",
		left: TOUR_INSET,
		right: TOUR_INSET,
		bottom: TOUR_BOTTOM,
		zIndex: 4,
	},
	/**
	 * The COMMUNITY tag, above the name (owner 2026-09-05). Plain capitals
	 * since phase367.2: up here it is a label on the card's own information,
	 * and the serif name directly under it is what the eye should land on
	 * first. It was a white pill, one size down from the badge it replaced.
	 */
	tagRow: {
		alignSelf: "flex-start",
		marginBottom: 6,
	},
	/** Over the words, its edge a little outside theirs, as a round thing sits. */
	subtitlesDisc: { alignSelf: "flex-start", marginLeft: -6, marginBottom: 4 },
	/**
	 * The subtitles' place (phase990): one line, 16 pt, white over the card's
	 * scrim with a shadow for a bright picture — the owner's pick off
	 * `/demos/film-subtitles-v2`. Its baseline is Explore's word's (phase997;
	 * owner: 「字幕距离下面的progress 和 explore保持一致」), as the name's was
	 * (phase595): the block ends 24 up, the word's baseline is 34 up, and a
	 * 16/21 line sets its baseline about 5 above its box.
	 */
	subtitleBox: {
		minHeight: 24,
		marginBottom: SUBTITLE_LIFT,
		justifyContent: "flex-end",
	},
	subtitle: {
		// The app's display serif (owner's pick C off `/demos/film-subtitles-v9`,
		// 2026-12-13: 「辨识度不高」 in the labels' own face), at 15 pt since
		// 2026-12-20 so a line holds more (`/demos/film-subtitles-v11`). The
		// lines are laid to this face and size in `lib/feed/subtitles.ts`.
		fontFamily: fonts.display,
		fontSize: SUBTITLE_SIZE,
		lineHeight: 20,
		fontWeight: "600",
		color: "#FFFFFF",
		textShadowColor: "rgba(0,0,0,0.85)",
		textShadowOffset: { width: 0, height: 1 },
		textShadowRadius: 3,
	},
	/**
	 * The rail of parts — down the card's LEFT edge since phase581 (owner,
	 * with the round buttons on the right: 「把城市的进度条移到左边」), between
	 * the place pill and the name row. Its cells stack top to bottom, each as tall as
	 * its part's share of the film (`flexGrow`, inline). Wide enough for the
	 * longest word and the line; the whole of it takes the touch.
	 */
	rail: {
		position: "absolute",
		left: 0,
		top: RAIL_TOP,
		bottom: RAIL_BOTTOM,
		width: 112,
		zIndex: 3,
	},
	/** The film's progress: a 2pt line, 15pt in from the card's edge. */
	railTrack: {
		position: "absolute",
		left: 15,
		top: 0,
		bottom: 0,
		width: 2,
		borderRadius: 1,
		backgroundColor: "rgba(255,255,255,0.26)",
	},
	railFill: { width: 2, borderRadius: 1, backgroundColor: "#FFFFFF" },
	/** A part's cell: its word level with the middle of its stretch. */
	railCell: {
		flexBasis: 0,
		minHeight: 0,
		alignItems: "flex-start",
		justifyContent: "center",
		paddingLeft: 28,
		paddingRight: 8,
	},
	/**
	 * The dot's dark ring, centred on the line: 10pt across, so its centre is
	 * 5pt above `top` and on the line's own centre (15 + 1 from the edge).
	 */
	railDotRing: {
		position: "absolute",
		left: 11,
		marginTop: -5,
		width: 10,
		height: 10,
		borderRadius: 5,
		backgroundColor: "rgba(18,20,18,0.45)",
		alignItems: "center",
		justifyContent: "center",
	},
	railDot: { width: 6, height: 6, borderRadius: 3 },
	/** On the photograph, not on a veil — hence the shadow. */
	railWord: {
		...redlineText.listingCard.address,
		fontWeight: "500",
		color: "rgba(255,255,255,0.66)",
		textShadowColor: "rgba(0,0,0,0.55)",
		textShadowOffset: { width: 0, height: 1 },
		textShadowRadius: 3,
	},
	railWordOn: { color: "#FFFFFF", fontWeight: "700" },
	/** The name + Explore line — what `info` used to be. */
	infoRow: {
		flexDirection: "row",
		// `center`, not `flex-end`: this is what puts the name and the link on
		// one line rather than on a shared bottom edge (owner: "community and
		// explore should be aligned").
		alignItems: "center",
		gap: 12,
	},
	/** The name's column: it takes what `Explore` leaves and wraps inside it. */
	infoLeft: {
		flex: 1,
		minWidth: 0,
		flexDirection: "row",
		alignItems: "center",
		gap: 7,
	},
	/**
	 * Community name — serif 27/600 white, the CITY name's family. Up from 24
	 * (owner 2026-08-22: "community name size can be bigger"); it is the card's
	 * headline and it no longer shares its line with a pill row.
	 */
	name: {
		// `redlineText.place`'s face without its line height: iOS sets
		// auto-shrunk text against a fixed one, and a shrunk name would sit low
		// beside its disc and the pill.
		fontFamily: redlineText.place.fontFamily,
		letterSpacing: redlineText.place.letterSpacing,
		fontSize: 30,
		fontWeight: "600",
		color: "#FFFFFF",
		flexShrink: 1,
		minWidth: 0,
	},
	/**
	 * The name as a link: the name, then its disc, on the name's one line.
	 */
	nameLink: {
		flexShrink: 1,
		minWidth: 0,
		flexDirection: "row",
		alignItems: "center",
		gap: 8,
	},
	/** A home's lines under its price: the specs, then the quieter address. */
	line: {
		marginTop: 5,
		fontSize: 16,
		fontWeight: "500",
		color: "rgba(255,255,255,0.92)",
	},
	lineQuiet: {
		marginTop: 3,
		fontSize: 14,
		fontWeight: "400",
		color: "rgba(255,255,255,0.7)",
	},
	ctaPressed: { opacity: 0.7 },
	/** The column of action buttons, standing on the progress bar. */
	actions: {
		position: "absolute",
		right: ACTIONS_RIGHT,
		bottom: ACTIONS_BOTTOM,
		width: ACTIONS_WIDTH,
		alignItems: "center",
		gap: ACTION_GAP,
		zIndex: 3,
	},
	action: { width: ACTIONS_WIDTH, alignItems: "center", gap: ACTION_LABEL_GAP },
	/** Out of the way while the page after the film is up. */
	gone: { display: "none" },
	actionDisc: {
		width: ACTION_DISC,
		height: ACTION_DISC,
		borderRadius: ACTION_DISC / 2,
		alignItems: "center",
		justifyContent: "center",
	},
	/** Explore and the deck: the white things on the card. */
	actionDiscWhite: { backgroundColor: "rgba(255,255,255,0.92)" },
	/** On the white page after the film a white disc is not there (phase686). */
	actionDiscGreen: { backgroundColor: colors.cta },
	actionLabelInk: { color: colors.ink, textShadowColor: "transparent" },
	actionLabel: {
		fontSize: 11.5,
		lineHeight: ACTION_LABEL_LINE,
		fontWeight: "600",
		color: "#FFFFFF",
		textShadowColor: "rgba(0,0,0,0.6)",
		textShadowOffset: { width: 0, height: 1 },
		textShadowRadius: 3,
	},

	/**
	 * The bar's TOUCH band. Transparent and ~28pt tall around a 3pt bar: a 3pt
	 * target is roughly a tenth of the 44pt Apple asks for, and the bar is now
	 * draggable, so the hit area has to be real even though the art is a
	 * hairline. `justifyContent: flex-end` keeps the bar itself pinned to the
	 * bottom of the band, where it was before the band existed.
	 */
	/**
	 * The photo credit (phase1067): under the progress bar, which stands 12 up,
	 * its right end on the bar's — the card's rounded corner would cut a
	 * credit set closer to it.
	 */
	frameCredit: { right: 24, bottom: 1 },
	progressHit: {
		position: "absolute",
		left: 24,
		right: 24,
		bottom: 0,
		paddingBottom: 12,
		paddingTop: 13,
		justifyContent: "flex-end",
		zIndex: 3,
	},
	/**
	 * The progress row — INSET from the card's edges, not flush with them
	 * (owner 2026-08-22: the flush 2pt hairline was "ugly and not easy to
	 * find"). Sitting on the same 24pt gutter as the name reads as part of the
	 * card's information rather than as a scrollbar stuck to its frame, and it
	 * no longer has its ends clipped by the corner radius.
	 */
	progressRow: {
		height: PROGRESS_H,
		flexDirection: "row",
		alignItems: "center",
		gap: DASH_GAP,
	},
	/**
	 * The dragged-to place, floating above the bar. Left-anchored rather than
	 * tracking the finger: a label that slides under the thumb is a label the
	 * thumb covers, and it would collide with the card's edges at both ends.
	 */
	scrubLabel: {
		position: "absolute",
		left: 0,
		bottom: 22,
		maxWidth: "100%",
		paddingHorizontal: 9,
		paddingVertical: 5,
		borderRadius: 8,
		// The COMMUNITY badge's fill. `_render_label_png` in the render worker
		// works through why a card's chrome over photography is opaque white
		// rather than translucent: at 92% it reads the same over a blown-out sky
		// and over dark pines, so nothing flickers as the footage cuts.
		backgroundColor: "rgba(255,255,255,0.92)",
	},
	scrubLabelText: {
		...redlineText.listingCard.tag,
		fontSize: 12,
		color: "#181B18",
	},
	/**
	 * One dash, or the whole bar of a film with no cut. `flexGrow` is set per
	 * dash from its share of the film; `flexBasis: 0` so that share is the ONLY
	 * thing deciding its width, and `overflow: hidden` so the fill inside is
	 * clipped to the rounded end.
	 */
	dashTrack: {
		flexGrow: 1,
		flexBasis: 0,
		height: PROGRESS_H,
		borderRadius: PROGRESS_H / 2,
		backgroundColor: "rgba(255,255,255,0.28)",
		overflow: "hidden",
	},
	dashFill: {
		height: PROGRESS_H,
		borderRadius: PROGRESS_H / 2,
		backgroundColor: "#FFFFFF",
	},

	// ─── Pin art (see `PinIcon`) ──────────────────────────────────────────
	pinBox: { width: PIN_SIZE, height: PIN_SIZE },
	pinHead: {
		position: "absolute",
		left: (PIN_SIZE - PIN_HEAD) / 2,
		top: 0,
		width: PIN_HEAD,
		height: PIN_HEAD,
		borderRadius: PIN_HEAD / 2,
		backgroundColor: PIN_INK,
	},
	/** Rotated square under the head; the head is drawn over its top half. */
	pinTail: {
		position: "absolute",
		left: (PIN_SIZE - PIN_TAIL) / 2,
		top: PIN_SIZE - PIN_TAIL,
		width: PIN_TAIL,
		height: PIN_TAIL,
		backgroundColor: PIN_INK,
		transform: [{ rotate: "45deg" }],
	},
	/** The hole. Opaque ink, not transparent: the pill behind it is glass. */
	pinHole: {
		position: "absolute",
		left: (PIN_SIZE - PIN_HEAD * 0.36) / 2,
		top: (PIN_HEAD - PIN_HEAD * 0.36) / 2,
		width: PIN_HEAD * 0.36,
		height: PIN_HEAD * 0.36,
		borderRadius: (PIN_HEAD * 0.36) / 2,
		backgroundColor: redline.ink,
	},

	bookmarkBox: { width: BOOKMARK_SIZE, height: BOOKMARK_SIZE },
	bookmarkFill: {
		position: "absolute",
		left: BM_LEFT + OUTLINE_STROKE,
		top: BM_TOP + OUTLINE_STROKE,
		width: BM_WIDTH - OUTLINE_STROKE * 2,
		height: BM_NOTCH - BM_TOP - OUTLINE_STROKE,
		backgroundColor: BOOKMARK_INK,
	},
	bookmarkTop: {
		position: "absolute",
		left: BM_LEFT,
		top: BM_TOP,
		width: BM_WIDTH,
		height: OUTLINE_STROKE,
		borderRadius: OUTLINE_STROKE / 2,
		backgroundColor: BOOKMARK_INK,
	},
	bookmarkSide: {
		position: "absolute",
		top: BM_TOP,
		width: OUTLINE_STROKE,
		height: BM_BOTTOM - BM_TOP,
		borderRadius: OUTLINE_STROKE / 2,
		backgroundColor: BOOKMARK_INK,
	},
	bookmarkSideLeft: { left: BM_LEFT },
	bookmarkSideRight: { left: BM_LEFT + BM_WIDTH - OUTLINE_STROKE },
	bookmarkDiag: {
		position: "absolute",
		top: (BM_BOTTOM + BM_NOTCH) / 2 - OUTLINE_STROKE / 2,
		width: BM_DIAG,
		height: OUTLINE_STROKE,
		borderRadius: OUTLINE_STROKE / 2,
		backgroundColor: BOOKMARK_INK,
	},
	bookmarkDiagLeft: {
		left: BM_LEFT + BM_RUN / 2 - BM_DIAG / 2,
		transform: [{ rotate: `${-BM_ANGLE}deg` }],
	},
	bookmarkDiagRight: {
		left: BM_LEFT + BM_WIDTH - BM_RUN / 2 - BM_DIAG / 2,
		transform: [{ rotate: `${BM_ANGLE}deg` }],
	},
});
