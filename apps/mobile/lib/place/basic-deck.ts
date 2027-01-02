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
import { openCards, openPlace } from "./open-card";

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
	/** The community tapped, on the city's page; the first without. */
	tapped?: string,
): Promise<void> {
	if (asking) return;
	asking = true;
	const basic = await askBasicWithin(citySlug);
	asking = false;
	const cards = [
		...pool.communities.filter((c) => c.geoUnitId === `city:${citySlug}`),
		...basic,
	];
	const at = tapped
		? cards.findIndex((c) => c.kind === "community" && c.slug === tapped)
		: 0;
	if (cards[at]) openCards(cards, at, tab);
	// Not among them, or the server did not answer: by itself.
	else if (tapped) await openPlace([], `/community/${tapped}`, tab);
}
