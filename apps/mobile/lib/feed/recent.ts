/**
 * What the You tab's RECENT list shows, and what taking a heart back needs to
 * undo (phase140).
 *
 * ── Why this is a SNAPSHOT and not just an id ───────────────────────────────
 *
 * The Saved tab keeps ids and re-fetches each row from the detail endpoints on
 * mount, which is right there: a saved home is a thing the buyer will come back
 * to over weeks, and its price must not be stale. RECENT is the opposite — a
 * log of what just happened, read seconds to minutes later, and four detail
 * round-trips to redraw a list of cards the app had in memory at swipe time
 * would be slower and no more true.
 *
 * So each entry carries the two lines and the thumbnail the card was already
 * showing. If a price changes after the swipe, the RECENT row keeps the price
 * the buyer actually saw when they passed — which is the honest thing for a
 * history to say.
 *
 * ── Not a trade-off ─────────────────────────────────────────────────────────
 *
 * A trade-off answer is a preference statement, and §1.8 already rules those
 * out of undo ("信号已入 scope"). `recentEntryFor` returns `null` for it, so
 * nothing unrevertible can reach the list.
 *
 * A city's card is listed since phase414. It had been left out while no area
 * card was in the deck (2026-08-22); city films put it back (phase327), and
 * the card's hide button needs somewhere its verdict can be taken back from.
 *
 * ── Every film shown, not only the verdicts (phase822) ──────────────────────
 *
 * Owner, 2026-12-08: 「you tab recent里没有实时更新」 — 「刷过的片子没进
 * Recent」. Since a swipe stopped being a verdict (phase414) only a heart
 * reached the list, so a buyer who had watched ten films found it
 * unchanged. A place now goes in as it comes to the front of the deck, with no
 * verdict; a heart given later is written onto the same row.
 *
 * Pure: no react, no store, no clock — `at` is supplied by the caller.
 */
import type { FeedCardV3 } from "./card-types";

/** How many verdicts the list keeps. Older entries fall off the end. */
export const RECENT_CAP = 30;

export interface RecentEntry {
	id: string;
	kind: "listing" | "community" | "area";
	/** The heart; absent when only seen. */
	verdict?: "right";
	/** Epoch ms of the verdict, or of the film coming to the front. */
	at: number;
	/** The card's own headline — an address, or a community's or city's name. */
	title: string;
	/** One supporting line, built only from fields the card really had. */
	subtitle: string;
	thumbUrl?: string;
	/** The unit the swipe credited, so the verdict can be handed back. */
	geoUnitId?: string;
	/**
	 * The attention weight the swipe added to its geo tally (`swipeWeight`),
	 * snapshotted so that taking it back subtracts the same amount. Absent on entries
	 * from before weighting existed — those added exactly 1.
	 */
	weight?: number;
}

/**
 * A place as RECENT knows it, before any verdict: what a screen that is not
 * the deck hands over to record one (`useFeedSession.setLiked`).
 */
export type RecentPlace = Omit<RecentEntry, "verdict" | "at" | "weight">;

/**
 * Snapshot one swipe — or, with no verdict, one card shown — or `null` when
 * the card is not one the You tab lists.
 */
export function recentEntryFor(
	card: FeedCardV3,
	verdict: "right" | undefined,
	at: number,
	weight?: number,
): RecentEntry | null {
	if (card.kind === "listing") {
		return {
			id: card.id,
			kind: "listing",
			...(verdict ? { verdict } : {}),
			at,
			title: card.address,
			// Price and place only. `bedBathSqft` is a three-part string that
			// wraps the row on an SE, and the price is what a buyer recognises a
			// home they just passed by.
			subtitle: [card.priceLabel, card.locality].filter(Boolean).join(" · "),
			...(card.heroUrl ? { thumbUrl: card.heroUrl } : {}),
			...(card.geoUnitId ? { geoUnitId: card.geoUnitId } : {}),
			...(weight !== undefined ? { weight } : {}),
		};
	}
	if (card.kind === "community") {
		return {
			id: card.id,
			kind: "community",
			...(verdict ? { verdict } : {}),
			at,
			title: card.name,
			subtitle: `${card.city}, ${card.state}`,
			...(card.heroUrl ? { thumbUrl: card.heroUrl } : {}),
			...(card.geoUnitId ? { geoUnitId: card.geoUnitId } : {}),
			...(weight !== undefined ? { weight } : {}),
		};
	}
	if (card.kind === "area") {
		return {
			id: card.id,
			kind: "area",
			...(verdict ? { verdict } : {}),
			at,
			title: card.unit.name,
			subtitle: card.unit.state,
			...(card.unit.heroUrl ? { thumbUrl: card.unit.heroUrl } : {}),
			geoUnitId: card.unit.id,
			...(weight !== undefined ? { weight } : {}),
		};
	}
	return null;
}

/** A row as only shown: its heart taken back, or never given. */
export function seenOnly(entry: RecentEntry): RecentEntry {
	const { verdict: _verdict, weight: _weight, ...seen } = entry;
	return seen;
}

/**
 * Newest first, one entry per card id, capped.
 *
 * De-duping by id matters because §1.9 has the composer re-emit a seen card
 * once fresh inventory runs out: without this the same home could occupy three
 * rows of a five-row list with three different verdicts, of which only the
 * newest is true.
 *
 * A place seen again keeps the verdict its row had: being shown a liked film
 * once more does not take the heart away.
 */
export function pushRecent(
	list: readonly RecentEntry[],
	entry: RecentEntry,
	cap: number = RECENT_CAP,
): readonly RecentEntry[] {
	const had = list.find((e) => e.id === entry.id);
	const row =
		entry.verdict === undefined && had?.verdict !== undefined
			? {
					...entry,
					verdict: had.verdict,
					...(had.weight !== undefined ? { weight: had.weight } : {}),
				}
			: entry;
	return [row, ...list.filter((e) => e.id !== entry.id)].slice(0, cap);
}
