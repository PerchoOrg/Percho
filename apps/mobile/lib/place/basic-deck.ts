/**
 * The communities of a city whose own card is its photographs (phase1554).
 * They are not in the pool the phone holds, so the city's "Communities" asks
 * for them and opens them as a list: the ones with a film first, as the pool
 * has them, then the rest, the most homes sold first.
 */
import { askBasicWithin } from "../../hooks/use-feed-pool";
import type { FeedCardV3 } from "../feed/card-types";
import type { FeedPool } from "../feed/generate-feed";
import type { ListTab } from "../feed/place-deck";
import { openCards } from "./open-card";

/** The slug of the city whose communities are asked for, or null for any other card. */
export function basicCityOf(card: FeedCardV3 | undefined): string | null {
	return card?.kind === "area" && card.unit.stills && card.unit.basicCommunities
		? (card.unit.citySlug ?? null)
		: null;
}

/** A city is asked about once at a time: a second tap opens no second deck. */
let asking = false;

export async function openBasicCommunities(
	citySlug: string,
	pool: FeedPool,
	tab: ListTab,
): Promise<void> {
	if (asking) return;
	asking = true;
	const basic = await askBasicWithin(citySlug);
	asking = false;
	const cards = [
		...pool.communities.filter((c) => c.geoUnitId === `city:${citySlug}`),
		...basic,
	];
	if (cards.length > 0) openCards(cards, 0, tab);
}
