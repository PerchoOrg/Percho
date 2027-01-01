/**
 * The pure signal reducers: the ONLY way signal state changes, so every downstream question (has this city focused?
 * which communities are liked?) is answered by reading one immutable structure
 * rather than by re-deriving from an event log.
 *
 * 2026-08-15: the funnel's preference machinery (intent, budget band, dims,
 * trade-off records, insight agree/reject) went out with the ask / challenge /
 * insight / milestone cards. What remains is geo focus, likes, and the
 * questions' answers.
 *
 * A place can be LIKED and not turned down (phase1586; owner, 2026-12-30:
 * 「对于所有的卡片，不存在强制不喜欢的这个选项，也就不存在把它们从任何地方抹去」).
 * Every swipe to the left counted against a place until phase414, and a
 * thumbs-down after it; `voidDowns` takes what they left behind out of a phone
 * and an account.
 *
 * Pure: no store reads, no Date.now(), no Math.random(). `dtMs` and other
 * clock-dependent telemetry are the caller's to supply (see `events.ts`).
 */
import type { FeedCardV3, SwipeVerdict, TradeoffCardV3 } from "./card-types";
import type { GeoLevel } from "./geo-unit";

export interface GeoSignal {
	unitId: string;
	level: GeoLevel;
	/** Sum of weights; a like contributes 1. */
	right: number;
	/** Cards left almost at once (`applySkip`), the one thing said against a city. */
	left: number;
}

/**
 * One answered trade-off, as a FACT rather than a weight.
 *
 * ── Why not just bump `dims` (2026-08-29) ───────────────────────────────────
 *
 * The old `+1 / −0.5` bump was not invertible: given `dims` you cannot say what
 * the buyer was asked or what they picked. Worse, 22 of the v2 bank's 32
 * questions have no `dim` and no `SideMatch` yet — freezing a weight at vote
 * time would make those answers permanently worthless.
 *
 * Recording the CHOICE instead means the matchers are read at ranking time from
 * `content.ts`. `SignalState` is persisted (zustand + AsyncStorage), so the day
 * a question gains a `match` — when the MLS mirror lands `lot_size`, `stories`,
 * `hoa` — every answer already given starts ranking retroactively, with no
 * migration and no code change here.
 */
export interface TradeoffAnswer {
	/** The question's axis. One per session, by the bank's own rule. */
	axis: string;
	/** Which question, so its sides can be re-read as the bank grows. */
	cardId: string;
	chose: "left" | "right";
	/**
	 * The figure a dealt-time side stood for — the budget question's
	 * "Around $675K" (phase427). Absent for every other question.
	 */
	value?: number;
	/**
	 * The figure the door NOT chosen stood for (phase741), kept so the answer
	 * can be turned round on the You tab without the card.
	 */
	otherValue?: number;
	/**
	 * The side of town chosen and the one passed over — the `to-side`
	 * question's two highways, named when it was dealt (phase741).
	 */
	pick?: string;
	pass?: string;
	/**
	 * A list question's answer (phase759): the option's id, and its words as
	 * the card showed them — a city's name is filled in when the card is dealt,
	 * so the bank cannot say it later. `chose` is then "left" and means nothing.
	 */
	option?: string;
	said?: string;
	/** When it was answered, epoch ms (phase427). Absent on older answers. */
	at?: number;
}

export interface SignalState {
	geo: readonly GeoSignal[];
	/** Preference dimension scores, fed by trade-off swipes (§1.6). */
	dims: Readonly<Record<string, number>>;
	likedCommunityIds: readonly string[];
	likedListingIds: readonly string[];
	/** Total swipes in the current session — telemetry for `stage_advance`. */
	swipesInStage: number;
	/**
	 * Trade-off cards answered, lifetime. The You tab's persona subtitle
	 * ("Shaped by N likes · M trade-offs") needs the count and it cannot be
	 * recovered from `dims` (the +1/−0.5 bumps are not invertible). Optional:
	 * state persisted before this field existed rehydrates without it.
	 */
	tradeoffCount?: number;
	/**
	 * Every trade-off answered, newest last. Drives `rankListings` — see
	 * `TradeoffAnswer`. Optional: state persisted before this field existed
	 * rehydrates without it.
	 */
	answers?: readonly TradeoffAnswer[];
	/**
	 * The buyer's explicit community scope, chosen in the feed's scope sheet
	 * (phase140). Distinct from `geo`, which is what SWIPES inferred: one is a
	 * statement, the other an observation, and collapsing them would make an
	 * explicit pick indistinguishable from a run of right-swipes.
	 *
	 * `name` is carried alongside the id because the crumb has to render before
	 * the pool that could resolve the id has loaded.
	 *
	 * Optional: state persisted before this field existed rehydrates without it,
	 * which reads as "no scope picked" — the correct default.
	 */
	scope?: { unitId: string; name: string };
	/**
	 * Cities hearted on their OWN card (phase425), by unit id. `geo` cannot say
	 * this: a city's tally also rises with every one of its communities liked.
	 * The ranking lifts a liked city's neighbourhoods as the next step down
	 * (`place-score.ts`). Optional: older state rehydrates without it.
	 */
	likedAreaIds?: readonly string[];
	/**
	 * What looking into a card was worth, by card id (phase425): the sum of
	 * `INTEREST_WEIGHTS` for what the buyer did with it, less `SKIP_WEIGHT` if
	 * they left it at once. Held between `INTEREST_FLOOR` and 1 — looking is
	 * never worth more than a like.
	 *
	 * A FACT keyed by card, like `answers`: the place's price and character
	 * are read at ranking time, so nothing here goes stale. Optional: older
	 * state rehydrates without it.
	 */
	interest?: Readonly<Record<string, number>>;
	/**
	 * How many times each question was swiped past unanswered (phase427). Once
	 * and it may come back in a later session; twice and it is not asked
	 * again. Optional: older state rehydrates without it.
	 */
	questionSkips?: Readonly<Record<string, number>>;
}

export const EMPTY_SIGNALS: SignalState = {
	geo: [],
	dims: {},
	likedCommunityIds: [],
	likedListingIds: [],
	swipesInStage: 0,
};

function bump(
	map: Readonly<Record<string, number>>,
	key: string,
	delta: number,
): Record<string, number> {
	return { ...map, [key]: (map[key] ?? 0) + delta };
}

function addGeo(
	geo: readonly GeoSignal[],
	unitId: string,
	level: GeoLevel,
	way: "right" | "left",
	weight: number,
): GeoSignal[] {
	const idx = geo.findIndex((g) => g.unitId === unitId);
	const delta =
		way === "right" ? { right: weight, left: 0 } : { right: 0, left: weight };
	if (idx === -1) {
		return [...geo, { unitId, level, right: delta.right, left: delta.left }];
	}
	const next = [...geo];
	const cur = next[idx];
	if (!cur) return next;
	next[idx] = {
		...cur,
		right: cur.right + delta.right,
		left: cur.left + delta.left,
	};
	return next;
}

function withoutId(ids: readonly string[], id: string): string[] {
	return ids.filter((x) => x !== id);
}

/**
 * How much attention the swipe carried, when the caller knows.
 *
 * `dwellMs` is time-on-card — in practice the interval since the previous
 * swipe, which also folds in a detail-page visit made from the card. That is
 * the point: a flick past a card and a like after twenty seconds of watching
 * its tour are not the same statement, and the geo tallies were counting them
 * identically.
 */
export interface SwipeEngagement {
	dwellMs?: number;
}

/** Dwell past this adds nothing more — the buyer went to make coffee. */
export const DWELL_SATURATION_MS = 30_000;
const WEIGHT_MIN = 0.5;
const WEIGHT_MAX = 2;

/**
 * Attention → tally weight, linear from 0.5 (instant flick) to 2 (half a
 * minute of engagement), 1 when the caller has no dwell to offer — so every
 * existing call site and every persisted tally keeps its old meaning.
 *
 */
export function swipeWeight(dwellMs?: number): number {
	if (dwellMs === undefined || dwellMs < 0) return 1;
	const t = Math.min(dwellMs, DWELL_SATURATION_MS) / DWELL_SATURATION_MS;
	return WEIGHT_MIN + (WEIGHT_MAX - WEIGHT_MIN) * t;
}

/** A question answered by one of its two doors (§1.6). */
export function applySwipe(
	signals: SignalState,
	card: TradeoffCardV3,
	verdict: SwipeVerdict,
	/** When, epoch ms — kept with the answer. */
	at?: number,
): SignalState {
	// A trade-off is a preference statement: the chosen side boosts its
	// dim, the discarded side is softly downweighted (§1.6).
	const chosen = verdict === "right" ? card.right : card.left;
	const discarded = verdict === "right" ? card.left : card.right;
	let next: SignalState = {
		...signals,
		swipesInStage: signals.swipesInStage + 1,
		tradeoffCount: (signals.tradeoffCount ?? 0) + 1,
		answers: [
			...(signals.answers ?? []),
			{
				axis: card.axis,
				cardId: card.id,
				chose: verdict === "right" ? "right" : "left",
				...(chosen.place?.field === "priceNear" &&
				chosen.place.value !== undefined
					? { value: chosen.place.value }
					: {}),
				...(discarded.place?.field === "priceNear" &&
				discarded.place.value !== undefined
					? { otherValue: discarded.place.value }
					: {}),
				...(chosen.place?.field === "corridor" &&
				chosen.place.value !== undefined
					? { pick: chosen.place.value }
					: {}),
				...(discarded.place?.field === "corridor" &&
				discarded.place.value !== undefined
					? { pass: discarded.place.value }
					: {}),
				...(at !== undefined ? { at } : {}),
			},
		],
	};
	/*
	 * Most of the v2 bank (2026-08-29) carries no `dim`: "One level /
	 * Two stories" is a measurable property of the house, not one of the
	 * eleven lifestyle dims. The vote is still COUNTED — it is what the
	 * axis-repeat rule reads — but nothing is bumped, because inventing a dim for it would record a preference
	 * the buyer never expressed.
	 */
	if (chosen.dim !== undefined) {
		next = { ...next, dims: bump(next.dims, chosen.dim, 1) };
	}
	if (discarded.dim !== undefined && discarded.dim !== chosen.dim) {
		next = { ...next, dims: bump(next.dims, discarded.dim, -0.5) };
	}
	return next;
}

/**
 * What a look inside a card adds to its place's tally: half a like.
 */
export const INTEREST_WEIGHT = 0.5;

/**
 * What each way of looking into a card is worth, a like being 1 (phase425).
 *
 * Sharing a place is the strongest thing short of the heart. Opening its
 * page, one of its figures, its own deck or its map is half a like, as
 * phase414 set it. Watching the film through is the weakest: it is the one a
 * buyer can do by putting the phone down.
 */
export const INTEREST_WEIGHTS = {
	share: 2 / 3,
	explore: INTEREST_WEIGHT,
	figure: INTEREST_WEIGHT,
	deck: INTEREST_WEIGHT,
	map: INTEREST_WEIGHT,
	watched: 1 / 3,
} as const;

export type InterestKind = keyof typeof INTEREST_WEIGHTS;

/** Leaving a card within two seconds: a sixth of a like, against. */
export const SKIP_WEIGHT = 1 / 6;
const INTEREST_FLOOR = -0.5;

function cardUnit(card: FeedCardV3): { id: string; level: GeoLevel } | null {
	return card.kind === "area"
		? { id: card.unit.id, level: card.unit.level }
		: (card.kind === "community" || card.kind === "listing") && card.geoUnitId
			? { id: card.geoUnitId, level: "city" as const }
			: null;
}

function addInterest(
	interest: Readonly<Record<string, number>> | undefined,
	cardId: string,
	delta: number,
): Record<string, number> {
	const now = (interest?.[cardId] ?? 0) + delta;
	return { ...interest, [cardId]: Math.max(INTEREST_FLOOR, Math.min(1, now)) };
}

/**
 * Interest short of a like (phase414): the buyer watched a film to its end,
 * opened the card's Explore page, or went into the place's own deck.
 *
 * Since phase414 a swipe only turns the page, so the heart is the only verdict —
 * and a buyer taps it far less often than they used to swipe. Without this the ranking would hear almost nothing. It credits the
 * card's PLACE, and since phase425 the card itself (`interest`), so that the
 * place's price and character count as well as its city. The liked lists stay
 * what the buyer said with the heart, and nothing here counts as a swipe
 * (`swipesInStage`).
 */
export function applyInterest(
	signals: SignalState,
	card: FeedCardV3,
	weight: number = INTEREST_WEIGHT,
): SignalState {
	if (card.kind === "tradeoff") return signals;
	const unit = cardUnit(card);
	return {
		...signals,
		...(unit
			? { geo: addGeo(signals.geo, unit.id, unit.level, "right", weight) }
			: {}),
		interest: addInterest(signals.interest, card.id, weight),
	};
}

/**
 * The buyer left a card almost as soon as it came up (phase425). The weakest
 * signal there is, and a negative one, so it is small: six of these weigh
 * what one like does, and the ranking halves it again (`place-score.ts`).
 */
export function applySkip(signals: SignalState, card: FeedCardV3): SignalState {
	if (card.kind === "tradeoff") return signals;
	const unit = cardUnit(card);
	return {
		...signals,
		...(unit
			? { geo: addGeo(signals.geo, unit.id, unit.level, "left", SKIP_WEIGHT) }
			: {}),
		interest: addInterest(signals.interest, card.id, -SKIP_WEIGHT),
	};
}

/**
 * A question swiped past without an answer (phase427): counted, so that it can
 * come back once and then stops (`generate-feed.ts`). Says nothing about the
 * places — not answering is not a preference.
 */
export function applyQuestionSkip(
	signals: SignalState,
	questionId: string,
): SignalState {
	const skips = signals.questionSkips ?? {};
	return {
		...signals,
		questionSkips: { ...skips, [questionId]: (skips[questionId] ?? 0) + 1 },
	};
}

/**
 * A list question answered (phase759): one of its options tapped. Counted as
 * a question answered, as a door is; it bumps no lifestyle dim.
 */
export function applyOption(
	signals: SignalState,
	card: TradeoffCardV3,
	optionId: string,
	at?: number,
): SignalState {
	const option = card.options?.find((o) => o.id === optionId);
	if (option === undefined) return signals;
	return {
		...signals,
		swipesInStage: signals.swipesInStage + 1,
		tradeoffCount: (signals.tradeoffCount ?? 0) + 1,
		answers: [
			...(signals.answers ?? []).filter((a) => a.cardId !== card.id),
			{
				axis: card.axis,
				cardId: card.id,
				chose: "left",
				option: option.id,
				said: option.label,
				...(at !== undefined ? { at } : {}),
			},
		],
	};
}

/**
 * An answer taken back on the You tab (phase741): the question is open again
 * and may be asked. Its skips are forgotten with it — the buyer has just said
 * the question matters to them.
 */
export function removeAnswer(
	signals: SignalState,
	cardId: string,
): SignalState {
	const answers = (signals.answers ?? []).filter((a) => a.cardId !== cardId);
	const { [cardId]: _skipped, ...questionSkips } = signals.questionSkips ?? {};
	return { ...signals, answers, questionSkips };
}

/**
 * An answer turned to the other door on the You tab (phase741). The figure or
 * the highway each door stood for goes round with it; an answer recorded
 * before those were kept (the budget's other figure) cannot be turned, and is
 * returned as it is — the page offers Remove for it.
 */
export function flipAnswer(
	signals: SignalState,
	cardId: string,
	at?: number,
): SignalState {
	return {
		...signals,
		answers: (signals.answers ?? []).map((a) => {
			if (a.cardId !== cardId) return a;
			if (a.value !== undefined && a.otherValue === undefined) return a;
			// A list question has no other door.
			if (a.option !== undefined) return a;
			const { value, otherValue, pick, pass, at: _was, ...rest } = a;
			return {
				...rest,
				chose: a.chose === "left" ? "right" : "left",
				...(otherValue !== undefined ? { value: otherValue } : {}),
				...(value !== undefined ? { otherValue: value } : {}),
				...(pass !== undefined ? { pick: pass } : {}),
				...(pick !== undefined ? { pass: pick } : {}),
				...(at !== undefined ? { at } : {}),
			};
		}),
	};
}

/**
 * The You tab's evidence correction (05 §5.3): "Still true? → No, remove"
 * drops the dim's accumulated weight outright. Removal, not decrement — the
 * buyer said the observation is wrong, and a wrong observation at half
 * strength is still wrong.
 */
export function applyDimRemoval(
	signals: SignalState,
	dim: string,
): SignalState {
	if (!(dim in signals.dims)) return signals;
	const dims = { ...signals.dims };
	delete dims[dim];
	return { ...signals, dims };
}

/**
 * The buyer picked a community scope in the feed's scope sheet, or cleared it
 * ("Anywhere in metro Atlanta" → `null`).
 *
 * A SOFT scope, per §1.3: this records the pick and nothing else. What acts on
 * it is `preferScope` in `scope.ts`, which reorders the pool client-side — the
 * server query is deliberately untouched, so a city with no toured community
 * cannot empty the community slots.
 */
export function applyScope(
	signals: SignalState,
	pick: { unitId: string; name: string } | null,
): SignalState {
	if (pick === null) {
		const { scope: _dropped, ...rest } = signals;
		return rest;
	}
	return { ...signals, scope: pick };
}

/** A place given a heart, as the tallies need it: a card's, or a RECENT row's. */
export interface LikedPlace {
	id: string;
	kind: "listing" | "community" | "area";
	/** The unit the like credits: a place's city, or a city's own. */
	geoUnitId?: string;
	level?: GeoLevel;
	/**
	 * The attention the like carried (`swipeWeight`), so that taking it back
	 * subtracts what was added. Absent for entries recorded before weighting
	 * existed — those added exactly 1.
	 */
	weight?: number;
}

/** The heart: the place among the liked, and its city's tally. */
export function applyLike(
	signals: SignalState,
	place: LikedPlace,
): SignalState {
	const cleared = withoutLike(signals, place);
	return {
		...cleared,
		...(place.kind === "community"
			? { likedCommunityIds: [...cleared.likedCommunityIds, place.id] }
			: place.kind === "listing"
				? { likedListingIds: [...cleared.likedListingIds, place.id] }
				: place.geoUnitId !== undefined
					? {
							likedAreaIds: [...(cleared.likedAreaIds ?? []), place.geoUnitId],
						}
					: {}),
		...(place.geoUnitId !== undefined
			? {
					geo: addGeo(
						signals.geo,
						place.geoUnitId,
						place.level ?? "city",
						"right",
						place.weight ?? 1,
					),
				}
			: {}),
	};
}

/** The heart taken back: exactly what `applyLike` recorded for this place. */
export function revertLike(
	signals: SignalState,
	place: LikedPlace,
): SignalState {
	return {
		...withoutLike(signals, place),
		...(place.geoUnitId !== undefined
			? { geo: subtractGeo(signals.geo, place.geoUnitId, place.weight ?? 1) }
			: {}),
	};
}

/** The place out of the liked list of its kind. */
function withoutLike(signals: SignalState, place: LikedPlace): SignalState {
	if (place.kind === "community") {
		return {
			...signals,
			likedCommunityIds: withoutId(signals.likedCommunityIds, place.id),
		};
	}
	if (place.kind === "listing") {
		return {
			...signals,
			likedListingIds: withoutId(signals.likedListingIds, place.id),
		};
	}
	return place.geoUnitId !== undefined && signals.likedAreaIds
		? {
				...signals,
				likedAreaIds: withoutId(signals.likedAreaIds, place.geoUnitId),
			}
		: signals;
}

/**
 * `addGeo`'s inverse. Clamped at zero and the entry dropped when both counters
 * reach it, so repeated reverts cannot drive a unit negative and a fully
 * reverted unit leaves no trace to rank on.
 */
function subtractGeo(
	geo: readonly GeoSignal[],
	unitId: string,
	weight: number,
): GeoSignal[] {
	const idx = geo.findIndex((g) => g.unitId === unitId);
	if (idx === -1) return [...geo];
	const cur = geo[idx];
	if (!cur) return [...geo];
	const right = Math.max(0, cur.right - weight);
	const next = [...geo];
	if (right === 0 && cur.left === 0) {
		next.splice(idx, 1);
		return next;
	}
	next[idx] = { ...cur, right };
	return next;
}

export function geoSignalFor(
	signals: SignalState,
	unitId: string,
): GeoSignal | undefined {
	return signals.geo.find((g) => g.unitId === unitId);
}
