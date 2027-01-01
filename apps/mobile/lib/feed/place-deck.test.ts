/**
 * A place's own deck (phase404.3): what it shows, what its link says, and how
 * the feed is tidied when the buyer comes back from it.
 */
import { describe, expect, it } from "vitest";
import type {
	AreaCardV3,
	CommunityCardV3,
	FeedCardV3,
	ListingCardV3,
} from "./card-types";
import type { FeedPool } from "./generate-feed";
import {
	type AreaFocus,
	type SwipeHistory,
	areaCities,
	focusDeck,
	homesButtonWords,
	narrowPool,
	narrowedPlace,
	parsePlaceFocus,
	placeBandAccessibilityLabel,
	placeBandLabel,
	placeDeck,
	placeHeader,
	placeLinkAccessibilityLabel,
	placeLinkLabel,
	placeList,
	placeParams,
	placeWithin,
	primeList,
	withoutSwipedAway,
} from "./place-deck";

const SUWANEE = "city:suwanee-ga";
const ALPHARETTA = "city:alpharetta-ga";

function city(id: string): AreaCardV3 {
	return {
		kind: "area",
		id: `area-${id}`,
		unit: {
			id,
			level: "city",
			name: id,
			state: "GA",
			centroid: { lat: 34, lng: -84 },
			communityCount: 3,
			sampleCommunityNames: [],
			stats: {},
		},
	};
}

function community(id: string, geoUnitId: string): CommunityCardV3 {
	return {
		kind: "community",
		id,
		slug: id,
		name: id,
		city: "Suwanee",
		state: "GA",
		heroUrl: `https://example.test/${id}.jpg`,
		geoUnitId,
	};
}

function home(id: string, communityId: string): ListingCardV3 {
	return {
		kind: "listing",
		id,
		slug: id,
		address: `${id} St`,
		priceLabel: "$400,000",
		bedBathSqft: "3 bd · 2 ba",
		heroUrl: `https://example.test/${id}.jpg`,
		communityId,
	};
}

const edinburgh = community("edinburgh", SUWANEE);
const harvest = community("harvest-park", SUWANEE);
const aberdeen = community("aberdeen", SUWANEE);
const windward = community("windward", ALPHARETTA);
const northbrooke = community("northbrooke", "city:cumming-ga");

const pool: FeedPool = {
	geoUnits: [],
	listings: [
		home("h1", "edinburgh"),
		home("h2", "edinburgh"),
		home("h3", "windward"),
	],
	communities: [edinburgh, windward, harvest, northbrooke, aberdeen],
};

const NOTHING: SwipeHistory = { seenIds: new Set() };
const ids = (cards: readonly FeedCardV3[]) => cards.map((c) => c.id);

describe("placeDeck — a place's own page", () => {
	const narrowed: FeedPool = {
		geoUnits: [],
		communities: [edinburgh, harvest, aberdeen],
		listings: [home("h1", "edinburgh")],
	};

	it("a city's is its neighbourhoods, then its homes", () => {
		expect(ids(placeDeck(narrowed, "city", NOTHING))).toEqual([
			"edinburgh",
			"harvest-park",
			"aberdeen",
			"h1",
		]);
	});

	it("a city's has those with homes for sale first, among the new and the seen (phase1639)", () => {
		const selling = (c: CommunityCardV3) => ({ ...c, homesForSale: 2 });
		const some: FeedPool = {
			geoUnits: [],
			communities: [edinburgh, selling(harvest), aberdeen, selling(windward)],
			listings: [],
		};
		const history: SwipeHistory = { seenIds: new Set(["harvest-park"]) };
		expect(ids(placeDeck(some, "city", history))).toEqual([
			"windward",
			"edinburgh",
			"aberdeen",
			"harvest-park",
		]);
	});

	it("a neighbourhood's is its homes, not its own card", () => {
		const one: FeedPool = { ...narrowed, communities: [edinburgh] };
		expect(ids(placeDeck(one, "community", NOTHING))).toEqual(["h1"]);
	});

	it("is all of the place, what is new first", () => {
		const history: SwipeHistory = {
			seenIds: new Set(["edinburgh", "harvest-park"]),
		};
		expect(ids(placeDeck(narrowed, "city", history))).toEqual([
			"aberdeen",
			"edinburgh",
			"harvest-park",
			"h1",
		]);
	});
});

describe("withoutSwipedAway — back from a place's page", () => {
	const deck: FeedCardV3[] = [
		city(SUWANEE),
		edinburgh,
		harvest,
		aberdeen,
		windward,
	];

	it("drops what was swiped there from the part of the deck not yet mounted", () => {
		const out = withoutSwipedAway(
			deck,
			0,
			new Set(["edinburgh", "harvest-park", "aberdeen"]),
		);
		// Edinburgh is behind the top card — mounted, so it stays.
		expect(ids(out)).toEqual([`area-${SUWANEE}`, "edinburgh", "windward"]);
	});

	it("returns the deck by identity when nothing was swiped there", () => {
		expect(withoutSwipedAway(deck, 0, new Set())).toBe(deck);
		expect(withoutSwipedAway(deck, 0, new Set(["northbrooke"]))).toBe(deck);
	});
});

describe("parsePlaceFocus", () => {
	it("reads a city and a neighbourhood", () => {
		expect(
			parsePlaceFocus({ kind: "city", id: SUWANEE, name: "Suwanee" }),
		).toEqual({
			kind: "city",
			id: SUWANEE,
			name: "Suwanee",
		});
		expect(parsePlaceFocus({ kind: "community", id: "edinburgh" })).toEqual({
			kind: "community",
			id: "edinburgh",
			name: "",
		});
	});

	it("names no place for anything else", () => {
		expect(parsePlaceFocus({})).toBeNull();
		expect(parsePlaceFocus({ kind: "county", id: "x" })).toBeNull();
		expect(parsePlaceFocus({ kind: "city", id: "" })).toBeNull();
		expect(parsePlaceFocus({ kind: "city", id: ["a", "b"] })).toBeNull();
	});
});

describe("placeWithin — the place a card is the way into", () => {
	it("a city with a neighbourhood in the pool, liked or not", () => {
		expect(placeWithin(city(SUWANEE), pool)).toEqual({
			kind: "city",
			id: SUWANEE,
			name: SUWANEE,
		});
	});

	it("a neighbourhood with a home in the pool", () => {
		expect(placeWithin(edinburgh, pool)).toEqual({
			kind: "community",
			id: "edinburgh",
			name: "edinburgh",
		});
	});

	it("a neighbourhood that says it has homes for sale, before any is read", () => {
		const noHomes = { ...pool, listings: [] };
		expect(placeWithin({ ...edinburgh, homesForSale: 9 }, noHomes)).toEqual({
			kind: "community",
			id: "edinburgh",
			name: "edinburgh",
		});
	});

	it("no place for a card with nothing inside it", () => {
		expect(placeWithin(city("city:nowhere-ga"), pool)).toBeNull();
		// The store build's pool has no homes: no neighbourhood has a link.
		expect(placeWithin(edinburgh, { ...pool, listings: [] })).toBeNull();
		expect(placeWithin(home("h1", "edinburgh"), pool)).toBeNull();
	});

	it("says what is inside, short — the name is on the card under it", () => {
		const suwanee = { kind: "city", id: SUWANEE, name: "Suwanee" } as const;
		const edinburghFocus = {
			kind: "community",
			id: "edinburgh",
			name: "Edinburgh",
		} as const;
		expect(placeLinkLabel(suwanee)).toBe("Communities");
		expect(placeLinkLabel(edinburghFocus)).toBe("Homes");
		// Read aloud, it says whose.
		expect(placeLinkAccessibilityLabel(suwanee)).toBe("Communities in Suwanee");
		expect(placeLinkAccessibilityLabel(edinburghFocus)).toBe(
			"Homes in Edinburgh",
		);
	});

	it("on a page's band: how many homes are for sale, or the city's browse", () => {
		const suwanee = { kind: "city", id: SUWANEE, name: "Suwanee" } as const;
		const edinburghFocus = {
			kind: "community",
			id: "edinburgh",
			name: "Edinburgh",
		} as const;
		expect(placeBandLabel(edinburghFocus, 7)).toBe("7 homes for sale");
		expect(placeBandLabel(edinburghFocus, 1)).toBe("1 home for sale");
		// Not known yet: the words alone, never "0".
		expect(placeBandLabel(edinburghFocus)).toBe("Homes for sale");
		for (const n of [undefined, 0, 1, 16])
			expect(homesButtonWords(n).replace("\n", " ")).toBe(
				placeBandLabel(edinburghFocus, n),
			);
		expect(placeBandLabel(edinburghFocus, 0)).toBe("Homes for sale");
		expect(placeBandLabel(suwanee, 18)).toBe("Browse communities");
		expect(placeBandAccessibilityLabel(edinburghFocus, 7)).toBe(
			"7 homes for sale in Edinburgh",
		);
		expect(placeBandAccessibilityLabel(suwanee)).toBe(
			"Browse communities in Suwanee",
		);
	});
});

describe("narrowPool — a place's part of a pool the phone already holds", () => {
	const suwanee = city(SUWANEE).unit;
	const alpharetta = city(ALPHARETTA).unit;
	const whole: FeedPool = {
		geoUnits: [alpharetta, suwanee],
		communities: [edinburgh, windward, harvest, aberdeen],
		listings: [home("h1", "edinburgh"), home("h3", "windward")],
	};

	it("a city's: its unit and its neighbourhoods, nobody else's", () => {
		const out = narrowPool(whole, {
			kind: "city",
			id: SUWANEE,
			name: "Suwanee",
		});
		expect(out.geoUnits.map((u) => u.id)).toEqual([SUWANEE]);
		expect(ids(out.communities)).toEqual([
			"edinburgh",
			"harvest-park",
			"aberdeen",
		]);
		// And so the deck its page opens on is the one the server would deal.
		expect(ids(placeDeck(out, "city", NOTHING))).toEqual([
			"edinburgh",
			"harvest-park",
			"aberdeen",
		]);
	});

	it("a neighbourhood's: itself, its city, its homes", () => {
		const out = narrowPool(whole, {
			kind: "community",
			id: "edinburgh",
			name: "Edinburgh",
		});
		expect(out.geoUnits.map((u) => u.id)).toEqual([SUWANEE]);
		expect(ids(out.communities)).toEqual(["edinburgh"]);
		expect(ids(out.listings)).toEqual(["h1"]);
	});

	it("is empty for a place the pool does not hold", () => {
		const out = narrowPool(whole, {
			kind: "city",
			id: "city:nowhere-ga",
			name: "Nowhere",
		});
		expect(out).toEqual({ geoUnits: [], communities: [], listings: [] });
	});
});

describe("placeHeader — the top of a place's own page", () => {
	const suwanee = { ...city(SUWANEE).unit, name: "Suwanee" };
	const named = { ...edinburgh, name: "Edinburgh" };
	const pool = { geoUnits: [suwanee], communities: [named] };

	it("a city's page keeps the city and state, over what the page holds", () => {
		expect(
			placeHeader({ kind: "city", id: SUWANEE, name: "Suwanee" }, pool),
		).toEqual({ title: "Suwanee, GA", subtitle: "Communities" });
	});

	it("a neighbourhood's page names it, and keeps its city and state beside what it holds", () => {
		expect(
			placeHeader(
				{ kind: "community", id: "edinburgh", name: "Edinburgh" },
				pool,
			),
		).toEqual({ title: "Edinburgh", subtitle: "Homes · Suwanee, GA" });
	});

	it("says the name alone until the page's pool has landed", () => {
		const empty = { geoUnits: [], communities: [] };
		expect(
			placeHeader({ kind: "city", id: SUWANEE, name: "Suwanee" }, empty),
		).toEqual({ title: "Suwanee", subtitle: "Communities" });
		expect(
			placeHeader(
				{ kind: "community", id: "edinburgh", name: "Edinburgh" },
				empty,
			),
		).toEqual({ title: "Edinburgh", subtitle: "Homes" });
	});
});

describe("a list's places as a deck (phase742)", () => {
	const card = (id: string): FeedCardV3 => ({
		kind: "community",
		id,
		slug: id,
		name: id.toUpperCase(),
		city: "Cumming",
		state: "GA",
		heroUrl: `hero-${id}`,
	});
	const EMPTY: FeedPool = { geoUnits: [], listings: [], communities: [] };

	it("keeps the cards in the list's order, from the one tapped", () => {
		const id = primeList([card("c"), card("a")], 1, "search");
		expect(placeList(id).cards.map((c) => c.id)).toEqual(["c", "a"]);
		expect(placeList(id).start).toBe(1);
		// A start past the end is the last card.
		expect(
			placeList(primeList([card("a"), card("b")], 9, "search")).start,
		).toBe(1);
	});

	it("keeps a list under a page opened over it (phase1469)", () => {
		const saved = primeList([card("a"), card("b")], 0, "saved");
		const alike = primeList([card("x")], 0, "feed");
		expect(alike).not.toBe(saved);
		expect(placeList(saved).cards.map((c) => c.id)).toEqual(["a", "b"]);
		expect(placeList(alike).cards.map((c) => c.id)).toEqual(["x"]);
	});

	it("is a focus the page takes, with no title of its own (phase1471)", () => {
		const id = primeList([card("a")], 0, "search");
		const focus = parsePlaceFocus({ kind: "list", id });
		expect(focus).toEqual({ kind: "list", id, name: "" });
		expect(focus && placeHeader(focus, EMPTY)).toEqual({
			title: "",
			subtitle: "",
		});
	});

	it("is empty for a page reopened cold", () => {
		expect(placeList("list-of-another-launch").cards).toEqual([]);
	});
});

describe("a metro area's cities as a deck (phase1470)", () => {
	const unit = (slug: string | undefined, id = `city:${slug}`) => ({
		...city(id).unit,
		...(slug ? { citySlug: slug } : {}),
	});
	const metro = {
		...city("area:greater-atlanta-ga").unit,
		level: "area" as const,
		areaSlug: "greater-atlanta-ga",
	};
	const POOL: FeedPool = {
		geoUnits: [
			unit("suwanee-ga"),
			unit("alpharetta-ga"),
			unit("decatur-ga"),
			// A city with no film has no page, and no card here.
			unit(undefined, "city:milton-ga"),
		],
		areas: [metro],
		listings: [home("h1", "edinburgh")],
		communities: [edinburgh, windward],
	};
	const FOCUS: AreaFocus = {
		kind: "area",
		id: "greater-atlanta-ga",
		name: "Greater Atlanta",
		citySlugs: ["decatur-ga", "roswell-ga", "suwanee-ga", "decatur-ga"],
	};

	it("deals the area's cities that are in the pool, in the page's order, each once", () => {
		expect(ids(areaCities(POOL, FOCUS.citySlugs))).toEqual([
			"area-city:decatur-ga",
			"area-city:suwanee-ga",
		]);
	});

	it("is city cards only: no community, no home, not the area's own card", () => {
		const deck = focusDeck(POOL, FOCUS, {
			// Seen or not, the page's order stands.
			seenIds: new Set(["area-city:decatur-ga"]),
		});
		expect(ids(deck)).toEqual(["area-city:decatur-ga", "area-city:suwanee-ga"]);
		expect(
			deck.every((c) => c.kind === "area" && c.unit.level === "city"),
		).toBe(true);
		expect(deck[0]).toEqual({
			kind: "area",
			id: "area-city:decatur-ga",
			unit: POOL.geoUnits[2],
		});
	});

	it("is empty when none of its cities has a film, or it names none", () => {
		expect(areaCities(POOL, ["roswell-ga", "milton-ga"])).toEqual([]);
		expect(areaCities(POOL, [])).toEqual([]);
		expect(placeDeck(POOL, "area", NOTHING)).toEqual([]);
		expect(areaCities({ geoUnits: [] }, FOCUS.citySlugs)).toEqual([]);
	});

	it("travels in the route's params and back", () => {
		const params = placeParams(FOCUS);
		expect(params).toEqual({
			kind: "area",
			id: "greater-atlanta-ga",
			name: "Greater Atlanta",
			cities: "decatur-ga,roswell-ga,suwanee-ga,decatur-ga",
		});
		expect(parsePlaceFocus(params)).toEqual(FOCUS);
		// A page reopened without them has an empty deck, and says so.
		expect(parsePlaceFocus({ kind: "area", id: "x" })).toEqual({
			kind: "area",
			id: "x",
			name: "",
			citySlugs: [],
		});
		expect(placeParams({ kind: "city", id: SUWANEE, name: "Suwanee" })).toEqual(
			{ kind: "city", id: SUWANEE, name: "Suwanee" },
		);
	});

	it("is headed by the area's name over what it holds, and narrows no pool", () => {
		expect(placeHeader(FOCUS, POOL)).toEqual({
			title: "Greater Atlanta",
			subtitle: "Cities",
		});
		expect(narrowedPlace(FOCUS)).toBeUndefined();
		expect(
			narrowedPlace({ kind: "list", id: "finder", name: "" }),
		).toBeUndefined();
		expect(narrowedPlace(undefined)).toBeUndefined();
		const suwanee = { kind: "city", id: SUWANEE, name: "Suwanee" } as const;
		expect(narrowedPlace(suwanee)).toBe(suwanee);
	});
});
