/**
 * A place's own deck (phase404.3): a city's neighbourhoods, or a
 * neighbourhood's homes, opened from the place's card on the feed and from its
 * Explore page.
 *
 * Owner, 2026-11-25: 「我应该可以在喜欢某一个city之后 … 使得feed局限在这个city
 * 同理 也应该可以在喜欢某个community之后 进一步看这个社区的房子」.
 *
 * There was a second half — the feed following a like, queueing a liked
 * city's neighbourhoods behind the next card (phase404.3–404.6). The owner
 * took it out on 2026-11-26 until it is designed: 「先不要默认喜欢city或者
 * community后接着放这个社区或者房子的内容 这部分推荐等设计好了再做」.
 *
 * Pure: no react, no store, no clock — same contract as the rest of `lib/feed`.
 */
import type { AreaCardV3, FeedCardV3 } from "./card-types";
import type { FeedPool } from "./generate-feed";

/** What the buyer has already been shown, and what they turned down. */
export interface SwipeHistory {
	/** Every card shown, on any day. */
	seenIds: ReadonlySet<string>;
	passedIds: ReadonlySet<string>;
}

/** Those not seen yet, then those that were, then those that were passed. */
function freshFirst<T extends { id: string }>(
	items: readonly T[],
	history: SwipeHistory,
): T[] {
	const passed = (c: T) => history.passedIds.has(c.id);
	const seen = (c: T) => history.seenIds.has(c.id);
	return [
		...items.filter((c) => !passed(c) && !seen(c)),
		...items.filter((c) => !passed(c) && seen(c)),
		...items.filter(passed),
	];
}

/**
 * Coming back to a deck from a place's page: the cards swiped there leave the
 * part of this deck nothing has mounted, so the buyer is not handed them
 * again. The input deck by identity when nothing goes.
 *
 * @param index the active index — it and the card behind it are mounted
 */
export function withoutSwipedAway(
	deck: readonly FeedCardV3[],
	index: number,
	swipedAway: ReadonlySet<string>,
): readonly FeedCardV3[] {
	if (swipedAway.size === 0) return deck;
	const kept = deck.filter((c, i) => i <= index + 1 || !swipedAway.has(c.id));
	return kept.length === deck.length ? deck : kept;
}

/** One place: a city (by its unit id) or a neighbourhood (by slug). */
export interface PlaceFocus {
	kind: "city" | "community";
	id: string;
	name: string;
}

/**
 * A metro area's cities (phase1470): the area by its page's slug, and the
 * slugs of its cities' pages, nearest its centre first. Like a `list`
 * it is cut from the whole pool the phone holds, which has every filmed city
 * on every answer — the server narrows nothing to it.
 */
export interface AreaFocus {
	kind: "area";
	id: string;
	name: string;
	citySlugs: readonly string[];
}

/**
 * What a place's page may be opened on: a place — or, since phase742, a
 * `list`: the places of a list somewhere in the app, in its order
 * (`primeList`), or one place alone; or, since phase1470, a metro area's
 * cities.
 */
export type DeckFocus =
	| PlaceFocus
	| { kind: "list"; id: string; name: string }
	| AreaFocus;

/**
 * The one place the server narrows a pool to — none for a `list` or a metro
 * area's cities, which are cut from the whole pool.
 */
export function narrowedPlace(
	focus: DeckFocus | undefined,
): PlaceFocus | undefined {
	return focus?.kind === "city" || focus?.kind === "community"
		? focus
		: undefined;
}

/**
 * A metro area's cities that have a film, as the cards the feed deals for
 * them: the pool's city units whose page is among `citySlugs`, in that order.
 * A city of the area with no film is not in the pool and not here; the area's
 * own card never is.
 */
export function areaCities(
	pool: Pick<FeedPool, "geoUnits">,
	citySlugs: readonly string[],
): AreaCardV3[] {
	const bySlug = new Map(
		pool.geoUnits.flatMap((u) =>
			u.level === "city" && u.citySlug ? [[u.citySlug, u] as const] : [],
		),
	);
	return [...new Set(citySlugs)].flatMap((slug) => {
		const unit = bySlug.get(slug);
		return unit ? [{ kind: "area", id: `area-${unit.id}`, unit }] : [];
	});
}

/** The deck a focus opens on, from the pool its page holds (`placeDeck`). */
export function focusDeck(
	pool: FeedPool,
	focus: DeckFocus,
	history: SwipeHistory,
): FeedCardV3[] {
	// A list is dealt whole by `placeList`, never from a pool: it has no deck here.
	if (focus.kind === "list") return [];
	return placeDeck(
		pool,
		focus.kind,
		history,
		focus.kind === "area" ? focus.citySlugs : [],
	);
}

/** A deck focus as the `/place` route's params carry it, and back (`parsePlaceFocus`). */
export function placeParams(focus: PlaceFocus | AreaFocus): {
	kind: string;
	id: string;
	name: string;
	cities?: string;
} {
	return {
		kind: focus.kind,
		id: focus.id,
		name: focus.name,
		...(focus.kind === "area" ? { cities: focus.citySlugs.join(",") } : {}),
	};
}

/**
 * The tab a list is on, which stays lit under its deck. "messages" is an
 * agent's Agent tab too: people are on it, whichever the bar has.
 */
export type ListTab = "feed" | "search" | "saved" | "messages" | "you";

/**
 * A list handed to the page that opens over it: its cards, in order, and the
 * one that was tapped. The cards themselves, not their ids (phase1469): the
 * page's own pool may not hold a place put on show since the app opened, and
 * it leaves out one the buyer has hidden, which Recent still opens.
 *
 * In memory only — a list is of the moment, and a page reopened cold has
 * nothing to show and says so. Each under an id of its own: a page of "You may
 * also like" can stand over another list's.
 */
interface PlaceList {
	cards: readonly FeedCardV3[];
	start: number;
	tab: ListTab;
}
const NO_LIST: PlaceList = { cards: [], start: 0, tab: "search" };
const lists = new Map<string, PlaceList>();

/** Keeps the list and answers its id, for the page's `id` param. */
export function primeList(
	cards: readonly FeedCardV3[],
	start: number,
	tab: ListTab,
): string {
	const id = `list-${lists.size + 1}`;
	lists.set(id, {
		cards,
		start: Math.max(0, Math.min(cards.length - 1, start)),
		tab,
	});
	return id;
}

export function placeList(id: string): PlaceList {
	return lists.get(id) ?? NO_LIST;
}

/**
 * The part of a pool that is one place's — what the server would answer for
 * it (`apps/web/lib/feed/pool-focus.ts`), cut from a pool the phone already
 * holds. A place's page opens on this instead of on a skeleton (phase404.10;
 * owner, 2026-11-26: 「点击communities … 到下一层的时候有点慢 提前可以缓存」),
 * and the server's own answer replaces it when it lands.
 */
export function narrowPool(pool: FeedPool, focus: PlaceFocus): FeedPool {
	// Built field by field: a place's deck has no metro areas (`pool.areas`).
	if (focus.kind === "city") {
		return {
			geoUnits: pool.geoUnits.filter((u) => u.id === focus.id),
			communities: pool.communities.filter((c) => c.geoUnitId === focus.id),
			listings: pool.listings.filter((l) => l.geoUnitId === focus.id),
		};
	}
	const community = pool.communities.find((c) => c.slug === focus.id);
	return {
		geoUnits: pool.geoUnits.filter((u) => u.id === community?.geoUnitId),
		communities: community ? [community] : [],
		listings: pool.listings.filter((l) => l.communityId === focus.id),
	};
}

/**
 * The place a card is the way into, when the pool holds something inside it:
 * a metro area with a filmed city (phase1523; owner, 2026-12-30: 「metro area
 * 要有一个cities的按钮吧」), a city with a neighbourhood, a neighbourhood with a
 * home. Whatever the buyer
 * has seen or passed — the link to a place does not wait for a like, and its
 * page shows all of it.
 *
 * A neighbourhood's homes are not in the feed's pool (phase783): the card
 * says how many are for sale there (`homesForSale`) and its deck reads them
 * when it is opened.
 */
export function placeWithin(
	card: FeedCardV3,
	pool: FeedPool,
): PlaceFocus | AreaFocus | null {
	if (card.kind === "area") {
		const { areaSlug, citySlugs = [] } = card.unit;
		if (areaSlug !== undefined) {
			return areaCities(pool, citySlugs).length > 0
				? { kind: "area", id: areaSlug, name: card.unit.name, citySlugs }
				: null;
		}
		return pool.communities.some((c) => c.geoUnitId === card.unit.id)
			? { kind: "city", id: card.unit.id, name: card.unit.name }
			: null;
	}
	if (card.kind === "community") {
		return (card.homesForSale ?? 0) > 0 ||
			pool.listings.some((l) => l.communityId === card.slug)
			? { kind: "community", id: card.slug, name: card.name }
			: null;
	}
	return null;
}

/**
 * What the link into a place's deck says, on the feed and on its Explore page:
 * what is inside, not the place's name again. It shares the feed's place row
 * with the place line, and "More of Johns Creek" left the line too little
 * room (owner, 2026-11-26: 「如果社区或者city名字长 前半部分就很小」); the name
 * is on the card right under it.
 */
export function placeLinkLabel(focus: PlaceFocus | AreaFocus): string {
	if (focus.kind === "area") return "Cities";
	return focus.kind === "city" ? "Communities" : "Homes";
}

/**
 * The word under the card's round deck button (phase723). "Communities" did
 * not fit the button's column and was cut to "Communit…" (owner, 2026-12-06:
 * 「city card 右下角的communities被省略了 fix 用community就行」); the page
 * headers and the after-film page keep the plural, they have the room.
 */
export function placeButtonLabel(focus: PlaceFocus | AreaFocus): string {
	if (focus.kind === "area") return "Cities";
	return focus.kind === "city" ? "Community" : "Homes";
}

/** The same link read aloud, where there is no card to say whose. */
export function placeLinkAccessibilityLabel(
	focus: PlaceFocus | AreaFocus,
): string {
	return `${placeLinkLabel(focus)} in ${focus.name}`;
}

/**
 * What the button on a place's name band says (phase1111; owner, 2026-12-21,
 * on `/demos/place-name-band-v3`: 「7homes for sale and browse communities」).
 * A neighbourhood's says how many homes are for sale there — `homes`, the
 * server's whole count, not the deck's first page — and the words alone while
 * that is not known. The page's name is right above it, so not again: his
 * 2026-12-04 "make it explicit" was for the button under the band, away from
 * the name; read aloud it still says whose (`placeBandAccessibilityLabel`).
 */
export function placeBandLabel(focus: PlaceFocus, homes?: number): string {
	if (focus.kind === "city") return "Browse communities";
	if (homes === undefined || homes <= 0) return "Homes for sale";
	return `${homes} ${homes === 1 ? "home" : "homes"} for sale`;
}

/** What the button on a metro area's name band says: its cities' deck (phase1470). */
export const AREA_BAND_LABEL = "Browse cities";

/**
 * The same on the page after a film, on the button's two lines (phase1338):
 * "16 homes / for sale".
 */
export function homesButtonWords(homes?: number): string {
	if (homes === undefined || homes <= 0) return "Homes\nfor sale";
	return `${homes} ${homes === 1 ? "home" : "homes"}\nfor sale`;
}

export function placeBandAccessibilityLabel(
	focus: PlaceFocus,
	homes?: number,
): string {
	return `${placeBandLabel(focus, homes)} in ${focus.name}`;
}

/**
 * What a place's own page says at its top (phase404.13). The city and state
 * stay in it — the line above every feed card says them, and the page has no
 * such line (owner, 2026-11-27: 「进了community和home 也保留这个city state 在
 * title 里」):
 *
 *     Suwanee, GA          a city's page
 *     Communities
 *
 *     Edinburgh            a neighbourhood's page
 *     Homes · Suwanee, GA
 *
 * Read from the page's own pool, which carries the city's unit and the
 * neighbourhood's row; the place's name alone until it has landed.
 *
 * A list says nothing: each of its cards is under its own name, as on the
 * feed (`deckNamed`), and past the last there is only the way back.
 */
export function placeHeader(
	focus: DeckFocus,
	pool: Pick<FeedPool, "geoUnits" | "communities">,
): { title: string; subtitle: string } {
	if (focus.kind === "list") {
		return { title: "", subtitle: "" };
	}
	// The area's name over what the deck holds, as a city's over "Communities".
	const holds = placeLinkLabel(focus);
	if (focus.kind === "area") return { title: focus.name, subtitle: holds };
	if (focus.kind === "city") {
		const unit = pool.geoUnits.find((u) => u.id === focus.id);
		const name = unit?.name ?? focus.name;
		return {
			title: unit?.state ? `${name}, ${unit.state}` : name,
			subtitle: holds,
		};
	}
	const community = pool.communities.find((c) => c.slug === focus.id);
	const where =
		community?.city && community.state
			? `${community.city}, ${community.state}`
			: community?.city;
	return {
		title: community?.name ?? focus.name,
		subtitle: where ? `${holds} · ${where}` : holds,
	};
}

/** A route's params as a focus, or null when they do not name a place. */
export function parsePlaceFocus(params: {
	kind?: string | string[];
	id?: string | string[];
	name?: string | string[];
	/** A metro area's cities: their pages' slugs, comma-joined (`placeParams`). */
	cities?: string | string[];
}): DeckFocus | null {
	const { kind, id, name, cities } = params;
	if (
		kind !== "city" &&
		kind !== "community" &&
		kind !== "list" &&
		kind !== "area"
	)
		return null;
	if (typeof id !== "string" || id.length === 0) return null;
	const named = typeof name === "string" ? name : "";
	if (kind === "area") {
		const citySlugs =
			typeof cities === "string" ? cities.split(",").filter(Boolean) : [];
		return { kind, id, name: named, citySlugs };
	}
	return { kind, id, name: named };
}

/**
 * A place's own deck, from the pool the server narrowed to it: a city's
 * neighbourhoods, then its homes; a neighbourhood's homes. Never the place's
 * own card — the buyer came here from its page — and no composer: nothing is
 * rationed or looped, the deck simply ends.
 *
 * ALL of the place, in `freshFirst`'s order. A neighbourhood passed weeks ago
 * is still here, last: the buyer asked for this place, and a page of three
 * that shows two reads as broken.
 *
 * A metro area's deck (`citySlugs`, phase1470) is its cities' cards and
 * nothing else — no community, no home — nearest the area's centre first
 * (`citySlugs`, phase1523), seen or not.
 */
export function placeDeck(
	pool: FeedPool,
	kind: PlaceFocus["kind"] | AreaFocus["kind"],
	history: SwipeHistory,
	/** A metro area's cities (`AreaFocus.citySlugs`); read for `area` alone. */
	citySlugs: readonly string[] = [],
): FeedCardV3[] {
	if (kind === "area") return areaCities(pool, citySlugs);
	return [
		...(kind === "city" ? freshFirst(pool.communities, history) : []),
		...freshFirst(pool.listings, history),
	];
}
