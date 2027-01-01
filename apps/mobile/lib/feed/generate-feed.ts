/**
 * `generateFeed` — the discovery composition engine.
 *
 * Pure and deterministic: same (stage, signals, pool, seen) in, same cards out.
 * That is what makes the whole funnel testable on Linux without a simulator,
 * and it is why this file takes a `rotate` cursor instead of calling Math.random.
 *
 * The engine's job is *ordering and rationing*, not authoring. Every card it
 * emits is either static content (`content.ts`) or a projection of a real pool
 * row. When the pool cannot fill a slot the slot degrades to another real card
 * — it never emits a placeholder.
 *
 * 2026-08-15: the funnel collapsed to a single unlocked stage 4 mix of the 4
 * surviving kinds (area / listing / community / trade-off). The ask,
 * challenge, insight and milestone machinery is gone.
 *
 * Pure: no react/react-native/expo/zustand imports.
 */
import type { PriorityWeights } from "@percho/shared/priorities";
import {
	type ItemFeatures,
	type Ranked,
	type ScoreContext,
	interleave,
	miles,
	placeMatches,
	spread,
} from "@percho/shared/recommend";
import { ATLANTA_AREA, isRegion } from "@percho/shared/regions";
import type { DimKey } from "@percho/shared/types";
import { areaOfUnit } from "../search/where-places";
import type {
	CommunityCardV3,
	DoorPhoto,
	FeedCardV3,
	FunnelStage,
	ListingCardV3,
	QuestionOptionV3,
	SideMatch,
	TradeoffCardV3,
	TradeoffSideV3,
} from "./card-types";
import { TRADEOFFS } from "./content";
import { citiesWithHomes, communityHeat, hasHomes } from "./for-sale";
import type { GeoLevel, GeoUnit } from "./geo-unit";
import { finestAvailableLevel, unitsAtLevel } from "./geo-unit";
import { isMetroArea, metroAreaCard } from "./metro-area";
import {
	NORTH_CITIES,
	NORTH_COMMUNITIES,
	NORTH_MIDDLE,
	isNorthern,
	northFirst,
	startsNorth,
} from "./north";
import {
	asks,
	asksTradeoff,
	conditionsOf,
	dealsHomes,
	missPenalty,
	openingPath,
	standingOf,
	strengthOf,
} from "./opening";
import {
	areaFeatures,
	communityFeatures,
	communityLookup,
	hasStatedForFeed,
	homeFeatures,
	scoreContext,
	scorePlace,
} from "./place-score";
import type { Slot } from "./ratios";
import { CITY_FILM_MIX, COMMUNITY_ONLY_MIX, STAGE_MIX } from "./ratios";
import {
	byStaleness,
	kindForFill,
	rhythmAllows,
	runLimitsFor,
	trailingRun,
} from "./rhythm";
import {
	type SearchSignals,
	citySearchMisses,
	citySearched,
	searchMisses,
	searchNarrows,
	searchedLift,
	settledBySearch,
} from "./search-signals";
import type { SignalState } from "./signals";
import { EMPTY_SIGNALS } from "./signals";

/** Server-supplied inventory. */
export interface FeedPool {
	geoUnits: readonly GeoUnit[];
	/**
	 * The metro areas with a film (phase1461), in the order the server sent
	 * them. Never among `geoUnits`: every reader of those takes a unit for a
	 * city. Absent from an older server, and from a place's own deck.
	 */
	areas?: readonly GeoUnit[];
	/**
	 * About where the phone is, by its network (phase1637): the cities near it
	 * are dealt first. Absent when the server could not tell.
	 */
	near?: { lat: number; lng: number } | undefined;
	listings: readonly ListingCardV3[];
	communities: readonly CommunityCardV3[];
	/**
	 * Up to three interior DETAIL photos per dimension, keyed by `DimKey`
	 * (`apps/web/lib/feed/dim-photos.ts`). Optional: an older server, or a page
	 * whose listings have no tagged photos, simply sends none and the trade-off
	 * card draws unlit doors.
	 */
	dimPhotos?: Readonly<Record<string, readonly DoorPhoto[]>>;
	/**
	 * The same detail photos keyed by ROOM TYPE (`pickRoomPhotos`), for the
	 * questions that name a room rather than one of the eleven dims. Up to six
	 * per room, because a side with a `match` filters them down here.
	 */
	roomPhotos?: Readonly<Record<string, readonly DoorPhoto[]>>;
	/**
	 * `/api/mobile/similar` — "buyers who liked yours also liked", 0..1 per
	 * listing id (`useCfScores`). The one cross-user signal in the ranking.
	 * Optional: offline, cold-start, or a buyer with no likes simply ranks
	 * without it.
	 */
	cfScores?: Readonly<Record<string, number>>;
}

export const EMPTY_POOL: FeedPool = {
	geoUnits: [],
	listings: [],
	communities: [],
};

export interface GenerateFeedInput {
	stage: FunnelStage;
	signals: SignalState;
	pool: FeedPool;
	/** Card ids already emitted this session; never re-emitted while fresh exists. */
	seenIds: readonly string[];
	count: number;
	/**
	 * Rotation cursor, so consecutive pages continue the mix table rather than
	 * restarting it. Pass the previous result's `nextRotate`.
	 */
	rotate?: number;
	/**
	 * `false` composes the communities-only deck (`COMMUNITY_ONLY_MIX`, or
	 * `CITY_FILM_MIX` once a city has a film) — the build without listings,
	 * `lib/listings-in-app.ts`. Defaults to `true`.
	 */
	listings?: boolean;
	/**
	 * What the buyer said matters, from the You tab (`state/priorities.ts`).
	 * Only a priority raised above its neutral default orders anything here
	 * (`place-score.ts`). Absent → nothing stated.
	 */
	priorities?: PriorityWeights;
	/**
	 * The filmed homes for sale (`useTestHomes`). The films deck deals one now
	 * and then to a buyer who said they are looking at homes or ready to buy
	 * (`opening.ts`), from the places still in their deck. Absent → none.
	 */
	homes?: readonly ListingCardV3[];
	/**
	 * What was chosen and typed in the Search tab (`search-signals.ts`): the
	 * places it names come first, and the questions it answered are not
	 * asked. Absent → nothing.
	 */
	search?: SearchSignals;
	/**
	 * The id of the card the deck opens on: the one in front when the app was
	 * last left (phase1637, `frontId` in `state/feed-session.ts`), seen or not.
	 * It takes the deck's first place and the rest is dealt as ever. Passed
	 * over when the pool no longer holds it.
	 */
	openOn?: string;
}

export interface GenerateFeedResult {
	cards: readonly FeedCardV3[];
	nextRotate: number;
	/**
	 * True when every slot had to reuse already-seen content, i.e. the pool is
	 * exhausted and the caller should show the §1.9 terminal card.
	 */
	exhausted: boolean;
	/**
	 * Which ids were recycled rather than served fresh.
	 */
	loopedIds: readonly string[];
}

/** Picks the first unseen item, else null. Deterministic given the input order. */
function firstUnseen<T>(
	items: readonly T[],
	idOf: (item: T) => string,
	seen: ReadonlySet<string>,
	rotate: number,
): T | null {
	if (items.length === 0) return null;
	for (let i = 0; i < items.length; i++) {
		const item = items[(rotate + i) % items.length];
		if (item !== undefined && !seen.has(idOf(item))) return item;
	}
	return null;
}

/**
 * What a place brings beside the buyer's taste: up to 10 for being near and 8
 * for being a market (`GeoUnit.heat`, `communityHeat`). The cities since
 * phase1637 (owner, 2026-12-31: 「按照你建议的」 to near first and much sold,
 * 「要考虑一定的热度」), the communities since phase1641 (「跟 city 一样」). Until
 * then a buyer who had shown nothing got them by the alphabet and by row id.
 */
const NEAR_WEIGHT = 10;
const HEAT_WEIGHT = 8;
/** As near as can be, and not near at all. By network, a phone is placed to ten miles at best. */
const NEAR_MILES = 10;
const FAR_MILES = 100;

type Point = { lat: number; lng: number };

/**
 * What "near" is measured from: the places with a heart, and the phone only
 * while there are none. Someone in Atlanta who likes Bellevue is looking
 * around Seattle. A phone somewhere else, or nobody knows where, stands in
 * the north of Atlanta (phase1641, `north.ts`): that is what it is dealt.
 */
function nearFrom(
	pool: FeedPool,
	signals: SignalState,
	search?: SearchSignals,
): readonly Point[] {
	const liked = new Set([
		...(signals.likedAreaIds ?? []),
		...signals.likedCommunityIds,
	]);
	const points = [
		...[...pool.geoUnits, ...(pool.areas ?? [])].flatMap((u) =>
			liked.has(u.id) ? [u.centroid] : [],
		),
		...pool.communities.flatMap(({ id, lat, lng }) =>
			liked.has(id) && lat !== undefined && lng !== undefined
				? [{ lat, lng }]
				: [],
		),
	];
	if (points.length > 0) return points;
	const here =
		pool.areas?.some((a) => a.areaSlug === ATLANTA_AREA) &&
		!search?.filters.where.length &&
		(!pool.near || miles(pool.near, NORTH_MIDDLE) > FAR_MILES)
			? NORTH_MIDDLE
			: pool.near;
	return here ? [here] : [];
}

function standing(
	at: Point | undefined,
	heat: number,
	from: readonly Point[],
): number {
	const away = at
		? Math.min(...from.map((p) => miles(p, at)), FAR_MILES)
		: FAR_MILES;
	const share = (FAR_MILES - away) / (FAR_MILES - NEAR_MILES);
	return NEAR_WEIGHT * Math.min(1, share) + HEAT_WEIGHT * heat;
}

const pointOf = ({ lat, lng }: CommunityCardV3): Point | undefined =>
	lat !== undefined && lng !== undefined ? { lat, lng } : undefined;

/**
 * Soft geo ordering: a turned-down unit sinks but is never removed. What the
 * buyer asked for first, then the cities with homes for sale (`for-sale.ts`),
 * then the score: a city with a film is scored as its communities are
 * (`place-score.ts`), on top of its `standing`. Ties go by id, which keeps it
 * deterministic. The first few are of the north (`north.ts`).
 */
function rankGeoUnits(
	units: readonly GeoUnit[],
	score: ScoreContext,
	signals: SignalState,
	pool: FeedPool,
	search?: SearchSignals,
): GeoUnit[] {
	const areaOf = areaOfUnit(pool.areas);
	const from = nearFrom(pool, signals, search);
	const conditions = conditionsOf(signals.answers);
	const strength = strengthOf(signals.answers);
	const penalty = missPenalty(strength);
	const selling = citiesWithHomes(pool.communities);
	const rows = units.map((unit) => {
		const f = areaFeatures(unit);
		const missed = standingOf(f, conditions).misses;
		const outside = citySearchMisses(unit, search, areaOf(unit.id));
		const typed = citySearched(unit, search?.queries);
		return {
			unit,
			misses: (strength === "soft" ? 0 : missed) + outside,
			homes: typed > 0 || selling.has(unit.id),
			total:
				scorePlace(f, score).total +
				standing(unit.centroid, unit.heat ?? 0, from) -
				penalty * missed -
				SEARCH_MISS * outside +
				typed,
		};
	});
	rows.sort(
		(a, b) =>
			a.misses - b.misses ||
			Number(b.homes) - Number(a.homes) ||
			b.total - a.total ||
			(a.unit.id < b.unit.id ? -1 : 1),
	);
	const order = startsNorth(signals, search)
		? northFirst(rows, {
				north: (r) => isNorthern(r.unit.id),
				start: NORTH_CITIES,
				group: (r) => `${r.misses} ${r.homes}`,
			})
		: rows;
	return order.map((r) => r.unit);
}

/**
 * What a condition chosen in Search and missed takes off a place: as a
 * buyer's answer does, more than the whole scale — the places that meet them
 * come first — but nothing is removed (`search-signals.ts`).
 */
const SEARCH_MISS = missPenalty("strong");
/**
 * A home, for a buyer: one card in six, clear of every question position —
 * odd, and not the first film (phase786: it was the 2nd card while three
 * questions came first).
 */
const HOME_EVERY = 6;
const HOME_AT = 3;

/**
 * A buyer who has shown nothing is dealt the communities three dozen at a time,
 * the nearest and most sold of what is left, and each hand laid out so that two
 * in a row are far apart in place and price (`spread`): the first answer to a
 * place then says the most.
 */
const HAND = 36;

/**
 * The communities in the order the deck deals them (phase425).
 *
 * Scored by `place-score.ts`, then laid out by slot — seven that fit, three
 * near, two to explore (`interleave`) — because a deck that only ever dealt
 * the best fit would never show a buyer the place they did not know to want.
 * A buyer who has shown nothing gets the opening hands instead (`HAND`), and
 * until the first heart the north of Atlanta comes first (`north.ts`).
 *
 * `seen` is what the buyer has already been shown: those follow, best first,
 * and are what the deck loops through past the pool's end.
 */
function rankCommunities(
	pool: FeedPool,
	signals: SignalState,
	score: ScoreContext,
	seen: ReadonlySet<string>,
	knows: boolean,
	search?: SearchSignals,
): CommunityCardV3[] {
	const { communities } = pool;
	const areaOf = areaOfUnit(pool.areas);
	const from = nearFrom(pool, signals, search);
	// What the opening questions asked of a place, and how hard (`opening.ts`).
	const conditions = conditionsOf(signals.answers);
	const strength = strengthOf(signals.answers);
	const penalty = missPenalty(strength);
	// And what was chosen and typed in Search (`search-signals.ts`).
	const lift = searchedLift(communities, search?.queries);
	const outsideOf = searchMisses(communities, search, areaOf);
	const misses = new Map<string, number>();
	const ranked: Ranked<CommunityCardV3>[] = stableRank(
		communities.map((item) => {
			const features = communityFeatures(item);
			const missed = standingOf(features, conditions).misses;
			const outside = outsideOf(item);
			misses.set(item.id, (strength === "soft" ? 0 : missed) + outside);
			return {
				item,
				features,
				total:
					scorePlace(features, score).total +
					standing(pointOf(item), communityHeat(item), from) +
					scopeAffinity(signals, item.geoUnitId) * PLACE_SCOPE_SCALE -
					penalty * missed -
					SEARCH_MISS * outside +
					lift(item),
			};
		}),
		(r) => r.total,
	);
	/**
	 * Not yet seen before seen; among those, what was asked for, then the places
	 * with homes for sale or named in a search, each in the order laid out.
	 */
	const homes = (c: CommunityCardV3) => hasHomes(c) || lift(c) > 0;
	const sorted = (order: readonly CommunityCardV3[]) =>
		[...order].sort(
			(a, b) =>
				Number(seen.has(a.id)) - Number(seen.has(b.id)) ||
				(misses.get(a.id) ?? 0) - (misses.get(b.id) ?? 0) ||
				Number(homes(b)) - Number(homes(a)),
		);
	const north = startsNorth(signals, search);
	const before = communities.filter((c) => seen.has(c.id)).length;
	const dealt = (order: readonly CommunityCardV3[]) =>
		north
			? northFirst(sorted(order), {
					north: (c) => isNorthern(c.geoUnitId),
					start: NORTH_COMMUNITIES,
					before,
					group: (c) => `${seen.has(c.id)} ${misses.get(c.id)} ${homes(c)}`,
				})
			: sorted(order);
	if ((strength !== "soft" && conditions.length > 0) || searchNarrows(search)) {
		// Fit first, all of it: no slot is kept for something else.
		return dealt(ranked.map((r) => r.item));
	}
	if (knows) return dealt(interleave(ranked, score, seen));
	const rowOf = new Map(ranked.map((r) => [r.item.id, r]));
	const left = dealt(ranked.map((r) => r.item)).flatMap(
		(c) => rowOf.get(c.id) ?? [],
	);
	const hands: CommunityCardV3[] = [];
	// The northern ones are a hand of their own.
	let size = north ? Math.max(0, NORTH_COMMUNITIES - before) : HAND;
	while (left.length > 0) {
		hands.push(...spread(left.splice(0, size)));
		size = HAND;
	}
	return sorted(hands);
}

/**
 * Sort by score, ties keeping the POOL's order — `Array.prototype.sort` is
 * stable, so no explicit tie-break is needed.
 *
 * This replaces the old `a.id < b.id` tie-break, which was quietly the wrong
 * arbiter: on equal scores it reshuffled the list into uuid order, throwing
 * away both the server's newest-first ordering and `preferScope`'s partition
 * (the phase140 scope sheet reordered a pool that the very next sort un-ordered
 * whenever ranking ran). Input order IS deterministic — same pool, same result
 * — which is all the id comparison was there to guarantee.
 */
function stableRank<T>(items: readonly T[], score: (item: T) => number): T[] {
	return [...items].sort((a, b) => score(b) - score(a));
}

/**
 * The explicit scope pick, as a score — the §1.3 "soft ordering signal".
 *
 * Worth more than every inferred signal combined (community ±4/−2, geo ±3,
 * dims ±8, profile ≤4 — max 19) because it is the one thing the buyer SAID
 * rather than something we observed; and less than the ±100 swipe demotions,
 * because a scope narrows a search and a thumb decides a house. Without this
 * term the scope only lived in `preferScope`'s pool reorder, which any ranked
 * sort promptly discarded.
 */
const SCOPE_BOOST = 20;
/**
 * The same rule on the place score's scale, where everything inferred sums to
 * 95 rather than 19: the pick is still worth more than all of it.
 */
const PLACE_SCOPE_SCALE = 6;

function scopeAffinity(
	signals: SignalState,
	unitId: string | undefined,
): number {
	if (signals.scope === undefined || unitId === undefined) return 0;
	return unitId === signals.scope.unitId ? SCOPE_BOOST : 0;
}

/**
 * The homes in the order the deck deals them (phase459): the shared score
 * (`@percho/shared/recommend`) — the same table the server ranks a page by —
 * plus "buyers who liked yours also liked" (`cfScores`), the one cross-user
 * term, worth up to 15 as the design has it.
 *
 * It replaced phase303's ledger of its own (+4 for a liked community, a city
 * tally capped at 3, a liked-home profile of price, size, beds and the
 * vision tagger's style). The score covers the first three as `level`,
 * `place`, `price` and `tags`. The style is dropped on purpose: it came from
 * running a model over listing photos, which the FMLS agreement (§3.7) rules
 * out for FMLS listings.
 */
const CF_WEIGHT = 15;
/** An already-liked home is out of the way whatever else it scores. */
const HOME_LIKED = -1000;

function rankListings(
	pool: FeedPool,
	signals: SignalState,
	score: ScoreContext,
): ListingCardV3[] {
	const liked = new Set(signals.likedListingIds);
	const community = communityLookup(pool.communities);
	const total = new Map(
		pool.listings.map((l) => [
			l.id,
			(liked.has(l.id) ? HOME_LIKED : 0) +
				scorePlace(homeFeatures(l, community(l.communityId)), score).total +
				CF_WEIGHT * (pool.cfScores?.[l.id] ?? 0) +
				scopeAffinity(signals, l.geoUnitId) * PLACE_SCOPE_SCALE,
		]),
	);
	return stableRank(pool.listings, (l) => total.get(l.id) ?? 0);
}

/**
 * The stage's slot table. Stage is pinned at 4 post-collapse, so this is
 * effectively the single mix.
 */
export function mixFor(stage: FunnelStage, _level: GeoLevel | null): Slot[] {
	return [...STAGE_MIX[stage]];
}

interface FillContext {
	stage: FunnelStage;
	signals: SignalState;
	pool: FeedPool;
	seen: Set<string>;
	level: GeoLevel | null;
	geoRanked: readonly GeoUnit[];
	/** The metro areas, as the server ordered them (`FeedPool.areas`). */
	areas: readonly GeoUnit[];
	communityRanked: readonly CommunityCardV3[];
	listingRanked: readonly ListingCardV3[];
	/**
	 * Whether the place ranking is worth reading from the top — the buyer has
	 * done or said something (`knowsBuyer`). False → rotation, as before.
	 */
	knows: boolean;
	/** The place score's context — the place questions read it too. */
	score: ScoreContext;
	/** The questions Search has answered (`settledBySearch`): not asked. */
	settled: ReadonlySet<string>;
	loopedIds: string[];
	/**
	 * When each card was last dealt: its last place in the caller's `seenIds`
	 * (oldest first, the deck's own ids at the end), then this composition's
	 * own cards. What the loop reads to hand back the card shown longest ago.
	 */
	lastDealt: Map<string, number>;
}

/** How many plates a door shows at most. The server's `DIM_PICKS`, client-side. */
const DOOR_PLATES = 3;

/**
 * The photographs behind one trade-off door.
 *
 * Never a listing hero (owner 2026-08-29 — a front-elevation shot cannot say
 * "move-in ready"). Three sources, in order:
 *
 *   1. `pool.dimPhotos[dim]` — up to three INTERIOR room photos the server
 *      matched to the dimension, with the tagger's sentence for each frame.
 *   2. COMMUNITY heroes, for the dims that describe a PLACE — a tour poster is
 *      a real photograph of the neighbourhood.
 *   3. `pool.roomPhotos[room]` — for a side that names a room instead of a dim.
 *      See `side.rooms` in `card-types.ts`.
 *
 * ── Three posters, not one (2026-09-12) ─────────────────────────────────────
 *
 * A place door used to take exactly ONE community poster while a room door took
 * three, so every question pairing a place dim against a room dim levelled to
 * one plate a side. Three posters from three different neighbourhoods make the
 * same argument three kitchens do: the door is about WALKABLE PLACES, not about
 * that one neighbourhood. The live pool carries 6 walkable / 8 trails / 27
 * quiet communities with a poster, so three is reachable for every place dim
 * the bank asks about.
 */
function placePhotosForDim(
	ctx: FillContext,
	dim: DimKey,
	taken: ReadonlySet<string>,
): DoorPhoto[] {
	const out: DoorPhoto[] = [];
	for (const row of ctx.communityRanked) {
		if (out.length === DOOR_PLATES) break;
		if (row.dims?.includes(dim) !== true) continue;
		if (row.heroUrl === "" || taken.has(row.heroUrl)) continue;
		out.push({ url: row.heroUrl });
	}
	return out;
}

function median(values: readonly number[]): number | undefined {
	if (values.length === 0) return undefined;
	const s = [...values].sort((a, b) => a - b);
	const mid = Math.floor(s.length / 2);
	return s.length % 2 === 1
		? (s[mid] as number)
		: ((s[mid - 1] as number) + (s[mid] as number)) / 2;
}

interface PoolMedians {
	sqft?: number;
	price?: number;
	sqftPerBed?: number;
}

/** The thresholds an `aboveMedian` / `belowMedian` match is measured against. */
function poolMedians(listings: readonly ListingCardV3[]): PoolMedians {
	const sqft: number[] = [];
	const price: number[] = [];
	const perBed: number[] = [];
	for (const row of listings) {
		if (row.sqft !== undefined) sqft.push(row.sqft);
		if (row.price !== undefined) price.push(row.price);
		if (row.sqft !== undefined && row.beds !== undefined && row.beds > 0) {
			perBed.push(row.sqft / row.beds);
		}
	}
	const out: PoolMedians = {};
	const ms = median(sqft);
	const mp = median(price);
	const mb = median(perBed);
	if (ms !== undefined) out.sqft = ms;
	if (mp !== undefined) out.price = mp;
	if (mb !== undefined) out.sqftPerBed = mb;
	return out;
}

/** Does this listing fall on the side the match describes? */
function matchesSide(
	row: ListingCardV3,
	match: SideMatch,
	medians: PoolMedians,
): boolean {
	if (match.field === "yearBuilt") {
		if (row.yearBuilt === undefined) return false;
		return match.op === "gte"
			? row.yearBuilt >= match.value
			: row.yearBuilt <= match.value;
	}
	if (match.field === "beds") {
		if (row.beds === undefined) return false;
		return match.op === "gte"
			? row.beds >= match.value
			: row.beds <= match.value;
	}

	const field: keyof PoolMedians = match.field;
	const threshold = medians[field];
	if (threshold === undefined) return false;
	const value =
		match.field === "sqft"
			? row.sqft
			: match.field === "price"
				? row.price
				: row.sqft !== undefined && row.beds !== undefined && row.beds > 0
					? row.sqft / row.beds
					: undefined;
	if (value === undefined) return false;
	return match.op === "aboveMedian" ? value > threshold : value < threshold;
}

/** Is this listing on this side of the question? */
function onSide(
	row: ListingCardV3,
	side: TradeoffSideV3,
	medians: PoolMedians,
): boolean {
	// `match` first — it is a measured property of the house. `dim` second, for
	// the lifestyle questions that still key off the agent's prose.
	return side.match !== undefined
		? matchesSide(row, side.match, medians)
		: side.dim !== undefined
			? row.dims?.includes(side.dim) === true
			: false;
}

/**
 * How many homes in the pool fall on this side.
 *
 * NOT rendered — the card printed "18 homes · median $342,000" under each door
 * until the owner cut it on 2026-09-12 (「no need to show that, just asking
 * preference」). Kept on the card for the tests that check which homes a
 * side stands for; nothing ranks by it.
 */
function homesOnSide(
	ctx: FillContext,
	side: TradeoffSideV3,
	medians: PoolMedians,
): number {
	let homes = 0;
	for (const row of ctx.listingRanked) {
		if (onSide(row, side, medians)) homes += 1;
	}
	return homes;
}

/**
 * The photos for a side that names ROOMS rather than a dim.
 *
 * Two filters, both of them about honesty rather than looks:
 *
 *   · the side's own `match`, when it has one. "Newer build" is `yearBuilt >=
 *     2005`, so it may only draw rooms from homes that satisfy it — a 1974
 *     kitchen under that label is a lie the buyer would act on. A match that
 *     leaves nothing standing leaves the door UNLIT: there is no fallback to
 *     unfiltered rooms, because the unfiltered photo is the wrong photo.
 *   · one frame per home, across the whole door. Three views of one house is
 *     the anchoring `pickDimPhotos` was written to remove.
 */
function roomPhotosForSide(
	ctx: FillContext,
	side: TradeoffSideV3,
	taken: ReadonlySet<string>,
	medians: PoolMedians,
): DoorPhoto[] {
	const rooms = side.rooms ?? [];
	if (rooms.length === 0) return [];

	const byId = new Map(ctx.listingRanked.map((row) => [row.id, row]));
	const qualifies = (photo: DoorPhoto): boolean => {
		if (side.match === undefined) return true;
		const row =
			photo.listingId === undefined ? undefined : byId.get(photo.listingId);
		return row !== undefined && matchesSide(row, side.match, medians);
	};

	const out: DoorPhoto[] = [];
	const seenListings = new Set<string>();
	// Rooms are ordered best-first, so a door exhausts its most depictive room
	// before borrowing from the next one.
	for (const room of rooms) {
		for (const photo of ctx.pool.roomPhotos?.[room] ?? []) {
			if (out.length === DOOR_PLATES) return out;
			if (taken.has(photo.url)) continue;
			if (photo.listingId !== undefined && seenListings.has(photo.listingId))
				continue;
			if (!qualifies(photo)) continue;
			if (photo.listingId !== undefined) seenListings.add(photo.listingId);
			out.push(photo);
		}
	}
	return out;
}

/** Everything one door shows beyond its label. */
function lightSide(
	ctx: FillContext,
	side: TradeoffSideV3,
	taken: ReadonlySet<string>,
	medians: PoolMedians,
): TradeoffSideV3 {
	let photos: readonly DoorPhoto[] = [];
	if (side.dim !== undefined) {
		photos = (ctx.pool.dimPhotos?.[side.dim] ?? []).filter(
			(photo) => !taken.has(photo.url),
		);
		if (photos.length === 0) photos = placePhotosForDim(ctx, side.dim, taken);
	}
	// A side with no dim, or a dim this pool could light neither way, falls to
	// the rooms it names. Both are real photographs of the thing the label says.
	if (photos.length === 0)
		photos = roomPhotosForSide(ctx, side, taken, medians);

	const homes = homesOnSide(ctx, side, medians);
	return {
		...side,
		...(photos.length === 0 ? {} : { photos: photos.slice(0, DOOR_PLATES) }),
		...(homes === 0 ? {} : { homes }),
	};
}

/**
 * True when the pool has nothing a trade-off could stand on.
 *
 * A trade-off is the one card in the mix that is authored rather than projected
 * from a pool row, which historically made it the deck's escape hatch: with no
 * inventory the engine could fill every slot with questions. That is the
 * 39-card single-kind run `rhythm.test.ts` exists to prevent, and it is also
 * the wrong product answer — no inventory means the §1.9 terminal card, not an
 * interview.
 */
function poolIsBare(ctx: FillContext): boolean {
	return ctx.listingRanked.length === 0 && ctx.communityRanked.length === 0;
}

/**
 * Both doors show the SAME number of plates.
 *
 * Owner, on device 2026-08-29: 「sometimes the only 1 pic on one side, but 3
 * pics on the other side, is this by design?」 — it was not, it was an artifact.
 * Every source aims at three now, but a door can still come up short: a room
 * only two homes in the pool photographed (`office`, `garage`), a `match` that
 * only one home satisfies, or a frame lost to the other door's dedupe. Three
 * plates against one reads as a broken card, and worse, it makes the fuller
 * side look like the recommended answer.
 *
 * So the pair is levelled to the thinner side. A door with NO photograph is
 * left alone — an unlit field is a designed treatment, not a short stack, and
 * blanking a good side to match it would throw away the only picture the card
 * has.
 */
function evenPlates(
	left: TradeoffSideV3,
	right: TradeoffSideV3,
): [TradeoffSideV3, TradeoffSideV3] {
	const l = left.photos?.length ?? 0;
	const r = right.photos?.length ?? 0;
	if (l === 0 || r === 0 || l === r) return [left, right];
	const n = Math.min(l, r);
	return [
		{ ...left, photos: (left.photos ?? []).slice(0, n) },
		{ ...right, photos: (right.photos ?? []).slice(0, n) },
	];
}

/** Lights both doors. See `lightSide` and `evenPlates`. */
/**
 * A house question's doors as the deck would light them from `pool` — the
 * photographs each side would show, and how many homes fall on it — whether
 * or not the question would then be asked (it is asked only with both doors
 * pictured). For the door tests; the deck lights through the same code.
 */
export function lightHouseQuestion(
	pool: FeedPool,
	card: TradeoffCardV3,
	signals: SignalState = EMPTY_SIGNALS,
): TradeoffCardV3 {
	const score = scoreContext(signals, pool);
	return withLitDoors(
		{
			stage: 4,
			signals,
			pool,
			seen: new Set(),
			level: null,
			geoRanked: [],
			areas: [],
			communityRanked: rankCommunities(pool, signals, score, new Set(), false),
			listingRanked: rankListings(pool, signals, score),
			knows: false,
			score,
			settled: new Set(),
			loopedIds: [],
			lastDealt: new Map(),
		},
		card,
	);
}

function withLitDoors(ctx: FillContext, card: TradeoffCardV3): TradeoffCardV3 {
	const medians = poolMedians(ctx.listingRanked);
	const lit = lightSide(ctx, card.left, new Set(), medians);
	const other = lightSide(
		ctx,
		card.right,
		new Set((lit.photos ?? []).map((photo) => photo.url)),
		medians,
	);
	const [left, right] = evenPlates(lit, other);
	return { ...card, left, right };
}

/**
 * One question per axis, per session.
 *
 * A buyer who has answered "another bedroom / bigger rooms" learns nothing from
 * "room to spread out / less to keep up" — both are the same axis — and being
 * asked twice about one thing reads as an interrogation rather than a
 * conversation. Derived from `seen` rather than tracked separately so it
 * survives a deck rebuild.
 */
function axesAsked(seen: ReadonlySet<string>): Set<string> {
	const out = new Set<string>();
	for (const card of TRADEOFFS) {
		if (seen.has(card.id)) out.add(card.axis);
	}
	return out;
}

/**
 * A question the deck WITH homes may ask: not dealt yet, not answered (a
 * question is no longer kept in `seenIds`, phase427), and not the budget
 * question, whose figures only the place deck fills in.
 */
function askableForHomes(ctx: FillContext, card: TradeoffCardV3): boolean {
	if (ctx.seen.has(card.id) || ctx.settled.has(card.id)) return false;
	// Not a list question, which only the place deck's opening asks.
	if (card.options !== undefined || card.retired) return false;
	if (card.left.place?.field === "priceNear") return false;
	return !(ctx.signals.answers ?? []).some((a) => a.cardId === card.id);
}

// ─── Place questions (phase427) ──────────────────────────────────────────────

/**
 * Where in a deck the build without homes may ask:
 *
 *     3 5              the opening: why after the third film, and a buyer's
 *                      budget one film later
 *     10 14 18 …       a trade-off, or an opening question still open: three
 *                      places between two of them, never on the mix's city
 *                      slot (every fourth from 0)
 *
 * A visit opens on a film (phase1514; owner 2026-12-29, 「按照你说的做」 on
 * `/demos/content-first-v1`, which takes back his 「好」 of 2026-12-20 to two
 * question cards before the first film, phase1083): someone is asked why
 * they are here once they have seen what here is. From phase989 (2026-12-12,
 * 「全部」) all eight were asked in a row at the start; before that
 * (phase786–987) why was the first card, the budget came after the first
 * film and a trade-off every fourth card from the sixth.
 *
 * Whether a position does ask is `questionAt`'s: an open question is asked
 * there, and once none is, it is an ordinary card. Positions count from the
 * start of the deck, so a tail dealt again keeps its question where it was.
 */
export function isQuestionPosition(position: number): boolean {
	return (
		isOpeningPosition(position) ||
		(position >= FIRST_BETWEEN && position % 4 === 2)
	);
}

/** The opening's two places: why and the budget. Only an opening question is asked there. */
export const OPENING_AT: readonly number[] = [3, 5];
/** The first question position among the films after the opening. */
const FIRST_BETWEEN = 10;

function isOpeningPosition(position: number): boolean {
	return OPENING_AT.includes(position);
}

/**
 * A door shows at least this many pictures, and stands for at least this many
 * places, or the question is not asked. Places since phase741: a door with
 * hand-picked frames used to light with nothing behind it — "Golf, pool and
 * tennis" asked of a buyer whose budget holds no club.
 */
const SIDE_MIN = 2;
/** Once the budget is said or two likes place it, a question is weighed inside it. */
const PLAUSIBLE_PRICE_WEIGHT = 2;
/** "Inside the budget": within half again of the price the buyer is at, either way. */
const PLAUSIBLE_PRICE_SPAN = Math.log(1.5);
/** Fewer places than this and "where the buyer could land" is the whole catalogue again. */
const PLAUSIBLE_MIN = 8;
/** Swiped past this often, a question is not asked again. */
const SKIPS_MAX = 2;

/** "$675K", "$1.2M" — as the cards print a price. */
export function priceLabel(value: number): string {
	return value >= 1_000_000
		? `$${(value / 1_000_000).toFixed(2).replace(/\.?0+$/, "")}M`
		: `$${Math.round(value / 1000)}K`;
}

/**
 * The side-of-town question with its two highways: the two with the most
 * places on them, each door naming the cities along it. Null when the places
 * do not sit on two highways with enough on each.
 */
function sideCard(
	card: TradeoffCardV3,
	places: readonly ItemFeatures[],
	byId: ReadonlyMap<string, CommunityCardV3>,
): TradeoffCardV3 | null {
	const along = new Map<string, CommunityCardV3[]>();
	for (const f of places) {
		const c = f.kind === "community" ? byId.get(f.id) : undefined;
		if (!c || f.corridor === undefined) continue;
		along.set(f.corridor, [...(along.get(f.corridor) ?? []), c]);
	}
	const [a, b] = [...along]
		.filter(([, list]) => list.length >= SIDE_MIN)
		.sort((x, y) => y[1].length - x[1].length);
	if (!a || !b) return null;
	const cities = (list: readonly CommunityCardV3[]) => {
		const count = new Map<string, number>();
		for (const c of list) count.set(c.city, (count.get(c.city) ?? 0) + 1);
		return [...count]
			.sort((x, y) => y[1] - x[1])
			.slice(0, 3)
			.map(([city]) => city)
			.join(" · ");
	};
	const side = (
		base: TradeoffSideV3,
		[road, list]: [string, CommunityCardV3[]],
	) => ({
		...base,
		label: `Up ${road}`,
		support: cities(list),
		place: { field: "corridor" as const, value: road },
	});
	return { ...card, left: side(card.left, a), right: side(card.right, b) };
}

/**
 * Whether the likes already say which side of town: two or more on one
 * highway and none on another.
 */
function sideSettled(ctx: FillContext): boolean {
	const count = new Map<string, number>();
	const liked = new Set(ctx.signals.likedCommunityIds);
	for (const c of ctx.communityRanked) {
		if (!liked.has(c.id)) continue;
		const road = communityFeatures(c).corridor;
		if (road !== undefined) count.set(road, (count.get(road) ?? 0) + 1);
	}
	return count.size === 1 && ([...count.values()][0] ?? 0) >= SIDE_MIN;
}

function middle(values: readonly number[]): number | null {
	if (values.length === 0) return null;
	const s = [...values].sort((a, b) => a - b);
	const mid = s.length >> 1;
	const hi = s[mid] as number;
	return s.length % 2 ? hi : ((s[mid - 1] as number) + hi) / 2;
}

/** A side's second line from the places on it, when it names a figure to say. */
function withFigure(
	side: TradeoffSideV3,
	places: readonly ItemFeatures[],
): TradeoffSideV3 {
	if (side.figure === undefined) return side;
	const key = side.figure;
	const mid = middle(
		places.flatMap((f) => {
			const v = f[key];
			return v === undefined ? [] : [v];
		}),
	);
	if (mid === null) return side;
	const support =
		key === "lotAcres"
			? `Lots around ${mid < 0.1 ? mid.toFixed(2) : mid.toFixed(1)} acre`
			: key === "homeSqft"
				? `Homes around ${(Math.round(mid / 100) * 100).toLocaleString("en-US")} sq ft`
				: `Around $${Math.round(mid / 10) * 10}/mo`;
	return { ...side, support };
}

/**
 * The places a question is weighed among (phase741): where the buyer could
 * still land — inside the budget once it is known, off the side of town they
 * passed over. A split of the whole catalogue asks a $500K buyer about golf
 * clubs none of which they can afford. City films stay in: they are on no side
 * of most questions and cost nothing.
 */
function plausible(
	left: readonly ItemFeatures[],
	ctx: FillContext,
): readonly ItemFeatures[] {
	const price = ctx.score.taste.price;
	const passedBy = (ctx.signals.answers ?? []).find(
		(a) => a.pass !== undefined,
	)?.pass;
	const kept = left.filter((f) => {
		if (f.kind !== "community") return true;
		if (passedBy !== undefined && f.corridor === passedBy) return false;
		if (
			price !== undefined &&
			price.weight >= PLAUSIBLE_PRICE_WEIGHT &&
			f.price !== undefined &&
			Math.abs(Math.log(f.price) - price.centre) > PLAUSIBLE_PRICE_SPAN
		) {
			return false;
		}
		return true;
	});
	return kept.filter((f) => f.kind === "community").length >= PLAUSIBLE_MIN
		? kept
		: left;
}

// ─── The opening questions (phase759) ────────────────────────────────────────

/**
 * Whether the buyer has named a part of the metro, to either of the retired
 * questions that offered them (phase765–785). "Intown" is not one here: it is a reach from Midtown, and
 * leaves both highways open.
 */
function saidRegion(
	answers: readonly { axis: string; option?: string }[],
): boolean {
	return answers.some(
		(a) =>
			a.axis === "near" &&
			a.option !== undefined &&
			a.option !== "intown" &&
			isRegion(a.option),
	);
}

/** An opening question as it is dealt, or null when it cannot be asked. */
function dealOpener(
	ctx: FillContext,
	question: TradeoffCardV3,
): TradeoffCardV3 | null {
	if (question.options !== undefined) return question;
	// Two doors: both pictured, each from the places it stands for.
	const lm = question.left.place;
	const rm = question.right.place;
	if (lm === undefined || rm === undefined) return null;
	const onLeft: ItemFeatures[] = [];
	const onRight: ItemFeatures[] = [];
	for (const c of ctx.pool.communities) {
		const f = communityFeatures(c);
		if (placeMatches(f, lm, ctx.score)) onLeft.push(f);
		else if (placeMatches(f, rm, ctx.score)) onRight.push(f);
	}
	if (onLeft.length < SIDE_MIN || onRight.length < SIDE_MIN) return null;
	return withDoors(
		question,
		onLeft,
		onRight,
		new Map(ctx.pool.communities.map((c) => [c.id, c])),
	);
}

/**
 * The opening question to ask now, or none: the first on the buyer's path
 * (`openingPath`) not answered, not swiped past twice and not already in this
 * deck.
 */
function pickOpener(ctx: FillContext): TradeoffCardV3 | null {
	const answers = ctx.signals.answers ?? [];
	for (const question of openingPath(answers, ctx.settled)) {
		if (ctx.seen.has(question.id)) continue;
		if (answers.some((a) => a.cardId === question.id)) continue;
		if ((ctx.signals.questionSkips?.[question.id] ?? 0) >= SKIPS_MAX) continue;
		const card = dealOpener(ctx, question);
		if (card !== null) return card;
	}
	return null;
}

/** Whether the deck may ask now (`asks`): someone exploring once they like a place. */
function asksNow(ctx: FillContext): boolean {
	const { signals } = ctx;
	const when = asks(signals.answers);
	if (when !== "after-like") return when === "always";
	return (
		signals.likedCommunityIds.length > 0 ||
		signals.likedListingIds.length > 0 ||
		(signals.likedAreaIds?.length ?? 0) > 0
	);
}

/** The question for a question position (`isQuestionPosition`), or none. */
function questionAt(ctx: FillContext, position: number): TradeoffCardV3 | null {
	if (!asksNow(ctx)) return null;
	// In the opening's places only the opening questions; a trade-off waits
	// for its place among the films after them (phase1083).
	const opener = pickOpener(ctx);
	if (isOpeningPosition(position)) return opener;
	return opener ?? pickPlaceQuestion(ctx);
}

/**
 * A home for a buyer looking at homes (`dealsHomes`): the first not yet shown
 * whose neighbourhood is still in their deck, in the deck's own order.
 */
function pickHome(
	ctx: FillContext,
	homes: readonly ListingCardV3[],
): ListingCardV3 | null {
	const community = communityLookup(ctx.communityRanked);
	const rank = new Map(ctx.communityRanked.map((c, i) => [c.id, i]));
	let best: ListingCardV3 | null = null;
	let bestRank = Number.POSITIVE_INFINITY;
	for (const home of homes) {
		if (ctx.seen.has(home.id)) continue;
		const place = community(home.communityId);
		if (place === undefined) continue;
		const at = rank.get(place.id) ?? Number.POSITIVE_INFINITY;
		if (at < bestRank) {
			bestRank = at;
			best = home;
		}
	}
	return best;
}

/**
 * The place question to ask now, or none (`docs/design/recommendation.md` §6).
 *
 * A question is a general one about what the buyer wants (owner, 2026-11-30:
 * 「这个题是general的 帮助我们了解preference就行」), so it is open for as long
 * as we do not know the answer — no clock, no count:
 *
 *   · never an opening question — those have their own order (`pickOpener`);
 *   · never one answered, one swiped past twice, or one already in this deck;
 *   · never one the likes have already answered — a character question once
 *     its tag is settled;
 *   · never one whose doors cannot both be pictured (「但是要有图」);
 *   · never one that asks what another, already answered, asked (`asks`);
 *   · never one with fewer than two places on a side;
 *   · of the rest, the first by its `turn` (phase1635: the kind of home, then
 *     schools), and after those the one whose two sides split the places the
 *     buyer could still land on most evenly (`plausible`), so the answer
 *     moves the most.
 *
 * The places it is weighed against, and pictured from, are every place,
 * seen or not. They stand for the kind of place a door means;
 * they need not be the places still to come.
 */
function pickPlaceQuestion(ctx: FillContext): TradeoffCardV3 | null {
	const { signals, score } = ctx;
	const answers = signals.answers ?? [];

	const left = [
		...ctx.communityRanked.map(communityFeatures),
		...ctx.geoRanked.map(areaFeatures),
	];
	if (left.length === 0) return null;
	const settled = (tag: string) => Math.abs(score.taste.tags[tag] ?? 0) >= 2;

	const byId = new Map(ctx.communityRanked.map((c) => [c.id, c]));
	const among = plausible(left, ctx);
	// What has been asked already — answered, or dealt earlier in this deck.
	const asked = new Set(
		TRADEOFFS.flatMap((t) =>
			t.asks !== undefined &&
			(ctx.seen.has(t.id) || answers.some((a) => a.cardId === t.id))
				? [t.asks]
				: [],
		),
	);

	let best: TradeoffCardV3 | null = null;
	let bestGain = -1;
	// A question with a turn is asked before one without, the lower first.
	const ahead = (q: TradeoffCardV3, gain: number): boolean => {
		const turn = q.turn ?? Number.POSITIVE_INFINITY;
		const bestTurn = best?.turn ?? Number.POSITIVE_INFINITY;
		return turn === bestTurn ? gain > bestGain : turn < bestTurn;
	};
	for (const question of TRADEOFFS) {
		if (!question.places || ctx.seen.has(question.id)) continue;
		if (ctx.settled.has(question.id)) continue;
		// The opening questions are asked in their own order (`pickOpener`).
		if (question.first !== undefined || question.retired) continue;
		if (!asksTradeoff(answers, question.id)) continue;
		if (answers.some((a) => a.cardId === question.id)) continue;
		if ((signals.questionSkips?.[question.id] ?? 0) >= SKIPS_MAX) continue;
		if (question.asks !== undefined && asked.has(question.asks)) continue;

		// A question of three or four answers (phase968): weighed as a door
		// question is, answer by answer.
		if (question.options !== undefined) {
			const lit = litOptions(question, among, ctx.score, settled);
			if (lit !== null && ahead(question, lit.gain)) {
				bestGain = lit.gain;
				best = lit.card;
			}
			continue;
		}

		let card: TradeoffCardV3 | null = question;
		if (question.left.place?.field === "corridor") {
			// Not of someone who has said which part of Atlanta: the highways
			// are those parts.
			if (saidRegion(answers)) continue;
			if (sideSettled(ctx)) continue;
			card = sideCard(question, among, byId);
			if (card === null) continue;
		}
		const lm = card.left.place;
		const rm = card.right.place;
		if (lm === undefined || rm === undefined) continue;
		if (
			[lm, rm].some(
				(m) => (m.field === "tag" || m.field === "notTag") && settled(m.tag),
			)
		) {
			continue;
		}
		const onLeft: ItemFeatures[] = [];
		const onRight: ItemFeatures[] = [];
		// Weighed where the buyer could still land.
		const pool = among;
		for (const f of pool) {
			if (placeMatches(f, lm, score)) onLeft.push(f);
			else if (placeMatches(f, rm, score)) onRight.push(f);
		}
		const l = onLeft.length;
		const r = onRight.length;
		if (l < SIDE_MIN || r < SIDE_MIN) continue;
		const lit = withDoors(
			{
				...card,
				left: withFigure(card.left, onLeft),
				right: withFigure(card.right, onRight),
			},
			onLeft,
			onRight,
			byId,
		);
		if (lit === null) continue;
		// Even, and about most of what is left: a split of two against two in a
		// pool of thirty moves little.
		const gain =
			(Math.min(l, r) / (l + r)) * Math.min(1, ((l + r) / pool.length) * 1.5);
		if (ahead(question, gain)) {
			bestGain = gain;
			best = lit;
		}
	}
	return best;
}

/**
 * A place question with three or four answers (phase968), ready to ask, and
 * what asking it would move — or null, and then it is not asked. The rules
 * of a door question, answer by answer:
 *
 *   · every answer that asks something stands for at least `SIDE_MIN`
 *     places where the buyer could land; an answer that asks nothing
 *     ("I work from home") stands for none and is always there;
 *   · never once the likes have settled what one of its answers asks;
 *   · a picture question has a picture for every answer.
 *
 * What it moves is a door question's measure stretched to n answers: the
 * smallest answer's share of them, times n / 2 (so an even split scores as
 * an even pair of doors does), times how much of what is left they cover.
 */
function litOptions(
	question: TradeoffCardV3,
	pool: readonly ItemFeatures[],
	score: ScoreContext,
	settled: (tag: string) => boolean,
): { card: TradeoffCardV3; gain: number } | null {
	if (pool.length === 0) return null;
	const counts: number[] = [];
	const covered = new Set<string>();
	const options: QuestionOptionV3[] = [];
	for (const option of question.options ?? []) {
		const match = option.place;
		if (option.open || match === undefined) {
			options.push(option);
			continue;
		}
		if (
			(match.field === "tag" || match.field === "notTag") &&
			settled(match.tag)
		) {
			return null;
		}
		if (question.look === "grid" && option.frame === undefined) return null;
		const on = pool.filter((f) => placeMatches(f, match, score));
		if (on.length < SIDE_MIN) return null;
		counts.push(on.length);
		for (const f of on) covered.add(f.id);
		options.push(withOptionFigure(option, on));
	}
	if (counts.length < 2) return null;
	const sum = counts.reduce((a, b) => a + b, 0);
	const even = (Math.min(...counts) / sum) * (counts.length / 2);
	const gain = even * Math.min(1, (covered.size / pool.length) * 1.5);
	return { card: { ...question, options }, gain };
}

/** An answer's third line from the places it brings (`QuestionOptionV3.figure`). */
function withOptionFigure(
	option: QuestionOptionV3,
	places: readonly ItemFeatures[],
): QuestionOptionV3 {
	if (option.figure === undefined) return option;
	const key = option.figure;
	const mid = middle(
		places.flatMap((f) => {
			const v = f[key];
			return v === undefined ? [] : [v];
		}),
	);
	if (mid === null) return option;
	return {
		...option,
		detail:
			key === "minutes"
				? `Around ${Math.round(mid)} min to the highway`
				: `Around ${(Math.round(mid / 100) * 100).toLocaleString("en-US")} sq ft`,
	};
}

/**
 * Both doors of a place question with pictures (owner, 2026-11-29: 「问题卡要
 * 确保两边都有图像」), or null — and then the question is not asked.
 *
 * A side's own frames first: hand-picked from Percho's films because they
 * depict the choice itself — a golf course, a lake trail (`question-frames.ts`).
 * A side no frame can depict — a budget figure, "Minutes from the highway",
 * "No club" — shows the places that answer would bring instead: the stills of
 * up to three neighbourhoods on that side, best-ranked first and one per city
 * where it can, the same stills their own cards open on. Those are real and
 * they are exactly what choosing the door leads to.
 *
 * Both doors show the same number of plates (`evenPlates`), never fewer than
 * two.
 */
function withDoors(
	card: TradeoffCardV3,
	onLeft: readonly ItemFeatures[],
	onRight: readonly ItemFeatures[],
	byId: ReadonlyMap<string, CommunityCardV3>,
): TradeoffCardV3 | null {
	const taken = new Set<string>();
	const light = (
		side: TradeoffSideV3,
		places: readonly ItemFeatures[],
	): TradeoffSideV3 => {
		if (side.frames && side.frames.length > 0) {
			const photos = side.frames.slice(0, DOOR_PLATES).map((url) => ({ url }));
			for (const p of photos) taken.add(p.url);
			return { ...side, photos };
		}
		const stills = places
			.map((f) => byId.get(f.id))
			.filter(
				(c): c is CommunityCardV3 =>
					c !== undefined && c.heroUrl !== "" && !taken.has(c.heroUrl),
			);
		// One per city first, then whatever is left, best-ranked first throughout.
		const cities = new Set<string>();
		const picked: CommunityCardV3[] = [];
		for (const pass of [true, false]) {
			for (const c of stills) {
				if (picked.length === DOOR_PLATES) break;
				if (picked.includes(c)) continue;
				if (pass && cities.has(c.city)) continue;
				cities.add(c.city);
				picked.push(c);
			}
		}
		for (const c of picked) taken.add(c.heroUrl);
		return { ...side, photos: picked.map((c) => ({ url: c.heroUrl })) };
	};
	const [l, r] = evenPlates(
		light(card.left, onLeft),
		light(card.right, onRight),
	);
	if (
		(l.photos?.length ?? 0) < SIDE_MIN ||
		(r.photos?.length ?? 0) < SIDE_MIN
	) {
		return null;
	}
	return { ...card, left: l, right: r };
}

function pickTradeoff(ctx: FillContext, rotate: number): TradeoffCardV3 | null {
	if (poolIsBare(ctx)) return null;
	// A question about the place first, when one can be asked (phase461): its
	// doors are pictured from the places it leads to. The deck with homes asks
	// them too.
	const place = pickPlaceQuestion(ctx);
	if (place !== null) return place;

	const asked = axesAsked(ctx.seen);
	const fresh: TradeoffCardV3[] = [];
	for (let i = 0; i < TRADEOFFS.length; i++) {
		const card = TRADEOFFS[(rotate + i) % TRADEOFFS.length];
		if (card === undefined || !askableForHomes(ctx, card)) continue;
		if (asked.has(card.axis)) continue;
		fresh.push(card);
	}
	// Every axis already covered — allow a repeat axis rather than go silent.
	const pool =
		fresh.length > 0
			? fresh
			: TRADEOFFS.filter((card) => askableForHomes(ctx, card));
	if (pool.length === 0) return null;

	// Both doors pictured, or the question is not asked (owner, 2026-11-29:
	// 「问题卡要确保两边都有图像」) — the slot takes a real card instead.
	for (const card of pool) {
		const lit = withLitDoors(ctx, card);
		if (
			(lit.left.photos?.length ?? 0) > 0 &&
			(lit.right.photos?.length ?? 0) > 0
		) {
			return lit;
		}
	}
	return null;
}

/** The first metro area not yet dealt, in the server's order (phase1461). */
function pickMetroArea(ctx: FillContext): FeedCardV3 | null {
	const unit = firstUnseen(ctx.areas, (u) => `area-${u.id}`, ctx.seen, 0);
	return unit === null ? null : metroAreaCard(unit);
}

/**
 * The best city not yet dealt, its metro area first: the wider frame, one to a
 * slot. An area's turn is its first city's (phase1637) — every area used to
 * come before any city, and a buyer in Atlanta met Greater Seattle on the
 * fifth card. One with none of its cities here comes after them all.
 */
function pickGeo(ctx: FillContext): FeedCardV3 | null {
	const units =
		ctx.level === null ? [] : unitsAtLevel(ctx.geoRanked, ctx.level);
	// Always from the top, as `pickCommunity` reads.
	const unit = firstUnseen(units, (u) => `area-${u.id}`, ctx.seen, 0);
	if (unit === null) return pickMetroArea(ctx);
	const { citySlug } = unit;
	const area = ctx.areas.find(
		(a) => citySlug !== undefined && a.citySlugs?.includes(citySlug),
	);
	if (area !== undefined && !ctx.seen.has(`area-${area.id}`)) {
		return metroAreaCard(area);
	}
	return { kind: "area", id: `area-${unit.id}`, unit };
}

/** The card of that id as the pool holds it now: a filmed community's, a city's, a metro area's. */
function cardOf(ctx: FillContext, id: string): FeedCardV3 | null {
	const community = ctx.communityRanked.find((c) => c.id === id);
	if (community !== undefined) return community;
	const unit = [...ctx.areas, ...ctx.geoRanked].find(
		(u) => `area-${u.id}` === id,
	);
	return unit === undefined ? null : { kind: "area", id, unit };
}

function pickCommunity(ctx: FillContext): CommunityCardV3 | null {
	// Always from the top (phase425): the list is laid out for the deck to
	// read in order — the opening hand for a buyer who has shown nothing
	// (`spread`), fit / near / explore after that. Rotating into it skipped
	// every fourth place of the opening hand.
	return firstUnseen(ctx.communityRanked, (c) => c.id, ctx.seen, 0);
}

/**
 * Rotation is the tie-break when we know nothing; RANK takes over once the
 * buyer has told us something.
 *
 * `firstUnseen` starts at `rotate` and takes the first unseen row, so with a
 * fresh deck it returns `ranked[rotate % len]` — pure round-robin. Rank decided
 * the cycle's ORDER but not where the buyer entered it, which meant a stated
 * preference reordered a list nobody read from the top. The rule-03 test caught
 * exactly that: positions moved and the front of the deck was unchanged.
 *
 * Entering at 0 walks the ranked list in order as `seen` grows, so the homes an
 * answer promoted are the ones that actually arrive next. Rotation is kept for
 * the no-signal case, where it is what stops every buyer seeing the same first
 * five houses and what lets the loop reach every row (see `loopedFallback`).
 *
 * "Told us something" was originally answered trade-offs only — the one input
 * `rankListings` scored at the time. Now that the swipe ledger scores too, any
 * signal `applySwipe` records switches the cursor: a buyer one right-swipe in
 * has a ranking worth reading from the top, and leaving them on rotation was
 * the rule-03 bug for swipes instead of answers.
 */
function hasPreferenceSignal(signals: SignalState): boolean {
	return (
		(signals.answers?.length ?? 0) > 0 ||
		signals.geo.length > 0 ||
		signals.likedCommunityIds.length > 0 ||
		signals.likedListingIds.length > 0 ||
		Object.keys(signals.dims).length > 0 ||
		// An explicit scope pick is a stated preference too — the ranked list
		// leads with the scoped city (`scopeAffinity`), so read it from the top.
		signals.scope !== undefined
	);
}

/** A signal, or a priority raised on the You tab: either is something to rank on. */
function knowsBuyer(signals: SignalState, score: ScoreContext): boolean {
	return hasPreferenceSignal(signals) || hasStatedForFeed(score);
}

function pickListing(ctx: FillContext, rotate: number): ListingCardV3 | null {
	const cursor = hasPreferenceSignal(ctx.signals) ? 0 : rotate;
	return firstUnseen(ctx.listingRanked, (x) => x.id, ctx.seen, cursor);
}

function fillSlot(
	ctx: FillContext,
	slot: Slot,
	rotate: number,
): FeedCardV3 | null {
	switch (slot.fill) {
		case "tradeoff":
			return pickTradeoff(ctx, rotate);
		case "geo":
			return pickGeo(ctx);
		case "community":
			return pickCommunity(ctx);
		case "listing":
			return pickListing(ctx, rotate);
	}
}

/**
 * Last resort when no slot in the table can be filled with unseen content: loop
 * a real card the user has already seen, preferring the stage's own material.
 * Returns null only when the pool is genuinely empty, in which case the caller
 * shows the terminal card.
 *
 * ── 2026-08-23: listings loop too, and the loop walks the whole pool ─────────
 *
 * Owner: "why cant i see listing videos multiple times, but community videos i
 * can see multiple times on ios, they should be same"; then, on what the loop
 * is FOR — "it is for testing, we should see all ready ones in a loop, later we
 * will recommendations, and some of them will be filtered".
 *
 * Listings were the one kind excluded here, so past the end of the pool every
 * card was a community. With `videosOnly` the phone's whole inventory is 16
 * listings and 4 communities, so that end arrives around card 20 of a session
 * and the deck then showed the same four communities forever.
 *
 * Two things had to change, not one:
 *
 *   · `listing` joins the candidates, which is the parity the owner asked for.
 *   · the looped card now comes from the slot the MIX wanted at this rotation,
 *     not from the stalest kind, so the tail keeps the table's 5:2 ratio.
 *
 * Staleness still orders whatever the intended slot could not supply, which is
 * the case its own note was written for.
 *
 * ── 2026-09-08: each kind walks its own list, not the shared rotate ──────────
 *
 * Indexing every kind's list by the same `rotate` aliased when the pool grew to
 * 5 communities: the table's community slots are 5 apart, so `rotate % 5` gave
 * both slots of a cycle the same row — the owner saw one community twice in a
 * row and Windward not at all until ~card 37.
 *
 * ── 2026-12-02: the card shown longest ago, and cities at their own share ────
 *
 * Owner: 「feed swipe的时候有很多重复的卡 比如city」. Two causes. The films deck
 * gives a city one card in four, which is right while there are cities to
 * show; looping kept that rate, so with 8 city films among 56 communities a
 * city came back every 32 cards and a community every 75. And each kind
 * walked its list by a cursor counted from the mix, which the fresh phase
 * does not follow (a dry city slot goes to a community) — at the seam a place
 * could return three cards after it was first shown.
 *
 * So: each kind hands back the card dealt longest ago (`lastDealt`), which
 * needs no cursor; and the films deck loops on a stretched table
 * (`loopMixFor`) that gives cities their share of the films, so every film
 * comes round once before any comes round twice.
 */
function loopedFallback(
	ctx: FillContext,
	rotate: number,
	position: number,
	mix: readonly Slot[],
	emitted: readonly FeedCardV3[],
	limits: ReadonlyMap<string, number>,
): FeedCardV3 | null {
	const permitted = new Set(mix.map((s) => s.fill));
	const loopMix = loopMixFor(ctx, mix);
	const stretched = loopMix !== mix;

	const stalest = <T>(
		items: readonly T[],
		idOf: (item: T) => string,
	): T | null => {
		let pick: T | null = null;
		let at = Number.POSITIVE_INFINITY;
		for (const item of items) {
			const dealt = ctx.lastDealt.get(idOf(item)) ?? -1;
			if (dealt < at) {
				pick = item;
				at = dealt;
			}
		}
		return pick;
	};

	/** Candidates in stage-preference order, each already stage-legal. */
	const candidates: (FeedCardV3 | null)[] = [];

	if (permitted.has("listing")) {
		candidates.push(stalest(ctx.listingRanked, (l) => l.id));
	}
	if (permitted.has("community")) {
		const c = stalest(ctx.communityRanked, (x) => x.id);
		if (c !== null) {
			candidates.push(c);
		}
	}
	if (permitted.has("geo") && ctx.level !== null) {
		// The metro areas come round with the cities, each when it is the one
		// shown longest ago.
		const u = stalest(
			[...ctx.areas, ...unitsAtLevel(ctx.geoRanked, ctx.level)],
			(x) => `area-${x.id}`,
		);
		if (u !== null) {
			candidates.push({ kind: "area", id: `area-${u.id}`, unit: u });
		}
	}
	/*
	 * Trade-offs are deliberately NOT offered here.
	 *
	 * This path recycles content once fresh inventory runs out, and a question
	 * is not inventory: the mix table's own trade-off slot already schedules
	 * them at one per nine, and `pickTradeoff` refuses to repeat one. Offering
	 * them here as well let the loop treat the bank as an inexhaustible supply —
	 * with the v2 bank's 32 questions a 120-card session came back with FORTY
	 * trade-offs and stopped recycling houses at all. When the bank is spent the
	 * slot degrades to a real card, which is the correct answer.
	 */

	const real = candidates.filter((c): c is FeedCardV3 => c !== null);
	// The table's own choice for this rotation first — see the header. This is
	// not a fixed preference order (the thing the staleness note rules out);
	// it is the same rotation that governs every FRESH card, applied to the
	// looped tail so the tail keeps the deck's shape.
	// The stretched table is read at the card's own position: `rotate` may
	// have been walked forward past a run the short table would not allow.
	const wantedKind = kindForFill(
		(stretched ? loopMix[position % loopMix.length] : mix[rotate % mix.length])
			?.fill ?? "",
	);
	const ordered = [
		...real.filter((c) => c.kind === wantedKind),
		// Least-recently-seen kind for the rest: once the finite tables are
		// consumed, looping is the only remaining source, so a static priority
		// would hand every leftover slot to whichever kind sits highest.
		...byStaleness(
			emitted,
			real.filter((c) => c.kind !== wantedKind),
		),
	];
	// Prefer a loop that also respects the run limit; fall back to the stalest
	// real card rather than emitting nothing (a repeat is bad, a blank is worse).
	// On the stretched table communities run as long as it says: the limit
	// was derived from the short one, and would hand every fourth card back to
	// a city.
	const legal = ordered.find(
		(c) =>
			(stretched && c.kind === "community") || rhythmAllows(emitted, c, limits),
	);
	if (legal !== undefined) return legal;
	return null;
}

/**
 * The table the films deck LOOPS on. Dealing fresh, a city takes one card in
 * four (`CITY_FILM_MIX`); once every film has been shown, that rate would
 * bring the few city films round several times for each lap of the
 * communities. So the loop's table has one city slot per `communities /
 * cities` community slots — a lap of it is a lap of every film. The mix
 * itself when it is any other deck, or when cities are already no more than
 * their share of it.
 */
function loopMixFor(ctx: FillContext, mix: readonly Slot[]): readonly Slot[] {
	if (ctx.level === null) return mix;
	if (mix.some((s) => s.fill !== "geo" && s.fill !== "community")) return mix;
	const citySlots = mix.filter((s) => s.fill === "geo").length;
	const cities =
		unitsAtLevel(ctx.geoRanked, ctx.level).length + ctx.areas.length;
	if (citySlots === 0 || cities === 0) return mix;
	const perCity = Math.round(ctx.communityRanked.length / cities);
	if (perCity <= (mix.length - citySlots) / citySlots) return mix;
	return [
		{ fill: "geo", level: "finest" },
		...Array.from({ length: perCity }, (): Slot => ({ fill: "community" })),
	];
}

/**
 * Whether a card is genuinely new to this composition.
 */
function isFresh(ctx: FillContext, card: FeedCardV3 | null): boolean {
	return card !== null && !ctx.seen.has(card.id);
}

/**
 * Search the mix for a fill OTHER than the intended slot that yields a card.
 */
function findAlt(
	ctx: FillContext,
	mix: readonly Slot[],
	intended: Slot,
	rotate: number,
	emitted: readonly FeedCardV3[],
	spaced: boolean,
	limits: ReadonlyMap<string, number>,
): FeedCardV3 | null {
	for (const alt of mix) {
		if (alt === intended) continue;
		/*
		 * A trade-off fills its OWN slot and no other. The mix asks one question
		 * per nine cards; letting an unfillable listing slot substitute a
		 * question turns a thin pool into an interview — with the v2 bank's 32
		 * questions a 120-card session came back with 32 of them. When a slot
		 * cannot be filled the honest answers are another real card or the loop,
		 * never an extra question.
		 */
		if (alt.fill === "tradeoff") continue;
		const card = fillSlot(ctx, alt, rotate);
		if (card === null || ctx.seen.has(card.id)) continue;
		if (spaced && !rhythmAllows(emitted, card, limits)) continue;
		return card;
	}
	return null;
}

/**
 * Pick the slot to fill, honouring the table's rotation but skipping ahead when
 * the intended slot would break the rhythm.
 */
function pickSlot(
	mix: readonly Slot[],
	rotate: number,
	emitted: readonly FeedCardV3[],
	limits: ReadonlyMap<string, number>,
): { slot: Slot; rotate: number } | null {
	const intended = mix[rotate % mix.length];
	if (intended === undefined) return null;
	if (kindAllowedForFill(emitted, intended, limits)) {
		return { slot: intended, rotate };
	}

	// Walk forward through the rotation so the table's own ordering still governs
	// the substitute — never a fixed preference that would bias the ratio.
	for (let step = 1; step < mix.length; step++) {
		const at = rotate + step;
		const alt = mix[at % mix.length];
		if (alt === undefined) continue;
		if (kindAllowedForFill(emitted, alt, limits))
			return { slot: alt, rotate: at };
	}
	return { slot: intended, rotate };
}

/**
 * Whether a slot's fill could produce a rhythm-legal card, judged on the FILL so
 * this can run before the expensive pick.
 */
function kindAllowedForFill(
	emitted: readonly FeedCardV3[],
	slot: Slot,
	limits: ReadonlyMap<string, number>,
): boolean {
	const kind = kindForFill(slot.fill);
	if (kind === null) return true;
	return trailingRun(emitted, kind) < (limits.get(slot.fill) ?? 2);
}

/**
 * The feed opens on a community, and its first city slot is the fifth card
 * (phase1639; owner, 2026-12-31, of Greater Atlanta first: 「我们的这个特色就没有
 * 呈现出来 … 没必要第一个强默认就强制让他看到一个大区域」).
 */
const OPENING_SLOT: Slot = { fill: "community" };

/** Where a metro area may first stand in a deck that has no geo slot: the fourth card. */
const METRO_AREA_FROM = 3;

/**
 * What the feed deals by itself: no metro area but Greater Atlanta, and no
 * city of another (owner, 2026-12-31: 「要是用户搜的话可以搜，但是没有必要觉得它
 * 已经是一个成熟的地方了」). A buyer who chose a place in Search gets it all.
 */
function ownGround(pool: FeedPool, search?: SearchSignals): FeedPool {
	if (search?.filters.where.length) return pool;
	const elsewhere = (pool.areas ?? []).filter(
		(a) => a.areaSlug !== ATLANTA_AREA,
	);
	const theirs = new Set(elsewhere.flatMap((a) => a.citySlugs ?? []));
	return {
		...pool,
		areas: pool.areas?.filter((a) => !elsewhere.includes(a)),
		geoUnits: pool.geoUnits.filter((u) => !theirs.has(u.citySlug ?? "")),
	};
}

export function generateFeed(input: GenerateFeedInput): GenerateFeedResult {
	const { stage, signals, count } = input;
	const pool = ownGround(input.pool, input.search);
	const rotate0 = input.rotate ?? 0;
	const seen = new Set(input.seenIds);
	// The communities-only build is a deck of FILMS, so the only cities in it
	// are the ones with a film (phase327) — the other hundred-odd city units
	// are a name and a count, which is what got the city card pulled in August.
	const geoUnits =
		input.listings === false
			? pool.geoUnits.filter((u) => !!u.videoUrl)
			: pool.geoUnits;
	const level = finestAvailableLevel(geoUnits);
	const homes =
		input.homes !== undefined && dealsHomes(signals.answers)
			? input.homes
			: undefined;
	const mix =
		input.listings === false
			? geoUnits.length > 0
				? [...CITY_FILM_MIX]
				: [...COMMUNITY_ONLY_MIX]
			: mixFor(stage, level);

	const score = scoreContext(signals, pool, input.priorities);
	const knows = knowsBuyer(signals, score);
	const ctx: FillContext = {
		stage,
		signals,
		pool,
		seen,
		level,
		geoRanked: rankGeoUnits(geoUnits, score, signals, pool, input.search),
		areas: pool.areas ?? [],
		communityRanked: rankCommunities(
			pool,
			signals,
			score,
			seen,
			knows,
			input.search,
		),
		listingRanked: rankListings(pool, signals, score),
		knows,
		score,
		settled: settledBySearch(input.search),
		loopedIds: [],
		lastDealt: new Map(input.seenIds.map((id, i) => [id, i])),
	};

	const cards: FeedCardV3[] = [];
	let exhausted = false;
	const runLimit = runLimitsFor(mix);
	const hasGeoSlot = mix.some((s) => s.fill === "geo");

	// The card the app was left on, in the deck's first place.
	const left = input.openOn === undefined ? null : cardOf(ctx, input.openOn);
	if (left !== null) {
		cards.push(left);
		seen.add(left.id);
		ctx.lastDealt.set(left.id, input.seenIds.length + 1);
	}

	for (let i = cards.length; i < count; i++) {
		const wanted = rotate0 + i;
		// The build without homes asks about places at fixed positions.
		if (input.listings === false && isQuestionPosition(wanted)) {
			const question = questionAt(ctx, wanted);
			if (question !== null) {
				cards.push(question);
				seen.add(question.id);
				continue;
			}
		}
		if (input.listings === false) {
			// A buyer sees a home now and then.
			const special =
				homes !== undefined && wanted % HOME_EVERY === HOME_AT
					? pickHome(ctx, homes)
					: null;
			if (special !== null && isFresh(ctx, special)) {
				cards.push(special);
				seen.add(special.id);
				ctx.lastDealt.set(special.id, input.seenIds.length + cards.length);
				continue;
			}
		}
		const picked = pickSlot(mix, wanted, cards, runLimit);
		if (picked === null) continue;
		const { rotate } = picked;
		const slot = wanted === 0 && hasGeoSlot ? OPENING_SLOT : picked.slot;

		// A deck with no geo slot (the one with homes) still shows each metro
		// area once: in a community's slot, from the fourth card on, never two
		// running.
		const metro =
			!hasGeoSlot &&
			slot.fill === "community" &&
			wanted >= METRO_AREA_FROM &&
			cards[cards.length - 1]?.kind !== "area"
				? pickMetroArea(ctx)
				: null;
		let card = metro ?? fillSlot(ctx, slot, rotate);
		if (!isFresh(ctx, card)) card = null;

		if (card !== null && !rhythmAllows(cards, card, runLimit)) {
			const spaced = findAlt(ctx, mix, slot, rotate, cards, true, runLimit);
			if (spaced !== null) {
				card = spaced;
			} else {
				exhausted = true;
				break;
			}
		}

		if (card === null) {
			card =
				findAlt(ctx, mix, slot, rotate, cards, true, runLimit) ??
				findAlt(ctx, mix, slot, rotate, cards, false, runLimit);
		}

		if (card === null) {
			card = loopedFallback(ctx, rotate, wanted, mix, cards, runLimit);
			if (card === null) break;
			exhausted = true;
			ctx.loopedIds.push(card.id);
		}

		cards.push(card);
		seen.add(card.id);
		ctx.lastDealt.set(card.id, input.seenIds.length + cards.length);
	}

	return {
		cards,
		nextRotate: rotate0 + count,
		exhausted,
		loopedIds: ctx.loopedIds,
	};
}

/**
 * How many positions past the new active card `rerankTail` must not touch:
 * `SwipeStack` mounts activeIndex−1‥+2, so +2 is on the glass and +3 is one
 * card of slack for a fast second swipe landing before the re-rank commits.
 */
export const RERANK_HOLD = 3;

/**
 * Re-order the deck's unswiped tail to the CURRENT ranking — the per-swipe
 * half of the recommendation loop. Composition (`appendPage`) already reads
 * fresh signals, but only every ~7 swipes; this closes the gap so the very
 * next unmounted cards follow the swipe that just happened.
 *
 * Three invariants, each load-bearing:
 *
 *   · positions `< from` are returned byte-for-byte: the mounted window keeps
 *     its cards, so the deck-key contract ("a card's position never changes"
 *     — for a MOUNTED card) and the mid-gesture peek both hold.
 *   · each kind is reordered only among its OWN slots. The mix table and the
 *     rhythm run-limits are properties of the kind sequence, which a
 *     kind-preserving permutation cannot disturb. Trade-offs and areas keep
 *     their exact positions.
 *   · a deck that has begun LOOPING (any duplicate id) is returned untouched:
 *     reordering duplicates can seat the same card twice in a row, and past
 *     the pool's end there is nothing left for ranking to say anyway.
 *
 * Returns the input deck by identity when nothing moves, so the caller's
 * `setDeck` can skip a render.
 */
export function rerankTail(
	deck: readonly FeedCardV3[],
	from: number,
	signals: SignalState,
	pool: FeedPool,
	opts: {
		priorities?: PriorityWeights;
		seenIds?: readonly string[];
		search?: SearchSignals;
	} = {},
): readonly FeedCardV3[] {
	if (from < 0 || from >= deck.length) return deck;
	const ids = deck.map((c) => c.id);
	if (new Set(ids).size !== ids.length) return deck;

	const score = scoreContext(signals, pool, opts.priorities);
	// What sits before `from` has been dealt, so it is not competing for a slot.
	const seen = new Set([...(opts.seenIds ?? []), ...ids.slice(0, from)]);
	const rankOf = new Map<string, number>();
	rankListings(pool, signals, score).forEach((l, i) => rankOf.set(l.id, i));
	rankCommunities(
		pool,
		signals,
		score,
		seen,
		knowsBuyer(signals, score),
		opts.search,
	).forEach((c, i) => rankOf.set(c.id, i));
	rankGeoUnits(pool.geoUnits, score, signals, pool, opts.search).forEach(
		(u, i) => rankOf.set(`area-${u.id}`, i),
	);

	const next = [...deck];
	let moved = false;
	for (const kind of ["listing", "community", "area"] as const) {
		const at: number[] = [];
		for (let i = from; i < deck.length; i++) {
			const card = deck[i];
			// A metro area is not ranked: it keeps the slot it was dealt.
			if (card?.kind === "area" && isMetroArea(card.unit)) continue;
			if (card?.kind === kind) at.push(i);
		}
		if (at.length < 2) continue;
		const cards = at.map((i) => deck[i] as FeedCardV3);
		// Stable, so cards the ranking cannot place keep their deck order.
		const sorted = [...cards].sort(
			(a, b) =>
				(rankOf.get(a.id) ?? Number.MAX_SAFE_INTEGER) -
				(rankOf.get(b.id) ?? Number.MAX_SAFE_INTEGER),
		);
		for (let j = 0; j < at.length; j++) {
			const pos = at[j] as number;
			const card = sorted[j] as FeedCardV3;
			if (next[pos] !== card) moved = true;
			next[pos] = card;
		}
	}
	return moved ? next : deck;
}

/**
 * Deal the deck's unmounted tail again, from the WHOLE pool (phase425).
 *
 * `rerankTail` can only reorder cards the deck already holds, and a page is
 * twelve of them: a buyer who hearted Alpharetta's film on the first card got
 * its neighbourhoods a page later, if they were not among those twelve. This
 * is the same composition `appendPage` runs, over the tail's own slots — so a
 * place the last signal lifted arrives a few cards on, wherever it sat.
 *
 * `rotateEnd` is the rotation the deck's END stands at (the screen's
 * `rotate` cursor): the tail is re-dealt on the slots it already occupied,
 * and the cursor is left where it was.
 *
 * Falls back to the reorder when the pool cannot fill the tail without
 * repeating a card — past its end there is nothing new to deal — and leaves a
 * looping deck alone, as `rerankTail` does.
 */
export function recomposeTail(
	deck: readonly FeedCardV3[],
	from: number,
	input: Omit<GenerateFeedInput, "count" | "rotate"> & { rotateEnd: number },
): readonly FeedCardV3[] {
	if (from < 0 || from >= deck.length) return deck;
	const ids = deck.map((c) => c.id);
	if (new Set(ids).size !== ids.length) return deck;

	const { rotateEnd, ...rest } = input;
	const count = deck.length - from;
	const fresh = generateFeed({
		...rest,
		seenIds: [...input.seenIds, ...ids.slice(0, from)],
		count,
		rotate: rotateEnd - count,
	});
	if (fresh.exhausted || fresh.cards.length !== count) {
		return rerankTail(deck, from, input.signals, input.pool, {
			seenIds: input.seenIds,
			...(input.priorities ? { priorities: input.priorities } : {}),
			...(input.search ? { search: input.search } : {}),
		});
	}
	if (fresh.cards.every((c, i) => c.id === deck[from + i]?.id)) return deck;
	return [...deck.slice(0, from), ...fresh.cards];
}
