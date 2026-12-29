/**
 * A place tapped in a list opens on its CARD (phase1469; owner, 2026-12-29:
 * 「如果我想看到从卡片上看 通过搜索做不到 总会到explore页面」, then of Saved and
 * "You may also like": 「进feed」) — the film whole and playing, in a deck of the
 * list's places, with the Explore page behind the card's own button.
 *
 * Search, Saved, Recent, "You may also like" and the two Compare pages open
 * this way. A place with no film has no card, and opens its page.
 */
import { router } from "expo-router";
import { askPlaceCard, wholePool } from "../../hooks/use-feed-pool";
import type { FeedCardV3 } from "../feed/card-types";
import { EMPTY_POOL } from "../feed/generate-feed";
import { type ListFrom, primeList } from "../feed/place-deck";
import { sharedCardInPool } from "../share/share-link";
import { listCards, placeOfPath } from "./list-cards";

/** A deck of these cards, over the screen they were tapped on. */
export function openCards(
	cards: readonly FeedCardV3[],
	start: number,
	from: ListFrom,
): void {
	router.push({
		pathname: "/place",
		params: {
			kind: "list",
			id: primeList(cards, start, from),
			name: `${cards.length} ${cards.length === 1 ? "place" : "places"}`,
		},
	});
}

/** The last tap asked about: an answer that lands after another tap is dropped. */
let lastAsk = 0;

/**
 * @param paths the list's places, by the path of their page, in its order
 * @param tapped the one tapped, by the same
 */
export async function openPlace(
	paths: readonly string[],
	tapped: string,
	from: ListFrom,
): Promise<void> {
	const ask = ++lastAsk;
	const place = placeOfPath(tapped);
	const pool = wholePool() ?? EMPTY_POOL;
	let card = place && sharedCardInPool(pool, place);
	if (place && !card) {
		card = await askPlaceCard(place);
		if (ask !== lastAsk) return;
	}
	if (!card) {
		router.push(tapped as never);
		return;
	}
	const list = listCards(pool, paths, tapped, card);
	openCards(list.cards, list.start, from);
}
