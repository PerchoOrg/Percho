import { FMLS_DMCA_URL } from "@percho/shared/fmls";
/**
 * The discovery feed (spec-v3 `01-feed.md`) — the app's only main consumption
 * surface, and deliberately THIN.
 *
 * Every decision this screen appears to make is made somewhere pure and tested:
 * what to show is `generateFeed`, what a verdict means is `applySwipe`, whether the
 * funnel advances is `evaluateStageAdvance`, what a gesture may do is
 * `cardBehavior(card).capability`, what a card says is `content.ts`. What is left
 * here is wiring: fetch → compose → render → dispatch. Nothing below picks a
 * threshold, authors a string a card shows, or computes a statistic.
 *
 * A swipe turns the page and decides nothing (phase414; owner, 2026-11-27:
 * 「滑走不一定不喜欢」). The verdict is one control in the card's corner: the
 * heart — a like, and the save it always was (`recordVerdict`). A
 * thumbs-down beside it hid a card for good from phase414 until phase1084
 * (owner, 2026-12-20: 「不喜欢的按钮需要嘛 感觉很少会不喜欢」); a place's
 * Explore page still has one.
 *
 * The §1.1 red line is satisfied structurally, not by null checks: the gesture
 * layer never sees a card kind at all (capability is data resolved before the
 * gesture is built), and each face is a component over a NARROWED card type, so a
 * faceless kind has no back-face component that could mis-render.
 *
 * `Explore →` on a LISTING card is now wired (task-2): it pushes
 * `/listing/[id]`, and a data-face row pushes the same route with `?focus=<key>`.
 * `Explore →` on a COMMUNITY card is still unwired — that target is task-3, and
 * `CardFoot` renders the button only when given a handler, so omitting it leaves
 * no dead affordance rather than fake navigation (the call PLAN B11 made for
 * `See on map →`).
 */
import {
	useCallback,
	useEffect,
	useMemo,
	useRef,
	useState,
	useSyncExternalStore,
} from "react";
import {
	Image,
	Pressable,
	StyleSheet,
	View,
	useWindowDimensions,
} from "react-native";
import { Text } from "../../components/Text";
import { Alert } from "../../lib/lang/alert";

import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import Animated, {
	useAnimatedStyle,
	useSharedValue,
} from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { BottomSheet } from "../../components/BottomSheet";
import { HINT_HEIGHT } from "../../components/Hint";
import {
	type CardRenderArgs,
	type DeckFollow,
	type PagerHandle,
	SwipeStack,
} from "../../components/SwipeStack";
import { TabBar } from "../../components/TabBar";
import { AreaFace } from "../../components/cards/AreaFace";
import { CardPage } from "../../components/cards/CardPage";
import { CommunityFace } from "../../components/cards/CommunityFace";
import { HomePhotoFace } from "../../components/cards/HomePhotoFace";
import { OptionsFace } from "../../components/cards/OptionsFace";
import {
	QuestionFace,
	type QuestionTap,
} from "../../components/cards/QuestionFace";
import {
	DOOR_OPEN_MS,
	type DoorOpening,
	TradeoffFace,
} from "../../components/cards/TradeoffFace";
import {
	ASK_TOUR_TAP_TARGET,
	EXPLORE_TAP_TARGET,
	FMLS_DMCA_TAP_TARGET,
	MAKE_TOUR_TAP_TARGET,
	SAVE_TAP_TARGET,
} from "../../components/cards/tap-targets";
import { CardSkeleton } from "../../components/feed/CardSkeleton";
import { ExhaustedCard } from "../../components/feed/ExhaustedCard";
import { FollowingBlock } from "../../components/feed/FollowingBlock";
import { OfflineBar } from "../../components/feed/OfflineBar";
import { PlaceBlock } from "../../components/feed/PlaceBlock";
import {
	type PickTopic,
	PicksSheet,
} from "../../components/feed/QuestionSheets";
import { SwipeHint } from "../../components/feed/SwipeHint";
import { useBarTabs } from "../../hooks/use-bar-tabs";
import { useBuried } from "../../hooks/use-buried";
import { useCardDrawer } from "../../hooks/use-card-drawer";
import { useCfScores } from "../../hooks/use-cf-scores";
import {
	askPlaceCard,
	primePlacePool,
	useFeedPool,
} from "../../hooks/use-feed-pool";
import { useIsAgent } from "../../hooks/use-is-agent";
import { useTestHomes } from "../../hooks/use-test-homes";
import { askPlace, contactAgent } from "../../lib/agent/contact";
import { useBackKey } from "../../lib/back-key";
import { BATCH, alsoLike, batchOf } from "../../lib/community/also-like";
import { cardBehavior } from "../../lib/feed/behavior";
import { PAGE_IN_CARD, cardPlace } from "../../lib/feed/card-page";
import type {
	FeedCardV3,
	ListingCardV3,
	TradeoffCardV3,
} from "../../lib/feed/card-types";
import { aroundRouteParams, cityFilmCard } from "../../lib/feed/city-film-card";
import { TRADEOFFS } from "../../lib/feed/content";
import { deckKeys } from "../../lib/feed/deck-key";
import { buildSamplerDeck, samplerEnabled } from "../../lib/feed/dev-sampler";
import { buildGestureEvent, buildSwipeEvent } from "../../lib/feed/events";
import { cardPoster, cardStills } from "../../lib/feed/first-poster";
import {
	type FeedPool,
	RERANK_HOLD,
	generateFeed,
	recomposeTail,
} from "../../lib/feed/generate-feed";
import { hiddenSinceOpen, withoutHidden } from "../../lib/feed/hidden";
import { homeFilmCard } from "../../lib/feed/home-film-card";
import { isMetroArea } from "../../lib/feed/metro-area";
import { isAskedOf } from "../../lib/feed/opening";
import {
	blockNamesCard,
	deckNamed,
	homeSpecCells,
	placeBlockModel,
} from "../../lib/feed/place-block";
import {
	type AreaFocus,
	type DeckFocus,
	type PlaceFocus,
	type SwipeHistory,
	focusDeck,
	narrowPool,
	narrowedPlace,
	placeHeader,
	placeLinkAccessibilityLabel,
	placeLinkLabel,
	placeList,
	placeParams,
	placeWithin,
	withoutSwipedAway,
} from "../../lib/feed/place-deck";
import { scoreContext, scoreSheet } from "../../lib/feed/place-score";
import { rankedBody } from "../../lib/feed/ranked-request";
import { FIRST_PAGE_SIZE, PREFETCH_DISTANCE } from "../../lib/feed/ratios";
import { readAheadUrls } from "../../lib/feed/read-ahead";
import { refreshDeckMedia } from "../../lib/feed/refresh-media";
import { preferScope } from "../../lib/feed/scope";
import {
	type SearchSignals,
	settledBySearch,
} from "../../lib/feed/search-signals";
import {
	INTEREST_WEIGHTS,
	type InterestKind,
	type SignalState,
	type TradeoffAnswer,
} from "../../lib/feed/signals";
import {
	BACK_HINT_MS,
	SWIPE_HINTS,
	type SwipeHintKind,
	swipeHintOwed,
} from "../../lib/feed/swipe-hint";
import { placePool, poolAround } from "../../lib/feed/test-homes";
import type { PageStep } from "../../lib/gesture/page-layer";
import {
	AGENT_TAP_TARGET,
	AROUND_CITY_TAP_TARGET,
	AROUND_MAP_TAP_TARGET,
	AROUND_OPEN_TAP_TARGET,
	AROUND_PAGE_TAP_TARGET,
	AROUND_PHOTOS_TAP_TARGET,
	AROUND_REGION_TAP_TARGET,
	AROUND_REPLAY_TAP_TARGET,
	CARD_TAP_TARGET,
	DECK_TAP_TARGET,
	DOOR_LEFT_TAP_TARGET,
	DOOR_RIGHT_TAP_TARGET,
	DRAWER_TAP_TARGET,
	QUESTION_LINK_TAP_TARGET,
	QUESTION_SKIP_TAP_TARGET,
	QUESTION_UNDO_TAP_TARGET,
	SHARE_TAP_TARGET,
	SOUND_TAP_TARGET,
	aroundPlaceId,
	optionTapIndex,
	placeTapIndex,
} from "../../lib/gesture/tap-slot";
import { haptics } from "../../lib/haptics";
import { launchDone } from "../../lib/launch-ready";
import {
	LISTINGS_IN_APP,
	RANKED_HOMES,
	RANKED_HOMES_FIXTURE,
} from "../../lib/listings-in-app";
import { prefetchJson } from "../../lib/net/json-cache";
import { openLink } from "../../lib/open-link";
import { basicCityOf, openBasicCommunities } from "../../lib/place/basic-deck";
import { openPlace as openPlaceCard } from "../../lib/place/open-card";
import { askForTour, cardTour, makeTour } from "../../lib/place/tour-ask";
import { backOrFeed } from "../../lib/share/back-or-feed";
import {
	type SharedRef,
	putOnTop,
	shareTargetForCard,
	sharedCardInPool,
	unconsumedShare,
} from "../../lib/share/share-link";
import { openShareSheet } from "../../lib/share/share-sheet";
import { releaseSplash } from "../../lib/splash-gate";
import { markFeedReady } from "../../lib/usage/timing";
import { useAroundStore } from "../../state/around";
import { useEventQueue } from "../../state/event-queue";
import { useFeedSession } from "../../state/feed-session";
import { useFinderStore } from "../../state/finder";
import { useFunnelStore } from "../../state/funnel";
import { usePriorityStore } from "../../state/priorities";
import { startAgent } from "../../state/role-ask";
import { useSavedStore } from "../../state/saved";
import { useSearchHistory } from "../../state/search-history";
import { useSoundStore } from "../../state/sound";
import { useTutorialStore } from "../../state/tutorial";
import {
	BAND_FOOT,
	BLOCK_GAP,
	CARD_FOOT,
	CARD_GAP,
	GUTTER,
	ROOM_ABOVE,
	ROOM_BELOW,
	feedPage,
	homesDeckPage,
} from "../../theme/feed-page";
import { colors } from "../../theme/tokens";
import { textStyles } from "../../theme/typography";

/**
 * CardContainer insets (2026-08-13 redesign). The card now fills ALL of the
 * feed's available height (`flex: 1` inside the stack), so this padding is the
 * card's only margin — the old centered box with ~50pt of dead space top and
 * bottom is gone.
 *
 * 2026-08-13 owner revision: the media should read as an embedded WHITE card,
 * so the container's horizontal padding grows to 16 (was 12) — the paper
 * background shows around the card and the media box (which has its own
 * margin from the white text block) reads inset.
 *
 * 2026-08-14 owner revision: the card should not read as full-bleed at all —
 * horizontal 24 (was 16) so a clear band of paper shows down BOTH sides, and
 * top 12 (was 8) to seat it under the header row. This is the card
 * FRAME's inset — the frame, not the media; since 2026-08-18 every face is
 * full-bleed inside it.
 *
 * 2026-08-14 polish pass: horizontal 24 → 30 — the owner wanted the card ~6%
 * narrower with more paper on each side. `stackWrap` is `alignItems: center`,
 * so widening its padding narrows the card symmetrically; top/bottom are
 * unchanged.
 *
 * 2026-08-16 (Tia): 30 → 46 — the cards were too wide to read as swipeable,
 * so the next card's edge never showed. The wider band makes the card
 * visibly narrower than the screen and the next card peeks beside it (the
 * constant itself is defined above the doc block; `GUTTER` above matches).
 *
 * 2026-08-23: 37 → 16 (owner — buyers reported the cards read small with too
 * much spare paper around them). The card was 44% of the screen's area; it is
 * now 56–59% on every iPhone from the 13 mini up.
 *
 * The 2026-08-16 rationale above is retained for history but no longer
 * describes the stack: `PEEK_PT` went to 0 on 2026-08-19 and the behind card
 * rests at `STACK_RESTING` scale 0.94 — SMALLER than the top card — so nothing
 * peeks beside it at any gutter width. What the band still buys is the
 * swipeable read (a card that touches both screen edges is a page, not a
 * card), and 16 keeps a visible band for that.
 *
 * The ceiling on this is the VIDEO, not the layout: both tour canvases are
 * 1080x1576, so on a 3x screen a card wider than 360pt is upsampling its own
 * source. 16 puts the common phones at exactly 1.00 and the Max phones at
 * ~1.13, which their 2.7-4.5 Mbps top rendition absorbs without a visible
 * change. Going wider than this needs a bigger canvas first.
 *
 * 2026-09-06 (phase182): `top` 24 → 16, equal to `bottom`. The community strip
 * is gone (owner: it made the page 「not well organized and immersive」), so
 * these are FLOORS on either side of the card, and the card is drawn at the
 * tour's aspect (「Don't cut film」) with whatever the page has spare shared
 * out by `SwipeStack`'s `restTop`.
 *
 * 2026-09-07: `top` 16 → 12 (owner: 「the empty space between card and header
 * is too big」). The 16 came from the handoff, where it sat under an uppercase
 * type row; that row is gone, so the title's own line is what the card now
 * hangs from and it wants to be closer. The floors are no longer symmetric on
 * purpose — see `restTop`, which pairs with this.
 *
 * 2026-11-23: unchanged by the place block. phase378 put the block UNDER the
 * card and moved the card to the top of the screen at an 8pt gutter; the
 * owner then picked the block ABOVE the card instead ("numbers above the
 * card", `/demos/feed-above-card-v1` option 1), at the header's own 86pt, so
 * these are what they were and the card sits where it always has.
 *
 * 2026-11-24 (phase380): "card下方空隙多了 整体向下或者增大上面的文字". The
 * card stopped floating in a stage: it hangs `CARD_FOOT` (12) above the tab
 * bar at an 8pt `GUTTER`, the place block sits `BLOCK_GAP` above it, and the
 * screen's leftover goes above the block. The numbers live in
 * `theme/feed-page.ts`, which `theme/card-aspect.test.ts` runs per device.
 */

/**
 * The card frame height is NOT decided here any more (owner, 2026-08-17: one
 * frame height for every kind). It is `theme/card-frame.ts`'s
 * `CARD_FRAME_RATIO`, applied by `SwipeStack` to every card it mounts.
 *
 * What this replaced: three competing heights — listing 0.95, trade-off 0.62,
 * and area/community at `width × 1.2` — which meant an alternating deck
 * cross-faded the frame height on every commit and the page visibly jumped.
 */

/** How many of a deck's first stills are fetched before it is opened. */
const DECK_STILLS_AHEAD = 2;

/** Where an open card stops growing: this far under the status bar. */
const DRAWER_TOP = 8;

/**
 * Whether the deck deals homes: the build with listings, or a development
 * bundle trying the ranked path against synthetic homes (`RANKED_HOMES`).
 *
 * Nor is the films deck handed the filmed homes (`homes`, phase759: a home
 * one card in six to someone who said "Buying a home"). Owner, 2026-12-13:
 * 「主feed里暂时不放房源」 — phase1028 took `LISTINGS_IN_APP = false` to mean
 * that, but this path never read it, and a buyer kept being dealt homes
 * (phase1072). A place's own page still deals its homes.
 */
const DEAL_HOMES = LISTINGS_IN_APP || RANKED_HOMES;

/** After a signal, how long to wait for the next before asking for fresh homes. */
const RANKED_REFRESH_MS = 400;

/** Left sooner than this, a card was not looked at (`applySkip`). */
const QUICK_SKIP_MS = 2000;

/** How long an answered question stays up, its door open, before the page turns. */
const ANSWERED_HOLD_MS = 850;

/**
 * How many cards past the one in front an opening question's answer leaves as
 * they are: one — the first film, which has been loading behind the question
 * since the deck opened (phase847; owner, 2026-12-09, 「e」). From phase759 it
 * was none, so that film too would fit the answer; but it was swapped for one
 * that then started cold, and a first-time buyer's first film was the slowest
 * of all. What comes after it still follows the answer — "just looking" takes
 * the budget at the next question slot away, "buying" puts the places that
 * fit first.
 */
const OPENING_HOLD = 1;

/**
 * The same for a question card in the owner's look (phase979): none, so the
 * card after it is the first to follow the answer — the budget after why,
 * or a film (phase1083: two questions before the first film, the trade-offs
 * between the films).
 */
const QUESTION_HOLD = 0;

/**
 * How long an answered question shows its tick before the page turns by itself
 * (phase989; owner, 2026-12-12: 「选择之后自动滑下一个」), counted from the tap.
 */
const QUESTION_ADVANCE_MS = 650;

/** How long an answer shows as tapped before it is recorded (phase752's reason). */
const QUESTION_MARK_MS = 180;

/**
 * Where the foot of the swipe's line stands on the film, as a share of the
 * card's height: just over the figures a city's and a metro area's film prints,
 * which begin at about 54% (`FIGURE_BOTTOM` in `render-worker/callouts.py`).
 */
const SWIPE_HINT_FOOT_AT = 0.53;

/** The answer given to a question card, by index (a door question: 0 left, 1 right). */
function answerIndex(
	card: TradeoffCardV3,
	answers: readonly TradeoffAnswer[] | undefined,
): number | null {
	const a = answers?.find((x) => x.cardId === card.id);
	if (a === undefined) return null;
	if (card.options !== undefined) {
		const i = card.options.findIndex((o) => o.id === a.option);
		return i < 0 ? null : i;
	}
	return a.chose === "right" ? 1 : 0;
}

/**
 * The question cards in the owner's look, for My picks: the opening's first.
 * Each person sees only their own (`isAskedOf`, phase1081): a renter no budget.
 */
const PICK_CARDS = TRADEOFFS.filter(
	(t) => t.look !== undefined && !t.retired,
).sort((a, b) => (a.first ?? 99) - (b.first ?? 99));

/** What the Search tab holds now, for the deal (`search-signals.ts`). */
function searchNow(): SearchSignals {
	const finder = useFinderStore.getState();
	return {
		filters: finder.filters,
		kind: finder.kind,
		queries: useSearchHistory.getState().queries,
	};
}

/** Where each tab of a place's own bar goes. */
const TAB_HREF = {
	feed: "/(tabs)/feed",
	search: "/(tabs)/search",
	saved: "/(tabs)/saved",
	messages: "/(tabs)/messages",
	agent: "/(tabs)/agent",
	you: "/(tabs)/you",
} as const;

/** Off a place's page — and any page under it — to a tab. */
function leaveToTab(key: string): void {
	const href = TAB_HREF[key as keyof typeof TAB_HREF];
	if (href === undefined) return;
	if (router.canDismiss()) router.dismissAll();
	router.navigate(href);
}

/**
 * Onto a place's own deck (`app/place.tsx`), handing it the place's part of
 * `pool` so it opens on its first card rather than on a skeleton.
 */
function openPlace(place: PlaceFocus | AreaFocus, pool: FeedPool): void {
	// A metro area's cities are cut from the whole pool, which its page reads.
	if (place.kind !== "area") primePlacePool(place, narrowPool(pool, place));
	router.push({ pathname: "/place", params: placeParams(place) });
}

/** What a place's deck needs to know of the buyer's swipes, read now. */
function swipeHistory(): SwipeHistory {
	const s = useFeedSession.getState();
	return {
		seenIds: new Set(s.seenIds),
		passedIds: new Set(s.signals.passedCommunityIds),
	};
}

/**
 * @param focus one place's own deck (phase404.3, `app/place.tsx`): the same
 * screen over a pool the server narrowed to that place — its cards in order,
 * a back bar, an end. Absent, this is the feed tab.
 */
export default function FeedScreen({ focus }: { focus?: DeckFocus } = {}) {
	/**
	 * The one place the page is of — none on the main feed, and none for a
	 * `list` (phase742), a search's result cut from the whole pool by id, or
	 * for a metro area's cities (phase1470), cut from it by their slugs.
	 */
	const place = narrowedPlace(focus);
	const { width } = useWindowDimensions();
	const inPlace = focus !== undefined;
	const buried = useBuried(inPlace);
	/** The bar a place's page draws under itself: a buyer's, or an agent's. */
	const barTabs = useBarTabs();
	/** The tab a list is on; an agent's bar has people on its Agent tab. */
	const listTab = (id: string) => {
		const { tab } = placeList(id);
		return barTabs.tabs.some((t) => t.key === tab) ? tab : "agent";
	};

	const stage = useFunnelStore((s) => s.stage);
	const stageHydrated = useFunnelStore((s) => s.hydrated);

	const signals = useFeedSession((s) => s.signals);
	const sessionN = useFeedSession((s) => s.sessionN);
	const sessionHydrated = useFeedSession((s) => s.hydrated);
	const recordSwipe = useFeedSession((s) => s.recordSwipe);
	const recordOption = useFeedSession((s) => s.recordOption);
	const removeAnswer = useFeedSession((s) => s.removeAnswer);
	const recordView = useFeedSession((s) => s.recordView);
	const recordShown = useFeedSession((s) => s.recordShown);
	const hideForGood = useFeedSession((s) => s.hide);
	const recordInterest = useFeedSession((s) => s.recordInterest);
	const recordSkip = useFeedSession((s) => s.recordSkip);
	const recordQuestionSkip = useFeedSession((s) => s.recordQuestionSkip);
	const bringBack = useFeedSession((s) => s.bringBack);
	const beginSession = useFeedSession((s) => s.beginSession);

	/**
	 * The buyer's picked scope still SOFT-ORDERS the pool (`preferScope`), but
	 * it can no longer be picked here: the sheet moved to the Search/map tab
	 * (owner, 2026-09-09). Read, never written, on this screen.
	 */
	const scope = useFeedSession((s) => s.signals.scope);

	const toggleSound = useSoundStore((s) => s.toggle);

	const enqueue = useEventQueue((s) => s.enqueue);
	const takeSeq = useEventQueue((s) => s.takeSeq);
	const drain = useEventQueue((s) => s.drain);

	// Saved state — the card heart toggles it; nothing else reads it yet
	// (the Saved tab is still the task-5 placeholder).
	const toggleSaved = useSavedStore((s) => s.toggle);
	// What a new phone is told (`SwipeHint`): owed until the first swipe on, and
	// then the way back until that is told or done.
	const tutorialHydrated = useTutorialStore((s) => s.hydrated);
	const tutorialDone = useTutorialStore((s) => s.stepsDone);
	const finishTutorial = useTutorialStore((s) => s.finish);
	const backDone = useTutorialStore((s) => s.backDone);
	const finishBack = useTutorialStore((s) => s.finishBack);
	const [hintUp, setHintUp] = useState<SwipeHintKind | null>(null);

	// BOTH stores must be read back before a deck is built, or the first render
	// composes a stage-0 deck for a returning stage-3 buyer (§1.7).
	const hydrated = stageHydrated && sessionHydrated;

	const [activeIndex, setActiveIndex] = useState(0);
	const [deck, setDeck] = useState<readonly FeedCardV3[]>([]);

	/**
	 * Whether this screen is the one in front. Explore pages are PUSHED over
	 * the feed, so the deck stays mounted underneath — and its top card kept
	 * playing audio under the explore page's own film (owner, 2026-08-25: "the
	 * card music does not stop and overlaps with the explore page one"). The
	 * faces get `suspended` while something covers us; that pauses without
	 * rewinding, so coming back resumes the card where it was.
	 */
	const [tabFocused, setFocused] = useState(true);
	const activeIndexRef = useRef(0);
	/** How much had been swiped when something covered this deck. */
	const swipedWhenCovered = useRef<number | null>(null);
	/** What was already hidden when a list was opened: it stays (`hiddenSinceOpen`). */
	const [hiddenAtOpen] = useState<ReadonlySet<string>>(
		() =>
			new Set(
				focus?.kind === "list" ? useFeedSession.getState().hiddenIds : [],
			),
	);
	/**
	 * The first film waits for the launch animation to start leaving
	 * (`lib/launch-ready.ts`) — otherwise it plays, with its narration, under
	 * the drawing and is two seconds in when the buyer first sees it.
	 */
	const launched = useSyncExternalStore(launchDone.subscribe, launchDone.get);
	const focused = tabFocused && launched;
	useFocusEffect(
		useCallback(() => {
			setFocused(true);
			// Back from a place's page: what was swiped there leaves this deck.
			const before = swipedWhenCovered.current;
			swipedWhenCovered.current = null;
			if (before !== null) {
				const away = new Set(
					useFeedSession.getState().swipedThisRun.slice(before),
				);
				const at = activeIndexRef.current;
				setDeck((d) => withoutSwipedAway(d, at, away));
			}
			// Back from anywhere a place can be hidden — its Explore page, the
			// You tab: a card hidden there leaves this deck, the one in front
			// included, and the cursor comes back by those that sat before it.
			const hidden = hiddenSinceOpen(
				useFeedSession.getState().hiddenIds,
				hiddenAtOpen,
			);
			if (deckRef.current.some((c) => hidden.has(c.id))) {
				const at = activeIndexRef.current;
				const before = deckRef.current
					.slice(0, at)
					.filter((c) => hidden.has(c.id)).length;
				setDeck((d) => d.filter((c) => !hidden.has(c.id)));
				setActiveIndex(at - before);
			}
			return () => {
				swipedWhenCovered.current =
					useFeedSession.getState().swipedThisRun.length;
				setFocused(false);
			};
		}, [hiddenAtOpen]),
	);

	/**
	 * The buyer paused the top card with a bare tap (owner, 2026-08-25: "when
	 * tapping on the card, we should pause and resume"). Belongs to one
	 * viewing: the next card always starts playing, so it resets with the
	 * cursor rather than in the swipe handler — the deck also recomposes
	 * `activeIndex` to 0 on its own (§ the 2026-08-23 entry), and that must
	 * not inherit a pause either.
	 */
	const [paused, setPaused] = useState(false);
	/**
	 * A home card's "more" (phase543): the sheet behind the three dots over
	 * it — its map, its share, its community. `openMap` is absent for a home
	 * with nowhere on the map to go.
	 */
	const [more, setMore] = useState<{
		card: ListingCardV3;
		openMap?: () => void;
	} | null>(null);
	/**
	 * When the card in front came to the front. A verdict's weight is how long
	 * the buyer had been looking at it (`swipeWeight`).
	 */
	const shownAt = useRef(Date.now());
	// biome-ignore lint/correctness/useExhaustiveDependencies: activeIndex is the trigger, not a read
	useEffect(() => {
		setPaused(false);
		shownAt.current = Date.now();
	}, [activeIndex]);

	const [engineExhausted, setEngineExhausted] = useState(false);
	/**
	 * The `poolReady` the deck on screen was composed from. The first pool
	 * response and `loading: false` land in one render, and the compose effect
	 * only runs after it — so for a frame the deck was still the empty one built
	 * from `EMPTY_POOL`, whose `exhausted` is true, and the terminal card flashed
	 * before the first real card (owner, 2026-11-23).
	 */
	const [composedPoolReady, setComposedPoolReady] = useState(false);
	const rotate = useRef(0);

	/**
	 * The funnel's city scope, derived from real geo signal — the server's stage-3
	 * preview join key. A default city list here would show a buyer previews in a
	 * place they never expressed interest in.
	 */
	const cities = useMemo(
		() =>
			signals.geo
				.filter((g) => g.level === "city" && g.right > g.left)
				.sort((a, b) => b.right - a.right)
				.map((g) => g.unitId),
		[signals.geo],
	);

	/**
	 * The ids the deck holds, for the ranked request's `seen` — kept in a ref
	 * so the request built later carries the deck as it is then.
	 */
	const deckIds = useRef<readonly string[]>([]);
	/** The next ranked page's body: the buyer as they are when it is sent. */
	const rankedRequest = useCallback(() => {
		const s = useFeedSession.getState();
		return rankedBody({
			stage,
			signals: s.signals,
			priorities: usePriorityStore.getState().weights,
			seen: [...s.seenIds, ...deckIds.current],
			hidden: s.hiddenIds,
			limit: FIRST_PAGE_SIZE,
			synthetic: RANKED_HOMES_FIXTURE,
		});
	}, [stage]);

	const { pool, loading, offline, exhausted, fetchMore, refreshRanked } =
		useFeedPool({
			stage,
			cities,
			likedCommunityIds: signals.likedCommunityIds,
			enabled: hydrated,
			focus: place,
			...(RANKED_HOMES ? { ranked: rankedRequest } : {}),
		});

	// A place's page is the same visit to the app, not another one.
	useEffect(() => {
		if (hydrated && !inPlace) beginSession();
	}, [hydrated, inPlace, beginSession]);

	// §1.9: drain the telemetry queue once the network is back.
	useEffect(() => {
		if (!offline && hydrated) void drain();
	}, [offline, hydrated, drain]);

	/**
	 * Build the deck ONCE per semantic boundary, and only ever APPEND after that.
	 *
	 * `poolRef` rather than a `pool` dep is the whole point. `useFeedPool`
	 * accumulates pages, so every successful prefetch produces a new `pool`
	 * object — and this effect used to depend on it, which rebuilt the entire deck
	 * and reset `activeIndex` to 0 mid-session. On device that read as two
	 * separate bugs: the buyer would half-swipe, see the next card peek out, and a
	 * second later (the prefetch round-trip) watch it be replaced by a different
	 * card; and the reset frame flashed the swipe labels at full opacity, because
	 * the labels remounted on a new top card while `tx` still held the offset from
	 * the gesture that had just finished.
	 *
	 * A new pool must never move the buyer. It only makes MORE cards composable,
	 * which `appendPage` picks up on the next prefetch — so the fix is that the
	 * pool is read, never depended on.
	 *
	 * Signals and seenIds are likewise read imperatively at composition time:
	 * declaring them would rebuild the deck after every swipe.
	 */
	/**
	 * The pool the composer sees, with the buyer's explicit scope applied
	 * (phase140). `preferScope` REORDERS — the scoped city's content leads and
	 * nothing is dropped, per §1.3 — and returns the pool by identity when no
	 * scope is set, so a buyer who never opens the sheet pays nothing.
	 */
	/**
	 * Cross-user taste scores for the buyer's likes ("buyers who liked these
	 * also liked"). Attached to the pool the composer reads, so both the next
	 * appended page and the per-swipe tail re-rank see them; a mid-session
	 * arrival never rebuilds the deck, because nothing composes on the pool's
	 * identity.
	 */
	const cfScores = useCfScores(signals.likedListingIds);

	const scopedPool = useMemo(() => {
		const scoped = preferScope(pool, scope?.unitId ?? null);
		return cfScores === undefined ? scoped : { ...scoped, cfScores };
	}, [pool, scope?.unitId, cfScores]);

	/**
	 * What fits on this screen (`theme/feed-page.ts`): the card at the film's
	 * shape, and which of the place block's rows fit above it. From the page's
	 * own measured height, so the offline bar and the tab bar are already
	 * paid for.
	 */
	const [contentHeight, setContentHeight] = useState(0);
	/**
	 * A neighbourhood's own deck holds only its homes, and a home there carries
	 * all its facts on a card grown into the figures row (phase826).
	 */
	const homesDeck = focus?.kind === "community";
	const page = useMemo(() => {
		const fits = feedPage(width, contentHeight);
		return homesDeck ? homesDeckPage(fits, width) : fits;
	}, [width, contentHeight, homesDeck]);
	const cardWidth = page.cardWidth;

	const poolRef = useRef(scopedPool);
	poolRef.current = scopedPool;
	/**
	 * The pool a deck is DEALT from: without the cards the buyer hid
	 * (`lib/feed/hidden.ts`). Read at composition time, like the signals — a
	 * card hidden mid-session must not rebuild the deck it was hidden from.
	 */
	const dealPool = useCallback(
		() => withoutHidden(poolRef.current, useFeedSession.getState().hiddenIds),
		[],
	);

	/**
	 * A development bundle's stand-in homes (`lib/feed/test-homes.ts`); none in
	 * any other, and then every use of it below hands the pool straight
	 * back.
	 */
	const testHomes = useTestHomes();
	const testHomesRef = useRef(testHomes);
	testHomesRef.current = testHomes;
	const isAgent = useIsAgent();
	const isAgentRef = useRef(isAgent);
	isAgentRef.current = isAgent;
	/** The tab a deck opened from this one stays on. */
	const deckTab = focus?.kind === "list" ? placeList(focus.id).tab : "feed";

	/**
	 * DEV-ONLY recompose trigger, and 0 whenever the sampler is off.
	 *
	 * A number rather than the pool object: the pool is a new object identity on
	 * every merge, so depending on it directly would rebuild the deck on every
	 * pagination — the exact bug `poolRef` exists to avoid.
	 */
	const samplerPoolSize = samplerEnabled()
		? pool.listings.length + pool.communities.length + pool.geoUnits.length
		: 0;

	/**
	 * Whether the pool holds anything at all — the compose effect's ONE
	 * pool-shaped dependency (phase120).
	 *
	 * The effect deliberately does not depend on the pool (pagination must
	 * never rebuild a deck mid-session), but that left a bootstrap race: it
	 * fires when `hydrated` flips true, which is always BEFORE the first pool
	 * response lands (`useFeedPool` is `enabled: hydrated`), so it composed an
	 * empty deck from `EMPTY_POOL` — and nothing ever recomposed it. The append
	 * path can't rescue it either (it early-returns on an empty deck). Every
	 * sampler session masked this for weeks, because `samplerPoolSize` IS a
	 * pool-sized dependency; the first sampler-off session (2026-08-23) opened
	 * to a permanently blank feed.
	 *
	 * A boolean, not a count: false → true exactly once per stage, so the
	 * effect re-fires for the bootstrap and never again for a later page.
	 *
	 * A neighbourhood's own deck is its homes and nothing else (phase783), and
	 * it opens on a pool that holds the neighbourhood before its homes are
	 * read — so there, ready means the homes are in. A list brings its own
	 * cards.
	 */
	const poolReady =
		focus?.kind === "list" ||
		(place?.kind === "community"
			? pool.listings.length > 0
			: pool.listings.length + pool.communities.length + pool.geoUnits.length >
				0);

	// biome-ignore lint/correctness/useExhaustiveDependencies: `samplerPoolSize` (DEV-only), `poolReady` and `scope?.unitId` are recompose TRIGGERS, not values this effect reads directly (it reads `poolRef`). Biome sees no read and calls them unnecessary; without `poolReady` the production deck composes once from the still-empty pool and stays blank forever.
	useEffect(() => {
		if (!hydrated) return;
		const s = useFeedSession.getState();
		// A place's own deck is its cards in order — nothing for the composer
		// to ration, and nothing to loop. A list's likewise, seen or not: the
		// buyer chose where in it to start, and pages both ways from there.
		if (focus) {
			setDeck(
				focus.kind === "list"
					? placeList(focus.id).cards
					: focusDeck(
							place
								? placePool(dealPool(), place, testHomesRef.current)
								: dealPool(),
							focus,
							swipeHistory(),
						),
			);
			setComposedPoolReady(poolReady);
			setEngineExhausted(true);
			// A list opens on the one that was tapped.
			setActiveIndex(focus.kind === "list" ? placeList(focus.id).start : 0);
			return;
		}
		/**
		 * DEV SAMPLER (`EXPO_PUBLIC_DEV_SAMPLER=1`): replace the funnel mix with a
		 * flat ~3-per-kind deck, video cards first.
		 *
		 * Off by default and gated on a build-time env var, so it cannot ship
		 * enabled. It bypasses the §1.7 MIX only — every card is still built by the
		 * real constructors from the real pool, and no listing is shown that the
		 * server did not already gate as visible.
		 */
		if (samplerEnabled()) {
			const sampled = buildSamplerDeck({ pool: dealPool(), stage });
			if (sampled.length > 0) {
				rotate.current = 0;
				setDeck(sampled);
				setComposedPoolReady(poolReady);
				setEngineExhausted(false);
				setActiveIndex(0);
				return;
			}
			// Pool not in yet — fall through and let the normal path run, and this
			// effect re-fires when the pool arrives.
		}
		const result = generateFeed({
			stage,
			signals: s.signals,
			pool: dealPool(),
			seenIds: s.seenIds,
			count: FIRST_PAGE_SIZE,
			rotate: 0,
			listings: DEAL_HOMES,
			priorities: usePriorityStore.getState().weights,
			search: searchNow(),
		});
		rotate.current = result.nextRotate;
		setDeck(result.cards);
		setComposedPoolReady(poolReady);

		setEngineExhausted(result.exhausted);
		setActiveIndex(0);
		// `samplerPoolSize` is a DEV-ONLY dependency: the sampler composes straight
		// from the pool, so it must recompose once the pool lands. `poolReady` is
		// the production bootstrap (see its note): one false→true flip per stage,
		// so pagination still never rebuilds the deck mid-session.
		// `scope?.unitId` is a recompose TRIGGER: a new scope reorders the pool,
		// and the deck the buyer is holding was built from the old order. This is
		// the one case where resetting `activeIndex` to 0 is correct — they just
		// asked for a different place.
	}, [
		hydrated,
		stage,
		samplerPoolSize,
		poolReady,
		scope?.unitId,
		focus,
		// A place's page deals its test homes when they arrive. Never the tab:
		// its deck holds no homes until a like queues them.
		inPlace ? testHomes.length : 0,
	]);

	/**
	 * A deck dealt from the page kept on the phone (`lib/feed/pool-cache.ts`)
	 * takes the fresh page's films as it lands — a re-cut's old stream may be
	 * gone (phase844). Nothing moves; the deck comes back by identity when no
	 * film changed, which is every later page.
	 */
	useEffect(() => {
		setDeck((d) => refreshDeckMedia(d, pool));
	}, [pool]);

	/**
	 * §1.7 pagination: append from the pool already held, deduped by the deck.
	 *
	 * Reads the deck through a ref for the same reason as the pool: depending on
	 * `deck` re-created this callback on every append, which re-fired the prefetch
	 * effect below, which appended again — a compose loop that only stopped when
	 * the engine ran dry.
	 */
	const deckRef = useRef(deck);
	deckRef.current = deck;
	deckIds.current = deck.map((c) => c.id);
	activeIndexRef.current = activeIndex;

	// The card in front goes into the You tab's RECENT as it arrives, so the
	// strip holds the films watched and not only the ones given a verdict
	// (phase822; owner: 「刷过的片子没进 Recent」).
	const inFront = deck[activeIndex];
	// biome-ignore lint/correctness/useExhaustiveDependencies: a new card in front is the trigger; the same card in a re-dealt deck is not shown again
	useEffect(() => {
		if (inFront && sessionHydrated) recordShown(inFront, Date.now());
	}, [inFront?.id, sessionHydrated, recordShown]);

	const appendPage = useCallback(() => {
		const s = useFeedSession.getState();
		const current = deckRef.current;
		if (focus) {
			// A list is dealt whole.
			if (focus.kind === "list") return;
			// A later page of the place's pool: whatever is not in the deck yet.
			const have = new Set(current.map((c) => c.id));
			const more = focusDeck(
				place ? placePool(dealPool(), place, testHomesRef.current) : dealPool(),
				focus,
				swipeHistory(),
			).filter((c) => !have.has(c.id));
			if (more.length > 0) setDeck((d) => [...d, ...more]);
			return;
		}
		const result = generateFeed({
			stage,
			signals: s.signals,
			pool: dealPool(),
			seenIds: [...s.seenIds, ...current.map((c) => c.id)],
			count: FIRST_PAGE_SIZE,
			rotate: rotate.current,
			listings: DEAL_HOMES,
			priorities: usePriorityStore.getState().weights,
			search: searchNow(),
		});
		rotate.current = result.nextRotate;
		if (result.cards.length === 0) return;
		setDeck((d) => [...d, ...result.cards]);

		setEngineExhausted(result.exhausted);
	}, [stage, focus, dealPool]);

	/**
	 * A shared link opened the app here (phase337, owner: "跳转到app的explore页面
	 * 不是swipe的页面"): `+native-intent` turns `www.percho.co/watch/c/<slug>`
	 * into `/feed?shared=community:<slug>`. The card goes in FRONT of the deck
	 * the buyer already has, and they swipe on from it into everything else.
	 *
	 * The param is consumed and cleared, so coming back to the tab does not
	 * put the card on top again. The card comes from the pool — the same card
	 * a swipe would reach — so while the pool has not loaded it, more pages
	 * are fetched; if the whole pool is in and it is not there, the server is
	 * asked for it by name (`askPlaceCard`: a film put on show since the app
	 * opened). With no card there either (a community with no film, say), its
	 * page opens instead, so the link never lands on nothing.
	 */
	const { shared } = useLocalSearchParams<{ shared?: string }>();
	const [pendingShare, setPendingShare] = useState<SharedRef | null>(null);
	const consumedShare = useRef<string | null>(null);
	useEffect(() => {
		// Cleared, the link is done with: the same link opened again later in
		// this launch is a new open, and its card goes on top (phase1191). A
		// param left in place after `setParams` stays consumed.
		if (shared === undefined) {
			consumedShare.current = null;
			return;
		}
		const ref = unconsumedShare(shared, consumedShare.current);
		if (!ref || typeof shared !== "string") return;
		consumedShare.current = shared;
		setPendingShare(ref);
		router.setParams({ shared: undefined });
	}, [shared]);
	// Until the shared card is in front the deck shows its skeleton (phase771;
	// owner 2026-12-07, opening a link: 「突然闪出问题卡片然后再显示community
	// card」). The deck's own first card — a question since phase769 — was drawn
	// for the moment between the pool's arrival and `putOnTop`.
	const sharing =
		pendingShare !== null ||
		unconsumedShare(shared, consumedShare.current) !== null;
	// The first card of this launch is on screen (phase1054).
	const dealt = deck.length > 0 && !sharing;
	useEffect(() => {
		if (dealt) markFeedReady();
	}, [dealt]);
	useEffect(() => {
		if (!pendingShare || deck.length === 0) return;
		const card = sharedCardInPool(pool, pendingShare);
		if (card) {
			setPendingShare(null);
			setDeck((d) => putOnTop(d, activeIndex, card));
			return;
		}
		if (!exhausted) {
			fetchMore();
			return;
		}
		let live = true;
		void askPlaceCard(pendingShare).then((asked) => {
			if (!live) return;
			setPendingShare(null);
			if (asked) setDeck((d) => putOnTop(d, activeIndex, asked));
			else router.push(`/${pendingShare.kind}/${pendingShare.slug}`);
		});
		return () => {
			live = false;
		};
	}, [pendingShare, deck.length, pool, exhausted, fetchMore, activeIndex]);

	// The front card's and the next card's Explore pages, and the page after
	// the next card's film, read while the film plays (`readAheadUrls`).
	const front = deck[activeIndex];
	const behind = deck[activeIndex + 1];
	useEffect(() => {
		for (const url of readAheadUrls(front, behind)) prefetchJson(url);
	}, [front, behind]);

	// Prefetch when the active card is 5 from the end (§1.7). Keyed on the
	// DISTANCE to the end rather than on `activeIndex` and `deck.length`
	// separately, so a successful append (which moves both) settles the condition
	// instead of immediately re-satisfying it.
	const remaining = deck.length - activeIndex;
	useEffect(() => {
		if (deck.length === 0) return;
		if (remaining > PREFETCH_DISTANCE) return;
		if (!exhausted) fetchMore();
		appendPage();
	}, [remaining, deck.length, exhausted, fetchMore, appendPage]);

	/**
	 * The place block's one read of the ACTIVE card (phase378).
	 *
	 * `activeIndex` only moves on a COMMITTED swipe, so the place, the figures
	 * and every destination change together and a cancelled swipe changes none
	 * of them. There is no frame in which the incoming card's map target sits
	 * under the outgoing card's place.
	 */
	const topCard = deck[activeIndex];
	// The questions Search has answered: not asked, nor counted (phase786).
	const finderFilters = useFinderStore((s) => s.filters);
	const finderKind = useFinderStore((s) => s.kind);
	const searchSettled = useMemo(
		() =>
			settledBySearch({
				filters: finderFilters,
				kind: finderKind,
				queries: [],
			}),
		[finderFilters, finderKind],
	);
	const block = useMemo(
		() =>
			placeBlockModel({
				card: topCard,
				geoUnits: pool.geoUnits,
				communities: pool.communities,
				answers: signals.answers,
				settled: searchSettled,
			}),
		[topCard, pool.geoUnits, pool.communities, signals.answers, searchSettled],
	);

	/**
	 * Deal the deck's unmounted tail again with the signals something the buyer
	 * just did produced, so the NEXT cards follow it instead of waiting for the
	 * next appended page (`recomposeTail`). It never touches the mounted window
	 * — the card in front, its neighbours and some slack — and deals the tail
	 * on the slots it already had, so the deck-key invariant and the mix both
	 * hold.
	 *
	 * Until phase425 this only reordered what the deck already held, and only
	 * after a verdict; a place the buyer had just shown interest in could sit a
	 * page away.
	 */
	const redealTail = useCallback(
		(fresh: SignalState, hold = RERANK_HOLD) => {
			// Not on a place's own page: its order is the place's. Nor the dev
			// sampler's deck, which the composer did not deal.
			if (inPlace || samplerEnabled()) return;
			const from = activeIndexRef.current + 1 + hold;
			setDeck((d) =>
				recomposeTail(d, from, {
					stage,
					signals: fresh,
					pool: dealPool(),
					seenIds: useFeedSession.getState().seenIds,
					listings: DEAL_HOMES,
					priorities: usePriorityStore.getState().weights,
					search: searchNow(),
					rotateEnd: rotate.current,
				}),
			);
		},
		[inPlace, stage, dealPool],
	);

	/*
	 * Something chosen or typed in Search orders the cards still to come
	 * (phase786; `search-signals.ts`): the tail is dealt again as it changes,
	 * so the deck the buyer comes back to already follows it.
	 */
	const redealRef = useRef(redealTail);
	redealRef.current = redealTail;
	useEffect(() => {
		const again = () => redealRef.current(useFeedSession.getState().signals);
		const offFinder = useFinderStore.subscribe((now, was) => {
			if (now.filters !== was.filters || now.kind !== was.kind) again();
		});
		const offHistory = useSearchHistory.subscribe((now, was) => {
			if (now.queries !== was.queries) again();
		});
		return () => {
			offFinder();
			offHistory();
		};
	}, []);

	/*
	 * Ranked homes (phase461): a signal also asks the server for the best homes
	 * for the buyer as they are now — the ones the phone holds were chosen
	 * before it. Once the last of a quick run of signals has settled, so a
	 * buyer hearting three places in a row sends one request, not three.
	 */
	const refreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
	const afterSignal = useCallback(
		(fresh: SignalState, hold?: number) => {
			redealTail(fresh, hold);
			if (!RANKED_HOMES || inPlace) return;
			if (refreshTimer.current) clearTimeout(refreshTimer.current);
			refreshTimer.current = setTimeout(refreshRanked, RANKED_REFRESH_MS);
		},
		[redealTail, refreshRanked, inPlace],
	);

	// The homes that answer arrives with are dealt into the tail as they land.
	// biome-ignore lint/correctness/useExhaustiveDependencies: the count of homes is the trigger; the re-deal reads the pool itself
	useEffect(() => {
		if (RANKED_HOMES) redealTail(useFeedSession.getState().signals);
	}, [pool.listings.length, redealTail]);

	/**
	 * What the buyer says matters, on the You tab: a change there re-deals the
	 * tail when they come back, as a like would.
	 */
	const stated = usePriorityStore((s) => s.weights);
	// biome-ignore lint/correctness/useExhaustiveDependencies: `stated` is the trigger; the re-deal reads the store itself
	useEffect(() => {
		redealTail(useFeedSession.getState().signals);
	}, [stated, redealTail]);

	/**
	 * A VERDICT on a card: the heart ("right") or the thumbs-down ("left").
	 *
	 * Until phase414 this ran on every swipe. What it does is unchanged — the
	 * telemetry event, the signals, the re-ranked tail — only what calls it.
	 */
	const recordVerdict = useCallback(
		(card: FeedCardV3, verdict: "left" | "right") => {
			const at = Date.now();
			const index = activeIndexRef.current;
			const prevSwipeAt = useFeedSession.getState().lastSwipeAt;

			enqueue(
				buildSwipeEvent({
					seq: takeSeq(),
					at,
					card,
					verdict,
					funnelStage: stage,
					sessionN,
					activeIndex: index,
					...(prevSwipeAt !== undefined ? { prevSwipeAt } : {}),
				}),
			);

			// Time on the card scales the verdict's geo-tally weight — see
			// `swipeWeight`. Measured from when the card came to the front.
			const engagement = { dwellMs: at - shownAt.current };
			const fresh =
				verdict === "right"
					? recordSwipe(card, "right", at, engagement)
					: hideForGood(card, at, engagement);

			afterSignal(fresh);
		},
		[enqueue, takeSeq, stage, sessionN, recordSwipe, hideForGood, afterSignal],
	);

	/**
	 * Interest short of a like (`applyInterest`): the film watched through, the
	 * card's Explore page, one of its figures or its map opened, its own deck
	 * entered, the place shared. Each once per card per visit, so a buyer going
	 * in and out of a page is not counted as liking it more each time.
	 */
	const interested = useRef(new Set<string>());
	const noteInterest = useCallback(
		(card: FeedCardV3, kind: InterestKind) => {
			const key = `${card.id}:${kind}`;
			if (interested.current.has(key)) return;
			interested.current.add(key);
			afterSignal(recordInterest(card, INTEREST_WEIGHTS[kind]));
		},
		[recordInterest, afterSignal],
	);

	/** Share a card's place; a share that goes through is interest in it. */
	const shareCard = useCallback(
		(card: FeedCardV3) => {
			const target = shareTargetForCard(card);
			if (target) openShareSheet(target, () => noteInterest(card, "share"));
		},
		[noteInterest],
	);

	/** The page turned, by a swipe or by `pager`. `card` was in front. */
	const onPage = useCallback(
		(step: PageStep, card: FeedCardV3) => {
			// Going on from a card is having seen it. Nothing more: a swipe is not
			// a verdict (phase414), and going back says nothing at all.
			if (step === 1 && card.kind === "tradeoff") {
				// A question swiped past without an answer comes back once, in a
				// later session, and then stops (phase427).
				const answered = (useFeedSession.getState().signals.answers ?? []).some(
					(a) => a.cardId === card.id,
				);
				if (!answered) recordQuestionSkip(card.id);
			}
			// A film swiped on from: how to is known (`SwipeHint`).
			if (step === 1 && card.kind !== "tradeoff" && !tutorialDone) {
				finishTutorial();
			}
			// Swiped back, or on with the way back said: that is known too.
			if (!backDone && (step === -1 || hintUp === "back")) finishBack();
			if (step === 1) {
				// Unless the card was left almost at once, the first time it came
				// up, with nothing done to it: that is a small "not this"
				// (`applySkip`). On a place's own page the buyer is leafing
				// through what they asked for, and it says nothing.
				const untouched =
					!useFeedSession.getState().seenIds.includes(card.id) &&
					![...interested.current].some((k) => k.startsWith(`${card.id}:`));
				if (
					!inPlace &&
					untouched &&
					Date.now() - shownAt.current < QUICK_SKIP_MS
				) {
					recordSkip(card);
				}
				recordView(card);
			}
			setActiveIndex(activeIndex + step);
		},
		[
			activeIndex,
			recordView,
			recordSkip,
			recordQuestionSkip,
			inPlace,
			tutorialDone,
			finishTutorial,
			backDone,
			finishBack,
			hintUp,
		],
	);

	/** Turns the page, or takes the card in front out, for a control (`SwipeStack`). */
	const pager = useRef<PagerHandle | null>(null);
	/** Where the deck is, live — what the place block above it follows. */
	const [deckFollow, setDeckFollow] = useState<DeckFollow | null>(null);
	const onPagerReady = useCallback((handle: PagerHandle) => {
		pager.current = handle;
		setDeckFollow(handle.follow);
	}, []);

	/**
	 * A question answered by a tap on one of its doors (phase427). The answer
	 * is recorded at once and the tail dealt again with it; the door stays
	 * open a moment so the choice is seen, then the page turns — unless the
	 * buyer has already turned it.
	 */
	const opening = useSharedValue<DoorOpening | null>(null);
	const answerQuestion = useCallback(
		(card: TradeoffCardV3, side: "left" | "right") => {
			const already = (useFeedSession.getState().signals.answers ?? []).some(
				(a) => a.cardId === card.id,
			);
			if (already || opening.value?.cardId === card.id) return;
			// The door opens now, on the UI thread; the answer is recorded once it
			// has (phase752). Recording re-deals the tail and re-renders the feed
			// and every mounted card, and the door used to wait for all of it.
			opening.value = { cardId: card.id, side };
			const at = Date.now();
			const index = activeIndexRef.current;
			const prevSwipeAt = useFeedSession.getState().lastSwipeAt;
			enqueue(
				buildSwipeEvent({
					seq: takeSeq(),
					at,
					card,
					verdict: side,
					funnelStage: stage,
					sessionN,
					activeIndex: index,
					...(prevSwipeAt !== undefined ? { prevSwipeAt } : {}),
				}),
			);
			haptics.cardSettle();
			setTimeout(() => {
				// An opening question's answer is a condition on every place: the
				// very next card follows it (`OPENING_HOLD`).
				afterSignal(
					recordSwipe(card, side, at),
					card.first !== undefined ? OPENING_HOLD : undefined,
				);
				// `chosen` holds the door from here; a question asked again after
				// "Reset preferences" can be answered again.
				opening.value = null;
			}, DOOR_OPEN_MS);
			setTimeout(() => {
				if (activeIndexRef.current === index) pager.current?.page(1);
			}, ANSWERED_HOLD_MS);
		},
		[enqueue, takeSeq, stage, sessionN, recordSwipe, afterSignal, opening],
	);

	/**
	 * A list question answered by a tap on one of its rows (phase759): as a
	 * door, with the row tapped in place of a side.
	 */
	const answerOption = useCallback(
		(card: TradeoffCardV3, optionIndex: number) => {
			const option = card.options?.[optionIndex];
			if (option === undefined) return;
			const already = (useFeedSession.getState().signals.answers ?? []).some(
				(a) => a.cardId === card.id,
			);
			if (already || opening.value?.cardId === card.id) return;
			opening.value = { cardId: card.id, side: "left", option: optionIndex };
			const at = Date.now();
			const index = activeIndexRef.current;
			const prevSwipeAt = useFeedSession.getState().lastSwipeAt;
			enqueue(
				buildSwipeEvent({
					seq: takeSeq(),
					at,
					card,
					verdict: "left",
					option: optionIndex,
					funnelStage: stage,
					sessionN,
					activeIndex: index,
					...(prevSwipeAt !== undefined ? { prevSwipeAt } : {}),
				}),
			);
			haptics.cardSettle();
			setTimeout(() => {
				afterSignal(recordOption(card, option.id, at), OPENING_HOLD);
				opening.value = null;
			}, DOOR_OPEN_MS);
			setTimeout(() => {
				if (activeIndexRef.current === index) pager.current?.page(1);
			}, ANSWERED_HOLD_MS);
		},
		[enqueue, takeSeq, stage, sessionN, recordOption, afterSignal, opening],
	);

	/**
	 * A question card in the owner's look (phase979): an answer is given,
	 * changed, or — a tap on the one given — taken back. Since phase989 the
	 * page turns by itself a moment later (`QUESTION_ADVANCE_MS`); a buyer who
	 * swipes back finds it answered. The tail is dealt again at once
	 * (`QUESTION_HOLD`).
	 */
	const questionTap = useSharedValue<QuestionTap | null>(null);
	/** Cards whose "Skip for now" was pressed this visit: their foot says so. */
	const [skippedHere, setSkippedHere] = useState<ReadonlySet<string>>(
		() => new Set(),
	);
	const markSkipped = useCallback((cardId: string, skipped: boolean) => {
		setSkippedHere((was) => {
			if (was.has(cardId) === skipped) return was;
			const next = new Set(was);
			if (skipped) next.add(cardId);
			else next.delete(cardId);
			return next;
		});
	}, []);
	/** Record `index` as the card's answer, or none — replacing any it had. */
	const setAnswer = useCallback(
		(card: TradeoffCardV3, index: number | null) => {
			const at = Date.now();
			if (
				answerIndex(card, useFeedSession.getState().signals.answers) !== null
			) {
				removeAnswer(card.id);
			}
			let fresh = useFeedSession.getState().signals;
			if (index !== null) {
				const duo = card.look === "duo";
				const option = duo ? undefined : card.options?.[index];
				if (!duo && option === undefined) return;
				const prevSwipeAt = useFeedSession.getState().lastSwipeAt;
				enqueue(
					buildSwipeEvent({
						seq: takeSeq(),
						at,
						card,
						verdict: duo && index === 1 ? "right" : "left",
						funnelStage: stage,
						sessionN,
						activeIndex: activeIndexRef.current,
						...(prevSwipeAt !== undefined ? { prevSwipeAt } : {}),
						...(option !== undefined ? { option: index } : {}),
					}),
				);
				fresh =
					option !== undefined
						? recordOption(card, option.id, at)
						: recordSwipe(card, index === 1 ? "right" : "left", at);
			}
			afterSignal(fresh, QUESTION_HOLD);
		},
		[
			removeAnswer,
			enqueue,
			takeSeq,
			stage,
			sessionN,
			recordOption,
			recordSwipe,
			afterSignal,
		],
	);
	/** A tap on an answer: marked at once, recorded a moment later. */
	const chooseAnswer = useCallback(
		(card: TradeoffCardV3, index: number) => {
			if (questionTap.value?.cardId === card.id) return;
			const before = answerIndex(
				card,
				useFeedSession.getState().signals.answers,
			);
			const next = before === index ? null : index;
			questionTap.value = { cardId: card.id, index: next ?? -1 };
			markSkipped(card.id, false);
			haptics.cardSettle();
			const at = activeIndexRef.current;
			setTimeout(() => {
				setAnswer(card, next);
				questionTap.value = null;
			}, QUESTION_MARK_MS);
			// An answer given turns the page; one taken back does not.
			if (next !== null) {
				setTimeout(() => {
					if (activeIndexRef.current === at) pager.current?.page(1);
				}, QUESTION_ADVANCE_MS);
			}
		},
		[questionTap, markSkipped, setAnswer],
	);
	/** The arrow on a skipped card's foot: the skip taken back. */
	const undoQuestion = useCallback(
		(card: TradeoffCardV3) => {
			markSkipped(card.id, false);
			if (
				answerIndex(card, useFeedSession.getState().signals.answers) !== null
			) {
				setAnswer(card, null);
			}
		},
		[markSkipped, setAnswer],
	);

	/** My picks: every question in the owner's look, with what was said. */
	const [picksOpen, setPicksOpen] = useState(false);
	const pickTopics: PickTopic[] = PICK_CARDS.filter((card) =>
		isAskedOf(card, signals.answers),
	).map((card) => ({
		cardId: card.id,
		topic: card.topic ?? card.prompt,
		answers:
			card.look === "duo"
				? [card.left.label, card.right.label]
				: (card.options ?? []).map((o) => o.label),
		chosen: answerIndex(card, signals.answers),
		skipped:
			(signals.questionSkips?.[card.id] ?? 0) > 0 || skippedHere.has(card.id),
	}));
	/** A question as the deck dealt it when it holds one, else the bank's. */
	const pickCard = (cardId: string): TradeoffCardV3 | undefined =>
		deckRef.current.find(
			(c): c is TradeoffCardV3 => c.kind === "tradeoff" && c.id === cardId,
		) ?? PICK_CARDS.find((c) => c.id === cardId);

	/**
	 * The stack has finished taking `card` out: take it out of the deck, every
	 * copy of it (the composer repeats a card once fresh ones run out). The
	 * cursor comes back by the copies that sat at or before it, which leaves it
	 * on the card that came after.
	 */
	const onDismissed = useCallback((card: FeedCardV3) => {
		const at = activeIndexRef.current;
		const gone = deckRef.current
			.slice(0, at + 1)
			.filter((c) => c.id === card.id).length;
		setDeck((d) => d.filter((c) => c.id !== card.id));
		setActiveIndex(at + 1 - gone);
	}, []);

	const canGoBack = activeIndex > 0;

	/** One React key per card of the deck (`lib/feed/deck-key.ts`). */
	const keys = useMemo(() => deckKeys(deck), [deck]);
	const keyOf = useCallback(
		(_card: FeedCardV3, index: number) => keys[index] ?? `#${index}`,
		[keys],
	);

	/**
	 * The pill at a card's bottom right: the way into its own deck — a metro
	 * area's cities, a city's neighbourhoods, a neighbourhood's homes — on
	 * every card that has one (owner, 2026-11-26: 「这个链接是重要入口 在feed里也应该显示 不应等用户喜欢了
	 * 再显示」, then 「把新的communities或者homes 放到右下方」). The same words
	 * as the Explore page's button; absent for a card with nothing inside.
	 */
	/**
	 * The stills a card's deck opens on, fetched while the card is on top —
	 * the other half of opening a place at once: the pool is handed over, and
	 * its first pictures are already on the phone.
	 */
	useEffect(() => {
		if (!topCard) return;
		const around = poolAround(poolRef.current, topCard, testHomes);
		const place = placeWithin(topCard, around);
		if (place === null) return;
		const first = focusDeck(
			place.kind === "area" ? around : narrowPool(around, place),
			place,
			swipeHistory(),
		).slice(0, DECK_STILLS_AHEAD);
		for (const card of first) {
			for (const still of cardStills(card)) {
				Image.prefetch(still).catch(() => {});
			}
		}
	}, [topCard, testHomes]);

	/*
	 * The first three of the card's "You may also like" (phase474), fetched
	 * while it is on top, so its Explore page opens with their photos already
	 * on the phone rather than filling in after.
	 */
	useEffect(() => {
		if (topCard?.kind !== "community") return;
		const s = useFeedSession.getState();
		const first = batchOf(
			alsoLike({
				hereId: topCard.id,
				pool: poolRef.current,
				signals: s.signals,
				hiddenIds: s.hiddenIds,
				limit: BATCH,
			}),
			0,
		);
		for (const c of first) {
			if (c.heroUrl) Image.prefetch(c.heroUrl).catch(() => {});
		}
	}, [topCard]);

	const deckOf = useCallback(
		(card: FeedCardV3) => {
			const basicCity = basicCityOf(card);
			if (basicCity) {
				return {
					deck: {
						label: "Communities",
						accessibilityLabel: "Communities",
						onPress: () => void openBasicCommunities(basicCity, pool, deckTab),
					},
				};
			}
			const around = poolAround(pool, card, testHomes);
			const place = placeWithin(card, around);
			if (place === null) return {};
			return {
				deck: {
					label: placeLinkLabel(place),
					accessibilityLabel: placeLinkAccessibilityLabel(place),
					onPress: () => openPlace(place, around),
				},
			};
		},
		[pool, testHomes],
	);

	const capability = useCallback(
		(card: FeedCardV3) => cardBehavior(card).capability,
		[],
	);

	/**
	 * Where the card stage sits on the page, measured: the drawer grows the
	 * card up from it, and the tutorial has to know where the card is.
	 */
	const [stageY, setStageY] = useState<number | null>(null);

	const emitGesture = useCallback(
		(type: "explore_tap" | "datapoint_tap", card: FeedCardV3) => {
			noteInterest(card, type === "explore_tap" ? "explore" : "figure");
			enqueue(
				buildGestureEvent({
					seq: takeSeq(),
					at: Date.now(),
					type,
					card,
					funnelStage: stage,
					sessionN,
				}),
			);
		},
		[enqueue, takeSeq, stage, sessionN, noteInterest],
	);

	/**
	 * The drawer (phase1326): the front card's Explore page, drawn up inside
	 * the card. One for the deck — a page turned with it open lands on the next
	 * card's page. Explore is said once a card and visit to the engine and once
	 * an opening to the log, as the button's tap was; a card reached with the
	 * drawer already open says nothing.
	 *
	 * Set aside (`PAGE_IN_CARD`, owner 2026-12-29): `cardPlace` is then null
	 * for every card, so this is never on, nothing below opens it, and the
	 * deck is not handed it — every place opens as its own page.
	 */
	const topPlace = cardPlace(topCard);
	/** The figure tapped over the card, whose sheet its page opens on. */
	const [topic, setTopic] = useState<{
		cardId: string;
		key: string;
		n: number;
	} | null>(null);
	/** One tapped while its page was shut: it waits for the page to be up. */
	const byFigure = useRef<{ cardId: string; key: string | null } | null>(null);
	const openSheet = useCallback((cardId: string, key: string) => {
		setTopic((t) => ({ cardId, key, n: (t?.n ?? 0) + 1 }));
	}, []);
	const drawer = useCardDrawer({
		front: topCard && (keys[activeIndex] ?? topCard.id),
		cardHeight: page.cardHeight,
		rise: (stageY ?? 0) - DRAWER_TOP,
		on: topPlace !== null,
		beforeOn: cardPlace(deck[activeIndex - 1]) !== null,
		afterOn: cardPlace(deck[activeIndex + 1]) !== null,
		onOpened: () => {
			setPaused(false);
			const figure = byFigure.current;
			byFigure.current = null;
			if (!figure) {
				if (topCard) emitGesture("explore_tap", topCard);
			} else if (figure.key && figure.cardId === topCard?.id) {
				openSheet(figure.cardId, figure.key);
			}
		},
	});
	useBackKey(drawer.open && focused, () => drawer.setOpen(false));
	/** What stands over the card gives way as the card grows over it. */
	const { s: drawerAt, shape: drawerIs } = drawer;
	const aboveStyle = useAnimatedStyle(() => {
		const up = Math.min(
			Math.max(drawerAt.value - drawerIs.reach, 0),
			drawerIs.rise,
		);
		return {
			opacity:
				drawerIs.rise > 0 ? Math.max(0, 1 - (up / drawerIs.rise) * 1.3) : 1,
			transform: [{ translateY: -up }],
		};
	});

	/**
	 * The swipe's line is owed (phase1514): a phone that has not yet swiped
	 * on from a film, with one in front and the launch animation out of the
	 * way. It comes up once the film has played a few seconds, and the film
	 * plays on under it — the walk-through it replaces held the film.
	 */
	const hintOwed = swipeHintOwed({
		onFilm:
			!inPlace &&
			launched &&
			tutorialHydrated &&
			stageY !== null &&
			topCard !== undefined &&
			topCard.kind !== "tradeoff",
		onDone: tutorialDone,
		backDone,
		// Not over a home: its photos have a line of their own.
		canGoBack: canGoBack && topCard?.kind !== "listing",
	});
	/** The film in front waits: something covers it, or the buyer paused it. */
	const held = !focused || paused;
	const hintShown = hintOwed !== null && hintUp === hintOwed;
	// biome-ignore lint/correctness/useExhaustiveDependencies: `activeIndex` is a trigger — the wait is each film's own
	useEffect(() => {
		if (hintOwed === null || held || hintShown) return;
		const timer = setTimeout(() => {
			setHintUp(hintOwed);
			// The card shows what the line means: it gives way, and the edge of
			// the one it is about comes in.
			pager.current?.nudge(SWIPE_HINTS[hintOwed].step);
		}, SWIPE_HINTS[hintOwed].afterMs);
		return () => clearTimeout(timer);
	}, [hintOwed, held, hintShown, activeIndex]);
	useEffect(() => {
		if (!hintShown || hintOwed !== "back" || held) return;
		const timer = setTimeout(finishBack, BACK_HINT_MS);
		return () => clearTimeout(timer);
	}, [hintShown, hintOwed, held, finishBack]);

	/** The questions answered — a question card draws its chosen door open. */
	const answers = signals.answers;

	/** A home card's title — back, its community, more — is drawn over it. */
	const titled = !inPlace && page.rows !== "none";

	const renderCard = useCallback(
		(card: FeedCardV3, args: CardRenderArgs) => {
			const isTop = args.role === "top";
			// The place's page under its film (phase1326).
			const place = cardPlace(card);
			const { tapSlot } = args;
			const ofPage = place
				? {
						drawer,
						page: (
							<CardPage
								drawer={drawer}
								front={isTop}
								place={place}
								width={args.cardWidth}
								cardHeight={page.cardHeight}
								topic={topic?.cardId === card.id ? topic : null}
								pool={pool}
								arm={(target) => () => {
									if (tapSlot) tapSlot.value = { target };
								}}
								onOpenPage={() => router.push(`/${place.kind}/${place.slug}`)}
							/>
						),
					}
				: {};
			// The corner's share (phase335, owner: "feed卡右上角分享按键") — a
			// community, or a city with a page; no cell on any other card.
			const share = shareTargetForCard(card)
				? { onShare: () => shareCard(card) }
				: {};
			switch (card.kind) {
				case "area": {
					// A city with a film wears the community card's face — its place
					// label, its progress bar, its bottom row (phase329: "要保持一致").
					const film = cityFilmCard(card);
					// A metro area's card is a city's (phase1461), and Explore
					// opens its own page.
					const metro = isMetroArea(card.unit);
					const toCity = card.unit.areaSlug
						? () => {
								emitGesture("explore_tap", card);
								router.push(`/area/${card.unit.areaSlug}`);
							}
						: card.unit.citySlug
							? () => {
									emitGesture("explore_tap", card);
									router.push(`/city/${card.unit.citySlug}`);
								}
							: undefined;
					if (film) {
						return (
							<CommunityFace
								card={film}
								tag={metro ? "METRO AREA" : "CITY"}
								saveKind="area"
								noAround={metro}
								nameAbove={
									page.rows !== "none" && blockNamesCard(card, inPlace)
								}
								isTop={isTop}
								suspended={held}
								tapSlot={args.tapSlot}
								deckGesture={args.deckGesture}
								{...(toCity ? { onExplore: toCity } : {})}
								{...ofPage}
								{...deckOf(card)}
								{...share}
								tour={cardTour(card)}
								onWatched={() => noteInterest(card, "watched")}
							/>
						);
					}
					return (
						<AreaFace
							card={card}
							isTop={isTop}
							suspended={held}
							tapSlot={args.tapSlot}
							{...(toCity ? { onExplore: toCity } : {})}
							{...share}
						/>
					);
				}
				case "listing": {
					// A home with a gallery is its photos, whole, drifting up
					// (phase537; owner: 「匀速滑动 直至手动控制」).
					if (card.photos && card.photos.length > 1) {
						return (
							<HomePhotoFace
								card={card}
								photos={card.photos}
								isTop={isTop}
								suspended={held}
								tapSlot={args.tapSlot}
								deckGesture={args.deckGesture}
								// Share is behind the title's "more" — except where
								// that title is not drawn: a place's own page, and a
								// screen with no room for the block.
								{...(titled ? {} : share)}
								// Its facts on the card, over its photos (phase826).
								overlay={homesDeck}
							/>
						);
					}
					// A home wears the community card's face too (phase404.10): the
					// price where the name is, its community over it.
					const home = homeFilmCard(card);
					return (
						<CommunityFace
							card={home.card}
							tag={home.tag}
							lines={home.lines}
							saveKind="listing"
							isTop={isTop}
							suspended={held}
							tapSlot={args.tapSlot}
							deckGesture={args.deckGesture}
							onExplore={() => {
								emitGesture("explore_tap", card);
								router.push(`/listing/${card.id}`);
							}}
							{...share}
							onWatched={() => noteInterest(card, "watched")}
						/>
					);
				}
				case "community":
					return (
						<CommunityFace
							card={card}
							// Its name is over the card; the film says its words there (phase990).
							nameAbove={page.rows !== "none" && blockNamesCard(card, inPlace)}
							isTop={isTop}
							suspended={held}
							tapSlot={args.tapSlot}
							/* Lets the progress bar's drag block the deck's swipe —
							   without it the two race for the same gesture. */
							deckGesture={args.deckGesture}
							{...ofPage}
							{...deckOf(card)}
							{...share}
							tour={cardTour(card)}
							onWatched={() => noteInterest(card, "watched")}
							/*
							 * "Why people love it →" now has a destination (owner,
							 * 2026-08-02: 「最后还有why people love it的跳转button」).
							 *
							 * This comment used to say there was nowhere to send it, and that
							 * was true: `/listing/nearby` takes a LISTING id and no community
							 * route existed. `app/community/[slug].tsx` +
							 * `/api/mobile/community/<id-or-slug>` are that route now — the
							 * card's three reason tiles expanded, every other reason the
							 * residents stated, and the interest ranking that is the evidence
							 * under them. Deliberately NOT spec-v3 §3.3's four-pillar explore
							 * page: 安/学/便/潜 have no data on this DB (see the screen's
							 * header for the counts).
							 *
							 * Keyed by SLUG, not id, so a shared link and a feed tap land on
							 * the same URL; the endpoint accepts either.
							 */
							onExplore={() => {
								emitGesture("explore_tap", card);
								router.push(`/community/${card.slug}`);
							}}
						/>
					);
				case "tradeoff":
					// The owner's question cards (phase979).
					if (card.look !== undefined) {
						return (
							<QuestionFace
								card={card}
								chosen={answerIndex(card, answers)}
								skipped={skippedHere.has(card.id)}
								titled={page.rows !== "both"}
								tapSlot={args.tapSlot}
								tapped={questionTap}
							/>
						);
					}
					// A list question: rows in place of the two doors (phase759).
					if (card.options !== undefined) {
						return (
							<OptionsFace
								card={card}
								tapSlot={args.tapSlot}
								chosen={answers?.find((a) => a.cardId === card.id)?.option}
								opening={opening}
							/>
						);
					}
					return (
						<TradeoffFace
							card={card}
							tx={args.tx}
							cardWidth={args.cardWidth}
							tapSlot={args.tapSlot}
							chosen={answers?.find((a) => a.cardId === card.id)?.chose}
							opening={opening}
						/>
					);
			}
		},
		[
			stage,
			sessionN,
			signals.swipesInStage,
			emitGesture,
			enqueue,
			takeSeq,
			held,
			deckOf,
			noteInterest,
			shareCard,
			answers,
			titled,
			opening,
			homesDeck,
			skippedHere,
			page.rows,
			page.cardHeight,
			inPlace,
			questionTap,
			drawer,
			topic,
			pool,
		],
	);

	const onTapTarget = useCallback(
		(target: string) => {
			if (target === DRAWER_TAP_TARGET) {
				drawer.setOpen(true);
				return;
			}
			if (target === CARD_TAP_TARGET) {
				// Over the open page the film is small, and a tap on it brings
				// the whole of it back.
				if (drawer.open) {
					drawer.setOpen(false);
					return;
				}
				const top = deckRef.current[activeIndex];
				// Only a card with a film has anything to pause; a photo card
				// showing a play glyph would promise a video it does not have.
				const hasVideo =
					top?.kind === "area"
						? !!top.unit.videoUrl
						: top?.kind === "listing"
							? !!top.videoUrl && !(top.photos && top.photos.length > 1)
							: top?.kind === "community"
								? !!top.videoUrl
								: false;
				if (hasVideo) setPaused((p) => !p);
				return;
			}
			if (target === ASK_TOUR_TAP_TARGET || target === MAKE_TOUR_TAP_TARGET) {
				const tour = cardTour(deckRef.current[activeIndex]);
				if (tour) {
					if (target === ASK_TOUR_TAP_TARGET) void askForTour(tour);
					else makeTour(tour, isAgentRef.current);
				}
				return;
			}
			// The page after a community film (phase663): its controls change
			// the card's own state, and a touch anywhere else on it is nothing.
			if (target === AROUND_PAGE_TAP_TARGET) return;
			if (
				target === AROUND_PHOTOS_TAP_TARGET ||
				target === AROUND_MAP_TAP_TARGET
			) {
				const top = deckRef.current[activeIndex];
				if (top)
					useAroundStore
						.getState()
						.setMode(
							top.id,
							target === AROUND_MAP_TAP_TARGET ? "map" : "photos",
						);
				return;
			}
			// A city's map on that page: the city, or the metro round it (phase717).
			if (
				target === AROUND_CITY_TAP_TARGET ||
				target === AROUND_REGION_TAP_TARGET
			) {
				const top = deckRef.current[activeIndex];
				if (top)
					useAroundStore
						.getState()
						.setLevel(
							top.id,
							target === AROUND_REGION_TAP_TARGET ? "region" : "city",
						);
				return;
			}
			if (target === AROUND_OPEN_TAP_TARGET) {
				const top = deckRef.current[activeIndex];
				const params = aroundRouteParams(top);
				if (top && params)
					router.push({
						pathname: "/around/[slug]",
						// A city's map opens on the view the card was showing.
						params: params.scope
							? {
									...params,
									card: top.id,
									level: useAroundStore.getState().level[top.id] ?? "city",
								}
							: { ...params, card: top.id },
					});
				return;
			}
			// A place on that page: the full map, on that place, with its card
			// (owner 2026-12-04: 「点击地点跳转到地图不是列表」).
			const aroundPlace = aroundPlaceId(target);
			if (aroundPlace !== null) {
				const top = deckRef.current[activeIndex];
				const params = aroundRouteParams(top);
				if (top && params)
					router.push({
						pathname: "/around/[slug]",
						params: { ...params, place: aroundPlace, card: top.id },
					});
				return;
			}
			if (target === AROUND_REPLAY_TAP_TARGET) {
				const top = deckRef.current[activeIndex];
				if (top) useAroundStore.getState().watchAgain(top.id);
				setPaused(false);
				return;
			}
			if (target === FMLS_DMCA_TAP_TARGET) {
				void openLink(FMLS_DMCA_URL);
				return;
			}
			if (target === SOUND_TAP_TARGET) {
				// Global state (§0.7): muting here mutes the community tours and
				// the explore page too, which is the point — the buyer is
				// silencing Percho, not this one card.
				toggleSound();
				return;
			}
			if (target === SAVE_TAP_TARGET) {
				const top = deckRef.current[activeIndex];
				// Every face except the trade-off draws the bookmark, and under
				// `tapSlot` its own onPress is disarmed — so a kind missing from
				// here is a dead button, not a fallback. Listing was the only kind
				// listed at first; `area` was added when the CITY card's bookmark
				// was found dead, and `community` was dead again from phase174,
				// which gave that face its bookmark back.
				//
				// So the guard names the ONE kind with no bookmark instead of
				// enumerating the ones that have it. That makes the compiler the
				// thing keeping the two in step: a new card kind is a `SavedKind`
				// or it fails to typecheck here, and neither can be forgotten.
				//
				// The heart is the LIKE as well as the save since phase414, when a
				// swipe stopped being one. A buyer who is not signed in is sent to
				// sign in and nothing is saved yet (`toggle` hands back the old
				// state); the save and this like are made once they are in
				// (phase1191). A lit heart is always in Saved.
				if (top && top.kind !== "tradeoff") {
					const was = useSavedStore.getState().isSaved(top.id);
					const now = toggleSaved(
						top.id,
						top.kind,
						() => recordVerdict(top, "right"),
						top.kind === "community"
							? top.name
							: top.kind === "area"
								? top.unit.name
								: undefined,
					);
					if (now && !was) {
						haptics.cardSettle();
						recordVerdict(top, "right");
					} else if (was && !now) {
						// Taking the heart back takes the like back.
						bringBack(top.id);
					}
				}
				return;
			}
			if (target === DOOR_LEFT_TAP_TARGET || target === DOOR_RIGHT_TAP_TARGET) {
				const top = deckRef.current[activeIndex];
				if (top?.kind === "tradeoff") {
					if (top.look !== undefined) {
						chooseAnswer(top, target === DOOR_LEFT_TAP_TARGET ? 0 : 1);
					} else {
						answerQuestion(
							top,
							target === DOOR_LEFT_TAP_TARGET ? "left" : "right",
						);
					}
				}
				return;
			}
			if (target === QUESTION_SKIP_TAP_TARGET) {
				// "Skip" on a question card: the page turns, and `onPage` counts
				// the question as swiped past. "Skip for now" on the owner's
				// cards is marked on the card too, for a buyer who comes back
				// to it (phase989: it turns the page, as an answer does).
				const top = deckRef.current[activeIndex];
				if (top?.kind === "tradeoff") {
					if (top.look !== undefined) markSkipped(top.id, true);
					pager.current?.page(1);
				}
				return;
			}
			if (target === QUESTION_LINK_TAP_TARGET) {
				// "I'm a real estate agent" on the first question: the agent's
				// sign-up comes over the feed (`RoleGate`).
				const top = deckRef.current[activeIndex];
				if (top?.kind === "tradeoff" && top.link?.to === "agent") {
					haptics.press();
					startAgent("question");
				}
				return;
			}
			if (target === QUESTION_UNDO_TAP_TARGET) {
				const top = deckRef.current[activeIndex];
				if (top?.kind === "tradeoff") undoQuestion(top);
				return;
			}
			const optionIndex = optionTapIndex(target);
			if (optionIndex !== null) {
				const top = deckRef.current[activeIndex];
				if (top?.kind === "tradeoff") {
					if (top.look !== undefined) chooseAnswer(top, optionIndex);
					else answerOption(top, optionIndex);
				}
				return;
			}
			// The place label: the map, on the place the film is showing
			// (phase596). A place with no point on file — a community's own
			// pool or gate, often — opens the card's own place instead.
			const placeIndex = placeTapIndex(target);
			if (placeIndex !== null) {
				const top = deckRef.current[activeIndex];
				if (!top) return;
				const segments =
					top.kind === "community"
						? top.tourSegments
						: top.kind === "area"
							? top.unit.tourSegments
							: undefined;
				const seg = segments?.[placeIndex];
				const { mapPoint, mapUnitId } = placeBlockModel({
					card: top,
					geoUnits: poolRef.current.geoUnits,
					communities: poolRef.current.communities,
				});
				noteInterest(top, "map");
				if (seg?.lat !== undefined && seg.lng !== undefined) {
					router.navigate({
						pathname: "/(tabs)/search",
						params: {
							focusLat: String(seg.lat),
							focusLng: String(seg.lng),
							focusKind: "place",
							focusName: seg.name,
						},
					});
				} else if (mapPoint !== null) {
					router.navigate({
						pathname: "/(tabs)/search",
						params: {
							focusLat: String(mapPoint.lat),
							focusLng: String(mapPoint.lng),
							focusKind: mapPoint.kind,
						},
					});
				} else if (mapUnitId !== null) {
					router.navigate({
						pathname: "/(tabs)/search",
						params: { focus: mapUnitId },
					});
				}
				return;
			}
			if (target === SHARE_TAP_TARGET) {
				const top = deckRef.current[activeIndex];
				if (top) shareCard(top);
				return;
			}
			if (target === AGENT_TAP_TARGET) {
				const top = deckRef.current[activeIndex];
				if (top?.kind === "community" && top.spotlightBy)
					contactAgent(top.spotlightBy, askPlace(top));
				return;
			}
			if (target === DECK_TAP_TARGET) {
				const top = deckRef.current[activeIndex];
				if (!top) return;
				const basicCity = basicCityOf(top);
				if (basicCity) {
					noteInterest(top, "deck");
					void openBasicCommunities(basicCity, poolRef.current, deckTab);
					return;
				}
				const around = poolAround(poolRef.current, top, testHomesRef.current);
				const place = placeWithin(top, around);
				if (place) {
					noteInterest(top, "deck");
					openPlace(place, around);
				}
				return;
			}
			if (target === EXPLORE_TAP_TARGET) {
				const top = deckRef.current[activeIndex];
				if (top && top.kind === "listing") {
					emitGesture("explore_tap", top);
					// The community's name goes along, so the page's title does
					// not wait for its own fetch.
					router.push({
						pathname: "/listing/[id]",
						params: {
							id: top.id,
							...(top.communityName ? { community: top.communityName } : {}),
						},
					});
				}
				// A community's or a filmed city's page is inside its card
				// (phase1326); the name on the film and the page after it are the
				// ways to it that arm this target.
				// Where it is not (`PAGE_IN_CARD`), each opens the place's own
				// page: a community's is keyed by SLUG, so a shared link and a
				// feed tap land on the same URL.
				if (cardPlace(top)) {
					drawer.setOpen(true);
				} else if (top?.kind === "community") {
					emitGesture("explore_tap", top);
					router.push(`/community/${top.slug}`);
				} else if (top?.kind === "area" && top.unit.areaSlug) {
					emitGesture("explore_tap", top);
					router.push(`/area/${top.unit.areaSlug}`);
				} else if (top?.kind === "area" && top.unit.citySlug) {
					emitGesture("explore_tap", top);
					router.push(`/city/${top.unit.citySlug}`);
				}
			}
		},
		[
			activeIndex,
			toggleSaved,
			toggleSound,
			emitGesture,
			recordVerdict,
			bringBack,
			noteInterest,
			shareCard,
			answerQuestion,
			answerOption,
			chooseAnswer,
			markSkipped,
			undoQuestion,
			drawer,
		],
	);

	// Destructured so the two handlers below narrow: TypeScript drops a
	// property's narrowing inside a closure, but keeps a `const`'s.
	/**
	 * The place block for one card: its place line, Map and figures, each
	 * opening that card's own place. Drawn for the card in front and for its
	 * neighbours, so the block can follow a card that is still moving.
	 */
	const placeBlockFor = (card: FeedCardV3 | undefined) => {
		const model =
			card === topCard
				? block
				: placeBlockModel({
						card,
						geoUnits: pool.geoUnits,
						communities: pool.communities,
						answers: signals.answers,
						settled: searchSettled,
					});
		const { explore, mapUnitId, mapPoint } = model;
		// A home shown as its photos carries its own price, and its
		// community is the title over it (phase543).
		const photoHome =
			card?.kind === "listing" && (card.photos?.length ?? 0) > 1 ? card : null;
		const openMap =
			// The card's own point first (owner, 2026-09-14: "redirected to
			// that community or home on map, not just the county area") —
			// the city unit only for a card that carries no coordinates.
			mapPoint !== null
				? () => {
						if (card) noteInterest(card, "map");
						router.navigate({
							pathname: "/(tabs)/search",
							params: {
								focusLat: String(mapPoint.lat),
								focusLng: String(mapPoint.lng),
								focusKind: mapPoint.kind,
								// A home is not among the map's marks while listings
								// are off, so the map is told which one to mark.
								...(card?.kind === "listing"
									? {
											focusId: card.id,
											focusName: card.address,
											...(card.price !== undefined
												? { focusPrice: String(card.price) }
												: {}),
										}
									: {}),
							},
						});
					}
				: mapUnitId !== null
					? () => {
							if (card) noteInterest(card, "map");
							router.navigate({
								pathname: "/(tabs)/search",
								params: { focus: mapUnitId },
							});
						}
					: undefined;
		const homeTitle =
			photoHome && titled
				? {
						title: photoHome.communityName ?? photoHome.locality ?? "",
						subtitle: photoHome.communityName ? (photoHome.locality ?? "") : "",
						// Back is the card before this one; the first card has none.
						onBack: canGoBack ? () => pager.current?.page(-1) : undefined,
						onMore: () =>
							setMore({ card: photoHome, ...(openMap ? { openMap } : {}) }),
					}
				: undefined;
		// Its price is on the card; the figures over it are the three the card
		// leaves out.
		const drawn = photoHome
			? { ...model, cells: homeSpecCells(photoHome) }
			: model;
		// A city's or a neighbourhood's own deck (phase823): each card opens on
		// its own name, as on the feed — a community over its city, a home's
		// address over its community — with the way back before it and no Map
		// (Explore has one). The page's own line is left for the deck's end.
		// A search's result too (phase829; owner, 2026-12-08: 「搜索出来的结果
		// 也要符合feed里的格式 title要变 map要删掉」) — not "16 places" over a Map.
		const deckName = focus ? deckNamed(card, drawn) : null;
		// A home on its neighbourhood's deck (phase826; owner off
		// `/demos/deck-titles-v3`: 「顶部除了返回键就是 see next home之类的
		// button」): the way back and the next card; the card says the rest.
		// Between them, which home of how many (phase834, his pick B off
		// `/demos/next-home-v1`); on the last home Next is there but greyed.
		const homes = homesDeck ? deck.filter((c) => c.kind === "listing") : [];
		const at = card?.kind === "listing" ? homes.indexOf(card) + 1 : 0;
		const deckHome =
			homesDeck && card?.kind === "listing"
				? {
						title: "",
						subtitle: "",
						onBack: backOrFeed,
						next: {
							at,
							of: homes.length,
							...(deck.indexOf(card) < deck.length - 1
								? { onPress: () => pager.current?.page(1) }
								: {}),
						},
					}
				: undefined;
		return (
			<PlaceBlock
				model={deckName ? { ...drawn, named: deckName } : drawn}
				facts={page.rows === "both"}
				{...(deckName ? { onBack: backOrFeed } : {})}
				header={
					deckName
						? undefined
						: deckHome
							? deckHome
							: focus
								? { ...placeHeader(focus, pool), onBack: backOrFeed }
								: homeTitle
				}
				// No Map in the block (phase1083; owner, 2026-12-20, 「好」): the
				// place label on the film opens the same map, and the Explore
				// page has one. Over a home there has been none since phase801;
				// its map is behind its title's "more".
				onOpenYou={() => router.navigate("/(tabs)/you")}
				onOpenPicks={() => setPicksOpen(true)}
				onOpenCell={
					explore !== null
						? (cell) => {
								if (card) emitGesture("datapoint_tap", card);
								// The page opens on the part the figure belongs to — inside
								// the card where the card has it (phase1326).
								if (card && card === topCard && topPlace) {
									const key = cell.topic ?? null;
									if (drawer.open) {
										if (key) openSheet(card.id, key);
									} else {
										byFigure.current = { cardId: card.id, key };
										drawer.setOpen(true);
									}
									return;
								}
								const params = {
									slug: explore.slug,
									...(cell.topic ? { open: cell.topic } : {}),
								};
								router.push(
									explore.kind === "community"
										? { pathname: "/community/[slug]", params }
										: { pathname: "/city/[slug]", params },
								);
							}
						: undefined
				}
			/>
		);
	};

	const atEnd = activeIndex >= deck.length;
	// §1.9's terminal card is for a genuinely dry pool, not for a momentary gap:
	// the engine reports exhaustion when every slot had to reuse seen content, and
	// the server reports it has no more inventory. Both, plus nothing left to show.
	// The pool is in but the deck has not been composed from it yet — still
	// loading as far as the buyer is concerned (see `composedPoolReady`).
	const composing = composedPoolReady !== poolReady;
	const showExhausted =
		atEnd && (engineExhausted || exhausted) && !loading && !composing;

	/**
	 * Tell the launch animation the feed is ready (`lib/splash-gate.ts`). It
	 * waits for the first card's still, so its fade lands on a picture; a dry
	 * pool or no network has nothing to wait for. The gate's own timer covers a
	 * slow image.
	 */
	const firstPoster = deck[0] ? cardPoster(deck[0]) : undefined;
	const nothingToWaitFor = showExhausted || offline;
	useEffect(() => {
		if (nothingToWaitFor) releaseSplash();
		else if (deck.length === 0) return;
		else if (!firstPoster) releaseSplash();
		else Image.prefetch(firstPoster).then(releaseSplash, releaseSplash);
	}, [deck.length, firstPoster, nothingToWaitFor]);

	return (
		<SafeAreaView style={styles.screen} edges={["top"]}>
			{offline && <OfflineBar />}
			<View
				style={styles.page}
				onLayout={(e) => setContentHeight(e.nativeEvent.layout.height)}
			>
				{/*
				 * Three quarters of the room the screen has left over, above the
				 * block — the card and the block sit low on the page (owner,
				 * 2026-11-24: "card下方空隙多了 整体向下", then "整体向上再一点点").
				 */}
				{__DEV__ ? (
					// A development bundle only: hold the empty room above the card
					// to read the ranking — each card from here on, its score and
					// the parts it is made of (`place-score.ts`).
					<Pressable
						style={styles.room}
						delayLongPress={600}
						onLongPress={() =>
							Alert.alert(
								"Scores from this card on",
								scoreSheet(
									deck,
									activeIndex,
									scoreContext(
										signals,
										dealPool(),
										usePriorityStore.getState().weights,
									),
								),
							)
						}
					/>
				) : (
					<View style={styles.room} />
				)}
				{/*
				 * The place block (phase378; above the card since phase379; set down
				 * on it in phase380): where the place is, Map, and three figures the
				 * film cannot show. It replaced the header that repeated the card's
				 * name.
				 *
				 * Each affordance appears only when its target is real: no map
				 * target, no Map button; no page, and a figure is text. The place
				 * line opens a community only for a HOME — on a community's own
				 * card Explore already goes there.
				 *
				 * On a place's own page the row is the page's header instead
				 * (phase404.9): back, the place and what the page holds, Map.
				 */}
				{page.rows !== "none" && (
					/*
					 * The block follows the cards (phase476; owner, 2026-11-29:
					 * 「feed切换的时候上方的内容有延迟更新 如何实时跟着卡片走」). It
					 * used to change when a turn had settled — a beat after the
					 * card. Now the block of the card in front and of each
					 * neighbour are stacked, and each shows as much as its card
					 * is in front: a drag halfway to the next card is the two
					 * blocks half and half, and the block lands with its card.
					 */
					<Animated.View style={[styles.band, aboveStyle]}>
						{[activeIndex - 1, activeIndex, activeIndex + 1].map((k) => {
							const card = sharing ? undefined : deck[k];
							if (card === undefined && k !== activeIndex) return null;
							if (deckFollow === null && k !== activeIndex) return null;
							const cardKey = card ? (keys[k] ?? `#${k}`) : "none";
							return (
								<FollowingBlock
									key={cardKey}
									cardKey={cardKey}
									follow={deckFollow}
									inFront={k === activeIndex}
								>
									{placeBlockFor(card)}
								</FollowingBlock>
							);
						})}
					</Animated.View>
				)}
				<View
					style={[
						styles.stackWrap,
						{
							height: page.cardHeight,
							marginTop: page.rows === "none" ? 0 : BLOCK_GAP,
						},
					]}
					onLayout={(e) => setStageY(e.nativeEvent.layout.y)}
				>
					{/*
					 * The skeleton for as long as there is nothing to deal and the
					 * end has not been reached — between a failed request's retries
					 * too, where it used to leave the card's place blank (phase844).
					 */}
					{(deck.length === 0 && !showExhausted) || sharing || buried ? (
						<View style={styles.cardContainer}>
							<CardSkeleton />
						</View>
					) : showExhausted && focus ? (
						<View style={styles.cardContainer}>
							<ExhaustedCard
								headline={
									focus.kind === "list"
										? placeList(focus.id).tab === "search"
											? "That’s the end of what you found"
											: "That’s all of them for now"
										: `That’s all of ${focus.name || "this place"} for now`
								}
								onBack={backOrFeed}
							/>
						</View>
					) : showExhausted ? (
						<View style={styles.cardContainer}>
							<ExhaustedCard
								/*
								 * One exit now, not two. "Adjust my scope" opened the
								 * scope sheet, and the sheet left the feed on
								 * 2026-09-09 — so widening happens where it now lives,
								 * which is the tab this button already went to.
								 */
								onBrowseMap={() => router.navigate("/(tabs)/search")}
							/>
						</View>
					) : (
						<SwipeStack
							items={deck}
							activeIndex={activeIndex}
							onPage={onPage}
							canGoBack={canGoBack}
							onDismissed={onDismissed}
							onTapTarget={onTapTarget}
							onPagerReady={onPagerReady}
							renderCard={renderCard}
							keyExtractor={keyOf}
							cardWidth={cardWidth}
							// The stage's own height, so a homes deck's taller card is
							// drawn taller rather than as the film with slack around it.
							cardHeight={page.cardHeight}
							cardGap={CARD_GAP}
							capability={capability}
							// No drawer, no finger for it: a swipe up is nothing.
							{...(PAGE_IN_CARD ? { drawer } : {})}
						/>
					)}
					{/*
					 * Paused glyph, centred on the card. Drawn here rather than in the
					 * faces: `suspended` also covers "an explore page is over us",
					 * where nobody can see the card, and a glyph that appears for the
					 * pop-back animation's duration would flash. Only a TAP pause
					 * shows it. `pointerEvents="none"` so the next tap reaches the deck.
					 */}
					{paused && (
						<View style={styles.pausedWrap} pointerEvents="none">
							<View style={styles.pausedDisc}>
								<View style={styles.pausedTriangle} />
							</View>
						</View>
					)}
				</View>
				{/* The other quarter, under the card. */}
				<View style={styles.foot} />
				{/* The page's bar is 18 high and a finger is not: the room from the
				    card's foot to the tab bar answers for it too. */}
				{topPlace && stageY !== null && (
					<Pressable
						style={[styles.underCard, { top: stageY + page.cardHeight }]}
						onPress={() => drawer.setOpen(!drawer.open)}
						accessible={false}
					/>
				)}
				{hintShown && stageY !== null && (
					<SwipeHint
						key={hintOwed}
						kind={hintOwed}
						top={stageY + page.cardHeight * SWIPE_HINT_FOOT_AT - HINT_HEIGHT}
						cardKey={keys[activeIndex] ?? ""}
						follow={deckFollow}
					/>
				)}
			</View>
			{/*
			 * A place's page is pushed over the tabs, which would take the bar
			 * away (owner, 2026-11-26: 「点进去要能看到最底下的bar」). It draws
			 * the same bar under itself: the page then measures exactly as the
			 * feed does, and a tab leaves the page for that tab.
			 */}
			{inPlace && (
				<TabBar
					tabs={barTabs.tabs}
					badges={barTabs.badges}
					// A list's deck is still the tab the list is on.
					activeKey={focus?.kind === "list" ? listTab(focus.id) : "feed"}
					onSelect={leaveToTab}
				/>
			)}
			{/* A home card's "more" (phase543). Mounted only while open. */}
			{more && (
				<BottomSheet visible onClose={() => setMore(null)}>
					<View style={styles.moreList}>
						{more.openMap && (
							<MoreRow
								label="Show on map"
								onPress={() => {
									setMore(null);
									more.openMap?.();
								}}
							/>
						)}
						{shareTargetForCard(more.card) && (
							<MoreRow
								label="Share this home"
								onPress={() => {
									setMore(null);
									shareCard(more.card);
								}}
							/>
						)}
						{!!more.card.communityId && (
							<MoreRow
								label={`About ${more.card.communityName ?? "the community"}`}
								onPress={() => {
									setMore(null);
									emitGesture("explore_tap", more.card);
									void openPlaceCard(
										[],
										`/community/${more.card.communityId}`,
										"feed",
									);
								}}
							/>
						)}
						<MoreRow
							label="Report a problem"
							onPress={() => {
								setMore(null);
								void openLink(
									`mailto:hello@percho.co?subject=${encodeURIComponent(
										`Problem with ${more.card.address}`,
									)}`,
								);
							}}
						/>
					</View>
				</BottomSheet>
			)}
			<PicksSheet
				visible={picksOpen}
				topics={pickTopics}
				onPick={(cardId, index) => {
					const card = pickCard(cardId);
					if (card) setAnswer(card, index);
				}}
				onClear={(cardId) => {
					const card = pickCard(cardId);
					if (card) setAnswer(card, null);
				}}
				onClose={() => setPicksOpen(false)}
			/>
		</SafeAreaView>
	);
}

/** One line of a home card's "more" sheet. */
function MoreRow({ label, onPress }: { label: string; onPress: () => void }) {
	return (
		<Pressable
			onPress={onPress}
			accessibilityRole="button"
			style={({ pressed }) => [styles.moreRow, pressed && styles.morePressed]}
		>
			<Text style={styles.moreLabel} numberOfLines={1}>
				{label}
			</Text>
		</Pressable>
	);
}

const styles = StyleSheet.create({
	screen: { flex: 1, backgroundColor: colors.bg },
	/**
	 * CardContainer (2026-08-13 redesign) — the card's only margin, now that
	 * the card fills the available height. `flex: 1` + centering keeps the
	 * stack vertically centred and the card stretching edge to edge.
	 */
	/**
	 * Everything between the status bar (and the offline bar) and the tab bar,
	 * the card `CARD_FOOT` above the bar. Measured: `feedPage` decides what fits.
	 */
	page: { flex: 1, paddingBottom: CARD_FOOT },
	/** The leftover, shared out: above the block, and under the card. */
	room: { flex: ROOM_ABOVE },
	/** The blocks, and the little room under the figures. */
	band: { paddingBottom: BAND_FOOT },
	foot: { flex: ROOM_BELOW },
	underCard: { position: "absolute", left: GUTTER, right: GUTTER, bottom: 0 },
	/**
	 * The stage: the card's own box and nothing more, so `SwipeStack` finds no
	 * slack to share out and the card rests at its top.
	 */
	stackWrap: {
		alignItems: "center",
		justifyContent: "center",
		// The gap, then a strip of the card before or after (`theme/feed-page.ts`).
		paddingHorizontal: GUTTER,
	},
	/**
	 * Placeholder frame for skeleton / exhausted states — fills the same box
	 * the real card would (flex:1 within the padded container).
	 */
	cardContainer: { flex: 1, alignSelf: "stretch" },
	pausedWrap: {
		...StyleSheet.absoluteFill,
		// The card's own box, not the stage's: the strips beside it are not it.
		left: GUTTER,
		right: GUTTER,
		alignItems: "center",
		justifyContent: "center",
	},
	pausedDisc: {
		width: 64,
		height: 64,
		borderRadius: 32,
		backgroundColor: colors.glass,
		alignItems: "center",
		justifyContent: "center",
	},
	/** A play triangle from borders — the icon font has no `play` glyph. */
	pausedTriangle: {
		width: 0,
		height: 0,
		marginLeft: 5,
		borderTopWidth: 12,
		borderBottomWidth: 12,
		borderLeftWidth: 20,
		borderTopColor: "transparent",
		borderBottomColor: "transparent",
		borderLeftColor: colors.ink,
	},
	moreList: { paddingHorizontal: 20, paddingTop: 4 },
	moreRow: {
		minHeight: 54,
		justifyContent: "center",
		borderBottomWidth: StyleSheet.hairlineWidth,
		borderBottomColor: colors.border,
	},
	morePressed: { opacity: 0.6 },
	moreLabel: { ...textStyles.body, color: colors.ink },
	sheet: { paddingHorizontal: 20, paddingTop: 8, gap: 8 },
	sheetEyebrow: { ...textStyles.caption, color: colors.ink2 },
	sheetTitle: { ...textStyles.title2, color: colors.ink },
	sheetPrice: { ...textStyles.display, color: colors.ink },
	sheetBody: { ...textStyles.body, color: colors.ink2 },
});
