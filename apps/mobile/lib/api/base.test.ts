import { describe, expect, it } from "vitest";
import { LISTINGS_IN_APP } from "../listings-in-app";
import { coverCardUrl, feedPoolUrl, mapUrl, searchUrl } from "./base";

describe("coverCardUrl", () => {
	it("sends a community-covers original through the resize route", () => {
		expect(
			coverCardUrl(
				"https://x.supabase.co/storage/v1/object/public/community-covers/a-1/b.jpg",
			),
		).toMatch(/\/api\/photo\/cover\/a-1\/b\.jpg$/);
	});
	it("leaves any other picture as it is", () => {
		const u =
			"https://x.supabase.co/storage/v1/object/public/listing-photos/a.jpg";
		expect(coverCardUrl(u)).toBe(u);
	});
});

/**
 * The communities-only build asks the server for no listings at all — the
 * server-side half of `lib/listings-in-app.ts`. Hiding listing cards on the
 * phone alone would still download listing rows and listing photos (the
 * trade-off doors were built from them).
 */
describe("the listings flag on listing-bearing requests", () => {
	const flag = (url: string) => new URL(url).searchParams.get("listings");
	const expected = LISTINGS_IN_APP ? null : "0";

	it("rides on the feed pool request", () => {
		expect(flag(feedPoolUrl({ stage: 4, offset: 0, limit: 12 }))).toBe(
			expected,
		);
	});

	it("rides on a pool narrowed to one place too", () => {
		const url = feedPoolUrl({
			stage: 4,
			offset: 0,
			limit: 12,
			focus: { kind: "city", id: "city:suwanee-ga" },
		});
		expect(new URL(url).searchParams.get("city")).toBe("city:suwanee-ga");
		expect(flag(url)).toBe(expected);
	});

	it("names a neighbourhood by slug, and no place by default", () => {
		const params = (focus?: { kind: "city" | "community"; id: string }) =>
			new URL(
				feedPoolUrl({
					stage: 4,
					offset: 0,
					limit: 12,
					...(focus ? { focus } : {}),
				}),
			).searchParams;
		expect(
			params({ kind: "community", id: "edinburgh" }).get("community"),
		).toBe("edinburgh");
		expect(params().has("city")).toBe(false);
		expect(params().has("community")).toBe(false);
	});

	it("leaves the buyer's cities and likes off a filmed-places-only pool", () => {
		const params = (listings: boolean) =>
			new URL(
				feedPoolUrl({
					stage: 4,
					offset: 0,
					limit: 12,
					cities: ["alpharetta-ga"],
					likedCommunityIds: ["white-columns"],
					videosOnly: true,
					listings,
				}),
			).searchParams;
		expect(params(false).has("cities")).toBe(false);
		expect(params(false).has("likedCommunityIds")).toBe(false);
		// With homes the server gates them by the buyer's places.
		expect(params(true).get("cities")).toBe("alpharetta-ga");
		expect(params(true).get("likedCommunityIds")).toBe("white-columns");
	});

	it("rides on text search, after the encoded query", () => {
		const url = searchUrl("oak & pine");
		expect(new URL(url).searchParams.get("q")).toBe("oak & pine");
		expect(flag(url)).toBe(expected);
	});

	it("rides on the map viewport request", () => {
		expect(
			flag(
				mapUrl({ minLat: 33.6, maxLat: 34.1, minLng: -84.6, maxLng: -84.1 }),
			),
		).toBe(expected);
	});
});
