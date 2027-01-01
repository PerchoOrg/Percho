/**
 * A place opens on its CARD, wherever it is tapped (phase1469; owner,
 * 2026-12-29: 「如果我想看到从卡片上看 通过搜索做不到 总会到explore页面」, then of
 * Saved and "You may also like": 「进feed」, then the rule: 「如果没看过这个地方
 * 第一眼永远应该是feed」) — the film whole and playing, in a deck of the places it
 * was listed with, and the Explore page behind the card's own button.
 *
 * So a screen that names a place calls `openPlace` and does not push
 * `/community/…`, `/city/…` or `/area/…` itself; only the card does, from its
 * Explore button and its figures. A place with no film has no card, and opens
 * its page.
 */
import { router } from "expo-router";
import { askPlaceCard, wholePool } from "../../hooks/use-feed-pool";
import { useFeedSession } from "../../state/feed-session";
import type { FeedCardV3 } from "../feed/card-types";
import { EMPTY_POOL } from "../feed/generate-feed";
import { type ListTab, type PlaceList, primeList } from "../feed/place-deck";
import { sharedCardInPool } from "../share/share-link";
import { listCards, placeOfPath } from "./list-cards";
import { onward } from "./onward";

/** A deck of these cards, over the screen they were tapped on. */
export function openCards(
	cards: readonly FeedCardV3[],
	start: number,
	tab: ListTab,
	next?: PlaceList["next"],
): void {
	router.push({
		pathname: "/place",
		params: { kind: "list", id: primeList(cards, start, tab, next) },
	});
}

/** The last tap asked about: an answer that lands after another tap is dropped. */
let lastAsk = 0;

/**
 * @param paths the list's places, by the path of their page, in its order
 * @param tapped the one tapped, by the same
 * @param tab the tab the screen is on
 */
export async function openPlace(
	paths: readonly string[],
	tapped: string,
	tab: ListTab,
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
	const list =
		paths.length > 0 ? listCards(pool, paths, tapped, card) : undefined;
	if (list && list.cards.length > 1) {
		openCards(list.cards, list.start, tab);
		return;
	}
	// Tapped by itself, or the only one of its list with a card (a search for
	// Denver): the deck goes on from it.
	const on = onward(pool, card, new Set(useFeedSession.getState().seenIds));
	openCards(
		[card, ...(on?.cards ?? [])],
		0,
		tab,
		on ? { line: on.line, away: on.away, end: on.end } : undefined,
	);
}
