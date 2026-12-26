import { describe, expect, it } from "vitest";
import { cardPlace } from "./card-page";
import type { FeedCardV3 } from "./card-types";

const city = (unit: object) =>
	({
		kind: "area",
		id: "area-city:suwanee-ga",
		unit: {
			id: "city:suwanee-ga",
			level: "city",
			name: "Suwanee",
			state: "GA",
			...unit,
		},
	}) as unknown as FeedCardV3;
const community = {
	kind: "community",
	id: "c1",
	slug: "windward",
	name: "Windward",
} as unknown as FeedCardV3;

describe("cardPlace", () => {
	it("is a community, and a city with a film", () => {
		expect(cardPlace(community)).toEqual({
			kind: "community",
			slug: "windward",
			name: "Windward",
		});
		expect(
			cardPlace(
				city({
					citySlug: "suwanee-ga",
					videoUrl: "https://v/x.m3u8",
					centroid: { lat: 34.05, lng: -84.07 },
				}),
			),
		).toEqual({ kind: "city", slug: "suwanee-ga", name: "Suwanee" });
	});

	it("is nothing for a city without a film or a page, a home, a question", () => {
		expect(cardPlace(city({ citySlug: "suwanee-ga" }))).toBeNull();
		expect(cardPlace(city({ videoUrl: "https://v/x.m3u8" }))).toBeNull();
		for (const kind of ["listing", "tradeoff"]) {
			expect(cardPlace({ kind, id: "x" } as unknown as FeedCardV3)).toBeNull();
		}
		expect(cardPlace(undefined)).toBeNull();
	});
});
