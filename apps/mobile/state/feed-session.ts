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
	FunnelLayer,
	SwipeVerdict,
	TradeoffCardV3,
} from "../lib/feed/card-types";
import {
	type RecentEntry,
	type RecentPlace,
	pushRecent,
	recentEntryFor,
} from "../lib/feed/recent";
import {
	EMPTY_SIGNALS,
	type RevertibleSwipe,
	type SignalState,
	type SwipeEngagement,
	applyDimRemoval,
	applyInterest,
	applyOption,
	applyQuestionSkip,
	applyRecorded,
	applyScope,
	applySkip,
	applySkipLayer,
	applySwipe,
	flipAnswer,
	removeAnswer,
	revertSwipe,
	swipeWeight,
} from "../lib/feed/signals";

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
	 * Cards the buyer hid with the card's thumbs-down (phase414). A deck is never
	 * dealt one again (`lib/feed/hidden.ts`) until its verdict is taken back.
	 */
	hiddenIds: readonly string[];
	/** Nth session for this install (§1.10 `session_n`). */
	sessionN: number;
	/** Epoch ms of the previous swipe, for §1.10 `dt_since_prev_swipe`. */
	lastSwipeAt?: number;
	hydrated: boolean;

	/**
	 * Record a verdict on a card. Returns the resulting signals.
	 *
	 * Until phase414 every swipe was one. A swipe only turns the page now
	 * (`recordView`), and the verdicts are the heart ("right") and the thumbs-down
	 * ("left", through `hide`) — the name stayed with what it records.
	 */
	recordSwipe: (
		card: FeedCardV3,
		verdict: SwipeVerdict,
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
	 * (phase822). Nothing else — whether it is dealt again is `recordView`'s.
	 */
	recordShown: (card: FeedCardV3, at: number) => void;
	/** The card's thumbs-down: a "left" verdict, and the card leaves every deck. */
	hide: (
		card: FeedCardV3,
		at: number,
		engagement?: SwipeEngagement,
	) => SignalState;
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
	 * A verdict given away from the deck (phase416) — an Explore page's
	 * thumbs-down, a heart in the You tab — on a place known by its snapshot.
	 * It REPLACES whatever verdict the place had: a like becomes a hide and the
	 * other way round, never both.
	 */
	setVerdict: (place: RecentPlace, verdict: SwipeVerdict, at: number) => void;
	skipLayer: (layer: FunnelLayer) => void;
	/**
	 * The buyer picked a community scope in the feed's scope sheet, or cleared
	 * it (`null` = anywhere in the metro).
	 */
	setScope: (pick: { unitId: string; name: string } | null) => void;
	/**
	 * You-tab "Bring back": undo one recorded verdict and let the card be
	 * composed into the deck again — a hidden card is no longer hidden. The
	 * verdict itself can only be undone while the list still holds it. The
	 * place stays in RECENT, seen and with no verdict (phase822).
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

/** A RECENT row with its verdict, as the reducers that undo it want it. */
function recorded(entry: RecentEntry, verdict: SwipeVerdict): RevertibleSwipe {
	return {
		id: entry.id,
		kind: entry.kind,
		verdict,
		...(entry.geoUnitId ? { geoUnitId: entry.geoUnitId } : {}),
		...(entry.weight !== undefined ? { weight: entry.weight } : {}),
	};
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
			hiddenIds: [],
			sessionN: 0,
			hydrated: false,

			recordSwipe: (card, verdict, at, engagement) => {
				const signals = applySwipe(
					get().signals,
					card,
					verdict,
					engagement,
					at,
				);
				// `null` for the kinds the You tab does not list (§1.8: an answer
				// is not revertible), so nothing unrevertible reaches RECENT.
				// The entry snapshots the same weight `applySwipe` used, so a
				// "Bring back" subtracts what was actually added.
				const entry = recentEntryFor(
					card,
					verdict,
					at,
					swipeWeight(engagement?.dwellMs),
				);
				set((s) => ({
					signals,
					lastSwipeAt: at,
					swipedThisRun: [...s.swipedThisRun, card.id],
					...(entry ? { recent: pushRecent(s.recent, entry) } : {}),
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

			recordShown: (card, at) => {
				const entry = recentEntryFor(card, undefined, at);
				if (entry) set((s) => ({ recent: pushRecent(s.recent, entry) }));
			},

			hide: (card, at, engagement) => {
				const signals = get().recordSwipe(card, "left", at, engagement);
				set((s) => ({
					hiddenIds: s.hiddenIds.includes(card.id)
						? s.hiddenIds
						: [...s.hiddenIds, card.id],
				}));
				return signals;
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

			setVerdict: (place, verdict, at) =>
				set((s) => {
					const before = s.recent.find((e) => e.id === place.id);
					const cleared = before?.verdict
						? revertSwipe(s.signals, recorded(before, before.verdict))
						: s.signals;
					const entry: RecentEntry = { ...place, verdict, at };
					const hidden = s.hiddenIds.filter((x) => x !== place.id);
					return {
						signals: applyRecorded(cleared, recorded(entry, verdict)),
						recent: pushRecent(s.recent, entry),
						hiddenIds: verdict === "left" ? [...hidden, place.id] : hidden,
						seenIds: s.seenIds.includes(place.id)
							? s.seenIds
							: [...s.seenIds, place.id],
					};
				}),

			skipLayer: (layer) =>
				set((s) => ({ signals: applySkipLayer(s.signals, layer) })),

			setScope: (pick) =>
				set((s) => ({ signals: applyScope(s.signals, pick) })),

			bringBack: (id) =>
				set((s) => {
					const hiddenIds = s.hiddenIds.filter((x) => x !== id);
					const entry = s.recent.find((e) => e.id === id);
					if (!entry?.verdict) {
						return hiddenIds.length === s.hiddenIds.length ? s : { hiddenIds };
					}
					const { verdict, weight: _weight, ...seen } = entry;
					return {
						hiddenIds,
						signals: revertSwipe(s.signals, recorded(entry, verdict)),
						// Dropping the id from `seenIds` is what actually brings the
						// card back: the composer dedupes against it, so until it is
						// gone the engine will not emit the card again.
						seenIds: s.seenIds.filter((x) => x !== id),
						// Still a place the buyer saw — in its place, with no verdict.
						recent: s.recent.map((e) => (e.id === id ? seen : e)),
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
					hiddenIds: [],
					lastSwipeAt: undefined,
				}),
		}),
		{
			name: "percho-v3:feed-session:v1",
			storage: createJSONStorage(() => AsyncStorage),
			// `lastSwipeAt` is intentionally NOT persisted: a dt_since_prev_swipe
			// spanning an app restart would report hours of "hesitation".
			partialize: (s) => ({
				signals: s.signals,
				seenIds: s.seenIds,
				seenListingIds: s.seenListingIds,
				recent: s.recent,
				hiddenIds: s.hiddenIds,
				sessionN: s.sessionN,
			}),
			onRehydrateStorage: () => () => {
				useFeedSession.setState({ hydrated: true });
			},
		},
	),
);
