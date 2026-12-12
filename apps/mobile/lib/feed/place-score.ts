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
	cityItem,
	cityUnitOf,
	communityItem,
	explainScore,
	hasStated,
	homeItem,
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
	return communityItem(card);
}

export function areaFeatures(unit: GeoUnit): ItemFeatures {
	return cityItem(unit);
}

/** A home, with its neighbourhood's figures when the neighbourhood is in hand. */
export function homeFeatures(
	listing: ListingCardV3,
	community?: CommunityCardV3,
): ItemFeatures {
	return homeItem(listing, community ? communityItem(community) : undefined);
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

/**
 * A side as the score matches it. The budget's figure and the side of town's
 * highway are not in the bank — they were chosen when the card was dealt — so
 * they come from the answer.
 */
function sideMatch(
	side: TradeoffSideV3,
	value?: number,
	corridor?: string,
): SideMatch {
	return {
		...(side.place
			? {
					place:
						side.place.field === "priceNear"
							? {
									field: "priceNear",
									...(value !== undefined ? { value } : {}),
								}
							: side.place.field === "corridor"
								? {
										field: "corridor",
										...(corridor !== undefined ? { value: corridor } : {}),
									}
								: side.place,
				}
			: {}),
		...(side.match ? { home: side.match } : {}),
	};
}

/**
 * The figure a price band stands for: its middle, as prices go — and for the
 * open-ended bands, a sixth under the ceiling and a third over the floor.
 */
function bandMiddle(from: number, to: number): number {
	if (from <= 0) return Math.round(to * 0.85);
	if (!Number.isFinite(to)) return Math.round(from * 1.33);
	return Math.round(Math.sqrt(from * to));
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
		if (q.options !== undefined) {
			// A list question (phase759). A price band places the price as the
			// two-figure budget did — at its middle; the rest are conditions,
			// counted on the phone (`opening.ts`), and say nothing to the score.
			const option = q.options.find((o) => o.id === a.option);
			// A place question's answer (phase968) counts as a door does: for
			// the places it asks for, half against what it turned from.
			if (option?.place !== undefined && !option.open) {
				answers.push({
					chosen: { place: option.place },
					...(option.against ? { other: { place: option.against } } : {}),
				});
				continue;
			}
			const where = option?.where;
			if (where?.field === "priceBand") {
				const value = bandMiddle(where.from, where.to);
				answers.push({
					chosen: { place: { field: "priceNear", value } },
					value,
				});
			}
			continue;
		}
		const chosen = a.chose === "left" ? q.left : q.right;
		const other = a.chose === "left" ? q.right : q.left;
		// A door that narrows nothing counts for no place, and against none.
		if (chosen.open) continue;
		answers.push({
			chosen: sideMatch(chosen, a.value, a.pick),
			// The budget's other figure argues nothing.
			...(chosen.place?.field === "priceNear" || other.open
				? {}
				: { other: sideMatch(other, undefined, a.pass) }),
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
		cities: pool.geoUnits.map(cityUnitOf),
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
