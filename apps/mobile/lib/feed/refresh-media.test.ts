import { describe, expect, it } from "vitest";
import type { AreaCardV3, CommunityCardV3, FeedCardV3 } from "./card-types";
import { EMPTY_POOL, type FeedPool } from "./generate-feed";
import type { GeoUnit } from "./geo-unit";
import { refreshDeckMedia } from "./refresh-media";

const community = (id: string, videoUrl: string): CommunityCardV3 =>
	({
		kind: "community",
		id,
		slug: id,
		name: id,
		city: "Decatur",
		state: "GA",
		heroUrl: `https://example.com/${id}.jpg`,
		videoUrl,
	}) as CommunityCardV3;

const unit = (id: string, videoUrl: string): GeoUnit =>
	({
		id,
		level: "city",
		name: id,
		state: "GA",
		centroid: { lat: 33.7, lng: -84.3 },
		heroUrl: `https://example.com/${id}.jpg`,
		videoUrl,
		communityCount: 1,
		sampleCommunityNames: [],
		stats: {},
	}) as GeoUnit;

const pool = (over: Partial<FeedPool>): FeedPool => ({
	...EMPTY_POOL,
	...over,
});

describe("refreshDeckMedia", () => {
	it("gives a card whose film was re-cut the fresh row, in its place", () => {
		const a = community("a", "old-a");
		const b = community("b", "b");
		const fresh = community("a", "new-a");
		const out = refreshDeckMedia([a, b], pool({ communities: [fresh, b] }));
		expect(out.map((c) => c.id)).toEqual(["a", "b"]);
		expect(out[0]).toBe(fresh);
		expect(out[1]).toBe(b);
	});

	it("comes back by identity when no film changed", () => {
		const deck: FeedCardV3[] = [community("a", "a"), community("b", "b")];
		const fresh = pool({
			communities: [community("a", "a"), community("b", "b")],
		});
		expect(refreshDeckMedia(deck, fresh)).toBe(deck);
	});

	it("leaves a basic card to its own photograph until there is a film", () => {
		const { videoUrl: _none, ...row } = unit("city:x", "");
		const card: AreaCardV3 = {
			kind: "area",
			id: "area-city:x",
			unit: { ...row, heroUrl: "lake.jpg", stills: ["lake.jpg"] },
		};
		expect(refreshDeckMedia([card], pool({ geoUnits: [row] }))[0]).toBe(card);
		const filmed = unit("city:x", "film");
		expect(refreshDeckMedia([card], pool({ geoUnits: [filmed] }))[0]).toEqual({
			...card,
			unit: filmed,
		});
	});

	it("refreshes a city's film on its area card", () => {
		const card: AreaCardV3 = {
			kind: "area",
			id: "area-city:x",
			unit: unit("city:x", "old"),
		};
		const freshUnit = unit("city:x", "new");
		const out = refreshDeckMedia([card], pool({ geoUnits: [freshUnit] }));
		expect((out[0] as AreaCardV3).unit).toBe(freshUnit);
		expect(out[0]?.id).toBe("area-city:x");
	});

	it("leaves a card the fresh page lacks as it is", () => {
		const deck: FeedCardV3[] = [community("gone", "x")];
		expect(refreshDeckMedia(deck, EMPTY_POOL)).toBe(deck);
	});
});
