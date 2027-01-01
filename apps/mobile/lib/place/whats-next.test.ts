import { LANGS } from "@percho/shared/lang";
import { txKnown } from "@percho/shared/lang-tx";
import { describe, expect, it } from "vitest";
import type { CommunityCardV3, FeedCardV3 } from "../feed/card-types";
import type { FeedPool } from "../feed/generate-feed";
import type { GeoUnit } from "../feed/geo-unit";
import { onward } from "./onward";
import { type EndOf, cityCard, endLine, whatsNext } from "./whats-next";

const glance = (price: string): NonNullable<CommunityCardV3["glance"]> => ({
	place: { lead: "" },
	cells: [{ value: price, label: "median price" }],
});
const city = (
	slug: string,
	name: string,
	lat: number,
	lng: number,
	price: string,
): GeoUnit =>
	({
		id: `city:${slug}`,
		level: "city",
		name,
		state: slug.slice(-2).toUpperCase(),
		citySlug: slug,
		centroid: { lat, lng },
		videoUrl: `film-${slug}`,
		glance: glance(price),
	}) as GeoUnit;
const metro = (slug: string, name: string, citySlugs?: string[]): GeoUnit =>
	({
		id: `area:${slug}`,
		level: "area",
		name,
		areaSlug: slug,
		centroid: { lat: 0, lng: 0 },
		...(citySlugs ? { citySlugs } : {}),
	}) as GeoUnit;
const community = (
	slug: string,
	at: GeoUnit,
	n: number,
	homesForSale?: number,
): CommunityCardV3 => ({
	kind: "community",
	id: slug,
	slug,
	name: slug,
	city: at.name,
	state: "GA",
	heroUrl: "",
	geoUnitId: at.id,
	lat: at.centroid.lat + n / 100,
	lng: at.centroid.lng,
	...(homesForSale ? { homesForSale } : {}),
});
const some = (at: GeoUnit, n: number) =>
	Array.from({ length: n }, (_, i) =>
		community(`${at.name.toLowerCase()}-${i}`, at, i, i % 2 ? 2 : undefined),
	);

const MILTON = city("milton-ga", "Milton", 34.13, -84.3, "$1.1M");
// More homes sold than in the others: the walk through Greater Atlanta starts here.
const ALPHARETTA: GeoUnit = {
	...city("alpharetta-ga", "Alpharetta", 34.08, -84.29, "$725K"),
	heat: 0.41,
};
const SUWANEE = city("suwanee-ga", "Suwanee", 34.05, -84.07, "$619K");
const CLARKSTON = city("clarkston-ga", "Clarkston", 33.81, -84.24, "$250K");
const SAVANNAH = city("savannah-ga", "Savannah", 32.08, -81.09, "$340K");
const BELLEVUE = city("bellevue-wa", "Bellevue", 47.6, -122.2, "$1.5M");
const ATLANTA_AREA = metro("greater-atlanta-ga", "Greater Atlanta", [
	"alpharetta-ga",
	"milton-ga",
	"suwanee-ga",
	"clarkston-ga",
]);
const SEATTLE_AREA = metro("greater-seattle-wa", "Greater Seattle", [
	"bellevue-wa",
]);
const POOL: FeedPool = {
	geoUnits: [MILTON, ALPHARETTA, SUWANEE, CLARKSTON, SAVANNAH, BELLEVUE],
	areas: [ATLANTA_AREA, SEATTLE_AREA],
	communities: [
		...some(MILTON, 5),
		...some(ALPHARETTA, 6),
		...some(SUWANEE, 4).map((c) => ({ ...c, glance: glance("$620K") })),
	],
	listings: [],
};
const NONE: ReadonlySet<string> = new Set();
const ids = (cards: readonly FeedCardV3[]) => cards.map((c) => c.id);
const next = (end: EndOf, known = {}) =>
	whatsNext(POOL, end, { seen: NONE, liked: NONE, done: NONE, ...known });

describe("what a place opened by itself goes on to", () => {
	const on = (card: FeedCardV3, seen = NONE) => {
		const found = onward(POOL, card, seen);
		if (!found) throw new Error("nothing follows");
		return found;
	};

	it("Greater Atlanta: a city, two of its communities, the next city", () => {
		const { cards, line, away } = on(cityCard(ATLANTA_AREA));
		expect(ids(cards).slice(0, 4)).toEqual([
			"area-city:alpharetta-ga",
			"alpharetta-1",
			"alpharetta-3",
			"area-city:milton-ga",
		]);
		expect(line).toBe("Swipe to explore Greater Atlanta");
		expect(away).toBe(false);
	});

	it("a city: its communities, those with homes for sale first, those seen last", () => {
		const { cards, line } = on(cityCard(MILTON), new Set(["milton-1"]));
		expect(ids(cards)).toEqual([
			"milton-3",
			"milton-0",
			"milton-2",
			"milton-4",
			"milton-1",
		]);
		expect(line).toBe("Swipe to explore Milton");
	});

	it("a community: its city's others, nearest first, and not itself", () => {
		const { cards, end } = on(POOL.communities[3] as CommunityCardV3);
		expect(ids(cards)).toEqual([
			"milton-1",
			"milton-2",
			"milton-4",
			"milton-0",
		]);
		expect(end).toEqual({ kind: "city", id: MILTON.id });
	});

	it("a city of Greater Atlanta with nothing in it: the cities around it", () => {
		const { cards, line, away } = on(cityCard(CLARKSTON));
		expect(cards[0]?.id).toBe("area-city:alpharetta-ga");
		expect(ids(cards)).not.toContain("area-city:clarkston-ga");
		expect(line).toBe("Swipe to explore around Clarkston");
		expect(away).toBe(false);
	});

	// Owner, 2026-12-31: 「他要滑的话，就让他尽快导到亚特兰大这个区域」.
	it.each([
		[
			"a metro area that is one photograph",
			metro("greater-denver-co", "Greater Denver"),
		],
		["Greater Seattle", SEATTLE_AREA],
		["a city of Greater Seattle", BELLEVUE],
		["a city of Georgia, far off, with nothing in it", SAVANNAH],
		[
			"a city the phone does not hold",
			city("aurora-co", "Aurora", 39.7, -104.8, "$480K"),
		],
	])("%s: Greater Atlanta at the first swipe, and it says so", (_, unit) => {
		const { cards, line, away } = on(cityCard(unit));
		expect(cards[0]?.id).toBe("area-area:greater-atlanta-ga");
		expect(cards[1]?.id).toBe("area-city:alpharetta-ga");
		expect(line).toBe("Swipe to explore Greater Atlanta");
		expect(away).toBe(true);
	});

	it("never a home, and nothing after one", () => {
		const home = { kind: "listing", id: "h" } as FeedCardV3;
		expect(onward(POOL, home, NONE)).toBeNull();
		expect(
			on(cityCard(ATLANTA_AREA)).cards.some((c) => c.kind === "listing"),
		).toBe(false);
	});
});

describe("where to go from the end of a place", () => {
	const milton: EndOf = { kind: "city", id: MILTON.id };

	it("the nearest city first, and how much of it is left", () => {
		const [first, second] = next(milton, { done: new Set([MILTON.id]) });
		expect(first).toMatchObject({
			name: "Alpharetta",
			why: "3 mi from Milton",
			left: "6 communities you haven’t seen",
			short: "3 mi away · 6 communities",
		} satisfies Partial<typeof first> as object);
		expect(second?.name).toBe("Suwanee");
		expect(first?.cards[0]?.id).toBe("area-city:alpharetta-ga");
	});

	it("a city with a place they liked before a nearer one, and says why", () => {
		const [first] = next(milton, {
			done: new Set([MILTON.id]),
			liked: new Set(["suwanee-1"]),
		});
		expect(first?.name).toBe("Suwanee");
		expect(first?.why).toMatch(
			/^You liked suwanee-1 here · \d+ mi from Milton$/,
		);
	});

	it("not one with fewer than three left to see", () => {
		const seen = new Set(["alpharetta-0", "alpharetta-1", "alpharetta-2"]);
		const known = { done: new Set([MILTON.id]), seen };
		expect(next(milton, known)[0]?.left).toBe("3 of 6 communities left to see");
		seen.add("alpharetta-3");
		expect(next(milton, known).map((p) => p.name)).toEqual(["Suwanee"]);
	});

	it("Greater Atlanta from anywhere else, and from a list of no one city", () => {
		for (const end of [
			{ kind: "area", id: "greater-seattle-wa" },
			{ kind: "city", id: SAVANNAH.id },
			{ kind: "found", count: 2, ids: [`area-${BELLEVUE.id}`, "x"] },
			{ kind: "list", count: 2, ids: ["x", "y"] },
		] satisfies EndOf[]) {
			const [first, ...rest] = next(end);
			expect(first?.name).toBe("Greater Atlanta");
			expect(first?.left).toBe("4 cities · 15 communities");
			expect(rest).toEqual([]);
		}
	});

	it("after a community's homes, the near ones with homes for sale", () => {
		const places = next({ kind: "community", id: "milton-0", homes: 2 });
		expect(places.map((p) => p.name)).toEqual([
			"alpharetta-5",
			"milton-1",
			"alpharetta-3",
		]);
		expect(places[0]?.left).toBe("2 homes for sale");
	});
});

describe("what the end is called", () => {
	const line = (end: EndOf) => endLine(POOL, end);

	it("names what was finished and its count", () => {
		expect(line({ kind: "city", id: MILTON.id })).toBe(
			"That’s all 5 communities in Milton",
		);
		expect(line({ kind: "area", id: "greater-atlanta-ga" })).toBe(
			"That’s all 4 cities in Greater Atlanta",
		);
		expect(line({ kind: "community", id: "milton-1", homes: 16 })).toBe(
			"That’s all 16 homes for sale in milton-1",
		);
		expect(line({ kind: "community", id: "milton-1", homes: 1 })).toBe(
			"That’s the one home for sale in milton-1",
		);
	});

	it("is said, with the rest of the page, in every language", () => {
		const said = [
			line({ kind: "city", id: MILTON.id }),
			"That’s our one community in Milton",
			line({ kind: "area", id: "greater-atlanta-ga" }),
			line({ kind: "community", id: "milton-1", homes: 16 }),
			line({ kind: "community", id: "milton-1", homes: 1 }),
			line({ kind: "found", count: 12, ids: [] }),
			line({ kind: "saved", count: 5, ids: [] }),
			line({ kind: "list", count: 3, ids: [] }),
			"Swipe to explore Greater Atlanta",
			"Swipe to explore around Clarkston",
			"You liked The Country Club Of The South here",
			"You saved 3 here",
			"2 of these here",
			"You liked it",
			"Similar prices",
			"4 mi from Milton",
			"1.3 mi away",
			"45 communities you haven’t seen",
			"3 of 6 communities left to see",
			"61 cities",
			"Keep exploring",
			"Keep exploring the feed",
		];
		for (const lang of LANGS) {
			if (lang === "en") continue;
			expect(said.filter((s) => !txKnown(s, lang))).toEqual([]);
		}
	});
});
