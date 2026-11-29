/**
 * The phone's side of the recommendation score (phase425; the score itself
 * moved to `@percho/shared/recommend` in phase459 so the server ranks by the
 * same table).
 *
 * This file turns what the phone holds into what the score reads: a card into
 * its figures (`communityFeatures`, `areaFeatures`, `homeFeatures`) and the
 * buyer's signals into a `Profile` (`profileOf`) — the same profile the phone
 * sends the server for a ranked page.
 *
 * Nothing here is stored: `signals` says WHICH items were liked or looked
 * into, and their figures are read off the cards at ranking time. A figure the
 * server corrects tomorrow re-ranks every earlier like with no migration.
 */
import type { PriorityWeights } from "@percho/shared/priorities";
import {
	type CityUnit,
	type ItemFeatures,
	type ItemScore,
	type Profile,
	type ProfileAnswer,
	type ScoreContext,
	type SideMatch,
	explainScore,
	glanceFigures,
	hasStated,
	placeTags,
	scoreItem,
	scoreContext as sharedScoreContext,
	tasteOf as sharedTasteOf,
} from "@percho/shared/recommend";
import type {
	CommunityCardV3,
	FeedCardV3,
	ListingCardV3,
	TradeoffSideV3,
} from "./card-types";
import { TRADEOFFS } from "./content";
import type { GeoUnit } from "./geo-unit";
import type { SignalState } from "./signals";

/** A thumbs-down counts half against a place's character, as the score has it. */
const DOWN_WEIGHT = -0.5;

export function communityFeatures(card: CommunityCardV3): ItemFeatures {
	const { newBuild, ...figures } = glanceFigures(card.glance?.cells ?? []);
	return {
		id: card.id,
		kind: "community",
		...(card.geoUnitId ? { unitId: card.geoUnitId } : {}),
		...(card.lat !== undefined && card.lng !== undefined
			? { point: { lat: card.lat, lng: card.lng } }
			: {}),
		...figures,
		tags: placeTags({
			name: card.name,
			...(card.dims ? { dims: card.dims } : {}),
			segmentNames: (card.tourSegments ?? []).map((s) => s.name),
			chips: (card.signals ?? []).map((s) => s.label),
			newBuild,
		}),
	};
}

export function areaFeatures(unit: GeoUnit): ItemFeatures {
	const { newBuild: _unused, ...figures } = glanceFigures(
		unit.glance?.cells ?? [],
	);
	return {
		id: `area-${unit.id}`,
		kind: "area",
		unitId: unit.id,
		point: unit.centroid,
		...figures,
		tags: [],
	};
}

/**
 * A home: its own price, beds, size and year; its neighbourhood's grade,
 * minutes and character when the neighbourhood is in hand.
 */
export function homeFeatures(
	listing: ListingCardV3,
	community?: CommunityCardV3,
): ItemFeatures {
	const around = community ? communityFeatures(community) : undefined;
	return {
		id: listing.id,
		kind: "home",
		...(listing.geoUnitId
			? { unitId: listing.geoUnitId }
			: around?.unitId
				? { unitId: around.unitId }
				: {}),
		...(listing.lat !== undefined && listing.lng !== undefined
			? { point: { lat: listing.lat, lng: listing.lng } }
			: around?.point
				? { point: around.point }
				: {}),
		...(listing.price !== undefined ? { price: listing.price } : {}),
		...(around?.grade !== undefined ? { grade: around.grade } : {}),
		...(around?.minutes !== undefined ? { minutes: around.minutes } : {}),
		tags: around?.tags.filter((t) => t !== "new_build") ?? [],
		// The wire names a home's community by slug; the buyer's likes are by id.
		...(community
			? { communityId: community.id }
			: listing.communityId
				? { communityId: listing.communityId }
				: {}),
		...(listing.beds !== undefined ? { beds: listing.beds } : {}),
		...(listing.sqft !== undefined ? { sqft: listing.sqft } : {}),
		...(listing.yearBuilt !== undefined
			? { yearBuilt: listing.yearBuilt }
			: {}),
	};
}

/**
 * A home's neighbourhood, by the id or the slug the home names it by — the
 * wire carries the slug (`listing.communityId`), a like the id.
 */
export function communityLookup(
	communities: readonly CommunityCardV3[],
): (ref: string | undefined) => CommunityCardV3 | undefined {
	const byRef = new Map<string, CommunityCardV3>();
	for (const c of communities) {
		byRef.set(c.id, c);
		byRef.set(c.slug, c);
	}
	return (ref) => (ref === undefined ? undefined : byRef.get(ref));
}

/**
 * How far above neutral the buyer raised a priority. `defaultWeights` is 1 for
 * everything — "said nothing" — so only a raise is a statement; the feed does
 * not rank on a default.
 */
function raised(weight: number | undefined): number {
	return Math.max(0, Math.min(2, (weight ?? 1) - 1)) / 2;
}

function sideMatch(side: TradeoffSideV3, value?: number): SideMatch {
	return {
		...(side.place
			? {
					place:
						side.place.field === "priceNear"
							? {
									field: "priceNear",
									...(value !== undefined ? { value } : {}),
								}
							: side.place,
				}
			: {}),
		...(side.match ? { home: side.match } : {}),
	};
}

/**
 * The buyer, as the score reads them — and as the phone sends them to the
 * server. Answers carry the matchers of the sides chosen and not, so the
 * server needs no copy of the question bank.
 */
export function profileOf(
	signals: SignalState,
	priorities?: PriorityWeights,
): Profile {
	const weights: Record<string, number> = {};
	for (const [id, w] of Object.entries(signals.interest ?? {})) {
		if (w !== 0) weights[id] = w;
	}
	for (const id of signals.likedListingIds) weights[id] = 1;
	for (const id of signals.likedCommunityIds) weights[id] = 1;
	for (const id of signals.passedCommunityIds) weights[id] = DOWN_WEIGHT;
	for (const unit of signals.likedAreaIds ?? []) weights[`area-${unit}`] = 1;

	const units: Record<string, { right: number; left: number }> = {};
	for (const g of signals.geo)
		units[g.unitId] = { right: g.right, left: g.left };

	const answers: ProfileAnswer[] = [];
	for (const a of signals.answers ?? []) {
		const q = TRADEOFFS.find((t) => t.id === a.cardId);
		if (!q) continue;
		const chosen = a.chose === "left" ? q.left : q.right;
		const other = a.chose === "left" ? q.right : q.left;
		answers.push({
			chosen: sideMatch(chosen, a.value),
			// The budget's other figure is not kept: it argues nothing.
			...(chosen.place?.field === "priceNear"
				? {}
				: { other: sideMatch(other) }),
			...(a.value !== undefined ? { value: a.value } : {}),
		});
	}

	return {
		units,
		weights,
		likedUnits: signals.likedAreaIds ?? [],
		likedPlaces: signals.likedCommunityIds,
		downPlaces: signals.passedCommunityIds,
		answers,
		stated: {
			schools: raised(priorities?.schools),
			cost: raised(priorities?.cost),
			commute: raised(priorities?.commute),
		},
	};
}

/** The pool as the score reads it: every item, and the cities' centres. */
export function poolItems(pool: {
	communities: readonly CommunityCardV3[];
	geoUnits: readonly GeoUnit[];
	listings?: readonly ListingCardV3[];
}): { items: ItemFeatures[]; cities: CityUnit[] } {
	const community = communityLookup(pool.communities);
	return {
		items: [
			...pool.communities.map(communityFeatures),
			...pool.geoUnits.filter((u) => u.glance).map(areaFeatures),
			...(pool.listings ?? []).map((l) =>
				homeFeatures(l, community(l.communityId)),
			),
		],
		cities: pool.geoUnits.map((u) => {
			const m = areaFeatures(u).minutes;
			return {
				id: u.id,
				centroid: u.centroid,
				...(m !== undefined ? { minutes: m } : {}),
			};
		}),
	};
}

export function scoreContext(
	signals: SignalState,
	pool: {
		communities: readonly CommunityCardV3[];
		geoUnits: readonly GeoUnit[];
		listings?: readonly ListingCardV3[];
	},
	priorities?: PriorityWeights,
): ScoreContext {
	const { items, cities } = poolItems(pool);
	return sharedScoreContext(profileOf(signals, priorities), items, cities);
}

/** What the liked places have in common — the score's taste, from signals. */
export function tasteOf(
	signals: SignalState,
	communities: readonly CommunityCardV3[],
) {
	return sharedTasteOf(profileOf(signals), communities.map(communityFeatures));
}

/** Whether the buyer raised any priority the feed can rank on. */
export function hasStatedForFeed(ctx: ScoreContext): boolean {
	return hasStated(ctx.profile);
}

export function scorePlace(f: ItemFeatures, ctx: ScoreContext): ItemScore {
	return scoreItem(f, ctx);
}

/**
 * The dev bundle's score sheet: the cards from `from` on, one line each, as
 * the ranking sees them now. Cards the score does not rank are left out.
 */
export function scoreSheet(
	cards: readonly FeedCardV3[],
	from: number,
	ctx: ScoreContext,
): string {
	const lines: string[] = [];
	for (const card of cards.slice(from)) {
		if (card.kind === "community") {
			lines.push(
				explainScore(card.name, scoreItem(communityFeatures(card), ctx)),
			);
		} else if (card.kind === "area") {
			lines.push(
				explainScore(
					`${card.unit.name} (city)`,
					scoreItem(areaFeatures(card.unit), ctx),
				),
			);
		} else if (card.kind === "listing") {
			lines.push(
				explainScore(card.address, scoreItem(homeFeatures(card), ctx)),
			);
		}
	}
	return lines.join("\n");
}
