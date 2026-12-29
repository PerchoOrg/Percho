import { describe, expect, it } from "vitest";
import type { CommunityCardV3, FeedCardV3 } from "../feed/card-types";
import type { FeedPool } from "../feed/generate-feed";
import { listCards, placeOfPath } from "./list-cards";

const community = (id: string): CommunityCardV3 => ({
	kind: "community",
	id,
	slug: `${id}-slug`,
	name: id,
	city: "Suwanee",
	state: "GA",
	heroUrl: `hero-${id}`,
	videoUrl: `film-${id}`,
});

const POOL: FeedPool = {
	communities: [community("a"), community("b")],
	listings: [],
	geoUnits: [
		{
			id: "city:suwanee-ga",
			level: "city",
			name: "Suwanee",
			state: "GA",
			centroid: { lat: 34, lng: -84 },
			communityCount: 3,
			sampleCommunityNames: [],
			stats: {},
			citySlug: "suwanee-ga",
			videoUrl: "film-suwanee",
		},
		// No film: no page, and no card to open.
		{
			id: "city:newnan-ga",
			level: "city",
			name: "Newnan",
			state: "GA",
			centroid: { lat: 33, lng: -84 },
			communityCount: 3,
			sampleCommunityNames: [],
			stats: {},
		},
	],
};
const A = POOL.communities[0] as FeedCardV3;
const ids = (l: { cards: readonly FeedCardV3[] }) => l.cards.map((c) => c.id);

describe("placeOfPath", () => {
	it("reads a place's page and nothing else", () => {
		expect(placeOfPath("/city/bothell-wa")).toEqual({
			kind: "city",
			slug: "bothell-wa",
		});
		expect(placeOfPath("/community/windward")).toEqual({
			kind: "community",
			slug: "windward",
		});
		expect(placeOfPath("/listing/123")).toBeNull();
		expect(placeOfPath("/community/windward/review")).toBeNull();
	});
});

describe("listCards", () => {
	it("deals the list in its order, a city's card among them, from the one tapped", () => {
		const list = listCards(
			POOL,
			[
				"/city/suwanee-ga",
				"/listing/9",
				"/community/a-slug",
				"/community/b-slug",
			],
			"/community/a-slug",
			A,
		);
		expect(ids(list)).toEqual(["area-city:suwanee-ga", "a", "b"]);
		expect(list.start).toBe(1);
	});

	it("leaves out a place with no card", () => {
		const list = listCards(
			POOL,
			["/city/newnan-ga", "/community/gone", "/community/a-slug"],
			"/community/a-slug",
			A,
		);
		expect(ids(list)).toEqual(["a"]);
		expect(list.start).toBe(0);
	});

	it("holds a tapped place the pool does not: its film went on show since", () => {
		const fresh = community("new");
		const list = listCards(
			POOL,
			["/community/new-slug", "/community/b-slug"],
			"/community/new-slug",
			fresh,
		);
		expect(ids(list)).toEqual(["new", "b"]);
		expect(list.start).toBe(0);
	});

	it("knows a community by its id too, as a Recent tile names it", () => {
		const list = listCards(
			POOL,
			["/community/a", "/community/b"],
			"/community/a",
			A,
		);
		expect(ids(list)).toEqual(["a", "b"]);
	});

	it("opens a place its list does not name alone", () => {
		expect(ids(listCards(POOL, [], "/community/a-slug", A))).toEqual(["a"]);
	});
});
