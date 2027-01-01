/**
 * Feed session store (§1.7 / §1.9) — everything the composition engine needs
 * that must survive a restart.
 *
 * Split from `funnel.ts` deliberately: `funnel.ts` owns the single monotonic
 * stage and is read by 04/05 too, while this store owns the *evidence* that
 * moves the stage. Keeping them separate lets a You-tab scope reset clear
 * signals without touching the stage machine's invariant, and keeps 04/05 from
 * accidentally depending on feed internals.
 *
 * All mutation delegates to the pure reducers in `lib/feed/signals.ts` — this
 * file holds no funnel logic of its own, so the boundary tests in
 * `signals.test.ts` / `stage-advance.test.ts` stay the source of truth.
 *
 * AsyncStorage rehydrates asynchronously: consumers MUST gate deck construction
 * on `hydrated`, or the first render composes a stage-0 deck for a returning
 * stage-3 user.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type {
	FeedCardV3,
	SwipeVerdict,
	TradeoffCardV3,
} from "../lib/feed/card-types";
import {
	type RecentEntry,
	type RecentPlace,
	pushRecent,
	recentEntryFor,
	seenOnly,
} from "../lib/feed/recent";
import {
	EMPTY_SIGNALS,
	type SignalState,
	type SwipeEngagement,
	applyDimRemoval,
	applyInterest,
	applyLike,
	applyOption,
	applyQuestionSkip,
	applyScope,
	applySkip,
	applySwipe,
	flipAnswer,
	removeAnswer,
	revertLike,
	swipeWeight,
} from "../lib/feed/signals";
import { EMPTY_OLD_LISTS, voidDowns } from "../lib/feed/void-downs";

interface FeedSessionState {
	signals: SignalState;
	/** Card ids already shown — dedupes across pages (§1.7 pagination). */
	seenIds: readonly string[];
	/**
	 * LISTING cards actually swiped, lifetime (phase119). Distinct from
	 * `seenIds`, which mixes every card kind and also counts cards merely
	 * paged in — this is the honest denominator behind the FitCard's
	 * "from N homes you've seen".
	 */
	seenListingIds: readonly string[];
	/**
	 * The last `RECENT_CAP` verdicts on inventory cards, newest first — the You
	 * tab's history (phase140). This is what the owner chose INSTEAD of the
	 * §1.8 Undo toast: the feed stays free of a transient control and the
	 * correction lives on a surface built for reviewing what Percho learned.
	 */
	recent: readonly RecentEntry[];
	/**
	 * Card ids swiped since the app was opened, oldest first. Not persisted:
	 * the feed reads it to drop what was swiped on a place's own page
	 * (`withoutSwipedAway`, `lib/feed/place-deck.ts`).
	 */
	swipedThisRun: readonly string[];
	/**
	 * The place whose card is in front in the feed, kept so that the app opens
	 * on it again after it was closed (phase1636, `openOn` in
	 * `lib/feed/generate-feed.ts`). None while a question is in front: a
	 * question has its own places in the deck.
	 */
	frontId?: string | undefined;
	/** Nth session for this install (§1.10 `session_n`). */
	sessionN: number;
	/** Epoch ms of the previous swipe, for §1.10 `dt_since_prev_swipe`. */
	lastSwipeAt?: number;
	hydrated: boolean;

	/** A question answered by one of its two doors. Returns the new signals. */
	recordSwipe: (
		card: TradeoffCardV3,
		side: SwipeVerdict,
		at: number,
	) => SignalState;
	/** The heart on a card in front. Returns the new signals. */
	recordLike: (
		card: FeedCardV3,
		at: number,
		engagement?: SwipeEngagement,
	) => SignalState;
	/** A list question answered by one of its options. Returns the new signals. */
	recordOption: (
		card: TradeoffCardV3,
		optionId: string,
		at: number,
	) => SignalState;
	/** The buyer turned the page past a card: seen, and nothing said about it. */
	recordView: (card: FeedCardV3) => void;
	/**
	 * A card came to the front of the deck: into RECENT with no verdict
	 * (phase822) — whether it is dealt again is `recordView`'s. `inFeed`: the
	 * deck is the feed's own, not a place's or a list's, so it is where the
	 * app opens next (`frontId`).
	 */
	recordShown: (card: FeedCardV3, at: number, inFeed?: boolean) => void;
	/** Interest short of a like — see `applyInterest`. Returns the new signals. */
	recordInterest: (card: FeedCardV3, weight?: number) => SignalState;
	/** The card was left almost at once — see `applySkip`. */
	recordSkip: (card: FeedCardV3) => void;
	/** A question swiped past unanswered — see `applyQuestionSkip`. */
	recordQuestionSkip: (questionId: string) => void;
	/** An answer taken back, or turned to its other door, on the You tab. */
	removeAnswer: (questionId: string) => void;
	flipAnswer: (questionId: string, at: number) => void;
	/**
	 * A heart given away from the deck (phase416) — an Explore page's, one in
	 * the You tab — on a place known by its snapshot.
	 */
	setLiked: (place: RecentPlace, at: number) => void;
	/**
	 * The buyer picked a community scope in the feed's scope sheet, or cleared
	 * it (`null` = anywhere in the metro).
	 */
	setScope: (pick: { unitId: string; name: string } | null) => void;
	/**
	 * A heart taken back: the like undone, and the card free to be dealt again.
	 * It can only be undone while RECENT still holds it. The place stays there,
	 * seen and with no verdict (phase822).
	 */
	bringBack: (id: string) => void;
	/** You-tab evidence correction: "No, remove" on one preference dim. */
	removeDim: (dim: string) => void;
	markSeen: (ids: readonly string[]) => void;
	/** Called once per app open, after hydration. */
	beginSession: () => void;
	/** Explicit user scope reset (You-tab). Clears evidence, not the stage. */
	clearSignals: () => void;
}

/**
 * `seenIds` with `id` at the end, whether or not it was there: the list is
 * oldest-shown first, which is what lets a deck that has run out of new films
 * start again from the one shown longest ago (`loopedFallback`) — in the next
 * run of the app too, not from the same first cards every time.
 */
function seenLast(seenIds: readonly string[], id: string): readonly string[] {
	return seenIds[seenIds.length - 1] === id
		? seenIds
		: [...seenIds.filter((x) => x !== id), id];
}

export const useFeedSession = create<FeedSessionState>()(
	persist(
		(set, get) => ({
			signals: EMPTY_SIGNALS,
			seenIds: [],
			seenListingIds: [],
			recent: [],
			swipedThisRun: [],
			sessionN: 0,
			hydrated: false,

			recordSwipe: (card, side, at) => {
				const signals = applySwipe(get().signals, card, side, at);
				set((s) => ({
					signals,
					lastSwipeAt: at,
					swipedThisRun: [...s.swipedThisRun, card.id],
					seenIds: seenLast(s.seenIds, card.id),
				}));
				return signals;
			},

			recordLike: (card, at, engagement) => {
				// The entry snapshots the same weight the tally got, so that taking
				// the heart back subtracts what was actually added. `null` for a
				// question, which has no heart.
				const entry = recentEntryFor(
					card,
					"right",
					at,
					swipeWeight(engagement?.dwellMs),
				);
				if (!entry) return get().signals;
				const before = get().signals;
				const signals = {
					...applyLike(before, {
						...entry,
						...(card.kind === "area" ? { level: card.unit.level } : {}),
					}),
					swipesInStage: before.swipesInStage + 1,
				};
				set((s) => ({
					signals,
					lastSwipeAt: at,
					swipedThisRun: [...s.swipedThisRun, card.id],
					recent: pushRecent(s.recent, entry),
					seenIds: seenLast(s.seenIds, card.id),
					...(card.kind === "listing" && !s.seenListingIds.includes(card.id)
						? { seenListingIds: [...s.seenListingIds, card.id] }
						: {}),
				}));
				return signals;
			},

			recordOption: (card, optionId, at) => {
				const signals = applyOption(get().signals, card, optionId, at);
				set((s) => ({
					signals,
					lastSwipeAt: at,
					swipedThisRun: [...s.swipedThisRun, card.id],
					seenIds: seenLast(s.seenIds, card.id),
				}));
				return signals;
			},

			recordView: (card) =>
				// A question is not inventory: whether it is asked again is
				// `answers` and `questionSkips`, not this list (phase427).
				set((s) =>
					card.kind === "tradeoff"
						? { swipedThisRun: [...s.swipedThisRun, card.id] }
						: {
								swipedThisRun: [...s.swipedThisRun, card.id],
								seenIds: seenLast(s.seenIds, card.id),
								...(card.kind === "listing" &&
								!s.seenListingIds.includes(card.id)
									? { seenListingIds: [...s.seenListingIds, card.id] }
									: {}),
							},
				),

			recordShown: (card, at, inFeed = false) => {
				const entry = recentEntryFor(card, undefined, at);
				if (!entry && !inFeed) return;
				set((s) => ({
					...(entry ? { recent: pushRecent(s.recent, entry) } : {}),
					...(inFeed ? { frontId: entry ? card.id : undefined } : {}),
				}));
			},

			recordInterest: (card, weight) => {
				const signals = applyInterest(get().signals, card, weight);
				set({ signals });
				return signals;
			},

			recordSkip: (card) =>
				set((s) => ({ signals: applySkip(s.signals, card) })),

			recordQuestionSkip: (questionId) =>
				set((s) => ({ signals: applyQuestionSkip(s.signals, questionId) })),

			removeAnswer: (questionId) =>
				set((s) => ({ signals: removeAnswer(s.signals, questionId) })),

			flipAnswer: (questionId, at) =>
				set((s) => ({ signals: flipAnswer(s.signals, questionId, at) })),

			setLiked: (place, at) =>
				set((s) => {
					const before = s.recent.find((e) => e.id === place.id);
					const cleared = before?.verdict
						? revertLike(s.signals, before)
						: s.signals;
					const entry: RecentEntry = { ...place, verdict: "right", at };
					return {
						signals: applyLike(cleared, entry),
						recent: pushRecent(s.recent, entry),
						seenIds: s.seenIds.includes(place.id)
							? s.seenIds
							: [...s.seenIds, place.id],
					};
				}),

			setScope: (pick) =>
				set((s) => ({ signals: applyScope(s.signals, pick) })),

			bringBack: (id) =>
				set((s) => {
					const entry = s.recent.find((e) => e.id === id);
					if (!entry?.verdict) return s;
					return {
						signals: revertLike(s.signals, entry),
						// Dropping the id from `seenIds` is what actually brings the
						// card back: the composer dedupes against it, so until it is
						// gone the engine will not emit the card again.
						seenIds: s.seenIds.filter((x) => x !== id),
						// Still a place the buyer saw — in its place, with no verdict.
						recent: s.recent.map((e) => (e.id === id ? seenOnly(e) : e)),
						// `seenListingIds` is deliberately NOT touched: it is the
						// FitCard's "from N homes you've seen" denominator, and the
						// buyer did see this one.
					};
				}),

			removeDim: (dim) =>
				set((s) => ({ signals: applyDimRemoval(s.signals, dim) })),

			markSeen: (ids) =>
				set((s) => {
					const merged = new Set(s.seenIds);
					for (const id of ids) merged.add(id);
					return merged.size === s.seenIds.length
						? s
						: { seenIds: [...merged] };
				}),

			beginSession: () =>
				set((s) => ({
					sessionN: s.sessionN + 1,
					lastSwipeAt: undefined,
				})),

			clearSignals: () =>
				set({
					signals: EMPTY_SIGNALS,
					seenIds: [],
					seenListingIds: [],
					recent: [],
					swipedThisRun: [],
					frontId: undefined,
					lastSwipeAt: undefined,
				}),
		}),
		{
			name: "percho-v3:feed-session:v1",
			storage: createJSONStorage(() => AsyncStorage),
			// `lastSwipeAt` is intentionally NOT persisted: a dt_since_prev_swipe
			// spanning an app restart would report hours of "hesitation".
			partialize: (s) => ({
				signals: { ...s.signals, ...EMPTY_OLD_LISTS },
				seenIds: s.seenIds,
				seenListingIds: s.seenListingIds,
				recent: s.recent,
				frontId: s.frontId,
				sessionN: s.sessionN,
				downsVoid: true,
			}),
			merge: (persisted, current) => {
				if (!persisted) return current;
				const kept = persisted as Pick<
					FeedSessionState,
					| "signals"
					| "seenIds"
					| "seenListingIds"
					| "recent"
					| "frontId"
					| "sessionN"
				>;
				return { ...current, ...kept, ...voidDowns({ ...current, ...kept }) };
			},
			onRehydrateStorage: () => () => {
				useFeedSession.setState({ hydrated: true });
			},
		},
	),
);
