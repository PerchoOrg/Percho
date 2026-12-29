import { describe, expect, it } from "vitest";
import { PAGE_IN_CARD, cardPlace } from "./card-page";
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

const filmed = city({
	citySlug: "suwanee-ga",
	videoUrl: "https://v/x.m3u8",
	centroid: { lat: 34.05, lng: -84.07 },
});

describe("PAGE_IN_CARD", () => {
	// Owner, 2026-12-29: 「把拉出的那个新版本放到一边 展示统一都是单独页面」.
	it("is off: the in-card page is set aside", () => {
		expect(PAGE_IN_CARD).toBe(false);
	});

	it("off, no card has a page inside it", () => {
		const cards = [
			community,
			filmed,
			city({ citySlug: "suwanee-ga" }),
			{ kind: "listing", id: "x" } as unknown as FeedCardV3,
			{ kind: "tradeoff", id: "x" } as unknown as FeedCardV3,
			undefined,
		];
		for (const card of cards) {
			expect(cardPlace(card, false)).toBeNull();
			// And as the app reads it, with no flag given.
			expect(cardPlace(card)).toBeNull();
		}
	});
});

describe("cardPlace, with the page in the card", () => {
	const cardPlaceOn = (card: FeedCardV3 | undefined) => cardPlace(card, true);
	it("is a community, and a city with a film", () => {
		expect(cardPlaceOn(community)).toEqual({
			kind: "community",
			slug: "windward",
			name: "Windward",
		});
		expect(cardPlaceOn(filmed)).toEqual({
			kind: "city",
			slug: "suwanee-ga",
			name: "Suwanee",
		});
	});

	it("is nothing for a city without a film or a page, a home, a question", () => {
		expect(cardPlaceOn(city({ citySlug: "suwanee-ga" }))).toBeNull();
		expect(cardPlaceOn(city({ videoUrl: "https://v/x.m3u8" }))).toBeNull();
		for (const kind of ["listing", "tradeoff"]) {
			expect(
				cardPlaceOn({ kind, id: "x" } as unknown as FeedCardV3),
			).toBeNull();
		}
		expect(cardPlaceOn(undefined)).toBeNull();
	});
});
