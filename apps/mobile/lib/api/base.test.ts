import { describe, expect, it } from "vitest";
import { useLangStore } from "../../state/lang";
import { LISTINGS_IN_APP } from "../listings-in-app";
import {
	areaDetailUrl,
	cityAroundUrl,
	cityDetailUrl,
	communityAroundUrl,
	communityDetailUrl,
	coverCardUrl,
	coverMarkUrl,
	coverThirdUrl,
	coverWideUrl,
	feedPoolUrl,
	filmUrl,
	mapUrl,
	searchUrl,
} from "./base";

describe("coverCardUrl", () => {
	it("sends a community-covers original through the resize route", () => {
		expect(
			coverCardUrl(
				"https://x.supabase.co/storage/v1/object/public/community-covers/a-1/b.jpg",
			),
		).toMatch(/\/api\/photo\/cover\/a-1\/b\.jpg$/);
	});
	it("asks for the size of the place it is drawn in", () => {
		const u =
			"https://x.supabase.co/storage/v1/object/public/community-covers/a-1/b.jpg";
		expect(coverWideUrl(u)).toMatch(/\/api\/photo\/coverWide\/a-1\/b\.jpg$/);
		expect(coverThirdUrl(u)).toMatch(/\/api\/photo\/coverThird\/a-1\/b\.jpg$/);
		// Cut already: it stays as it is.
		expect(coverWideUrl(coverCardUrl(u))).toBe(coverCardUrl(u));
	});
	it("has a mark on the map beside the cover", () => {
		expect(
			coverMarkUrl(
				"https://x.supabase.co/storage/v1/object/public/community-covers/a-1/b.jpg",
			),
		).toBe(
			"https://x.supabase.co/storage/v1/object/public/community-covers/marks/a-1/b.jpg",
		);
		expect(coverMarkUrl("https://v.net/a/thumb.jpg")).toBe(
			"https://v.net/a/thumb.jpg",
		);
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

	it("asks for the homes without the places only when told to", () => {
		const places = (p?: { places: boolean }) =>
			new URL(
				feedPoolUrl({ stage: 4, offset: 0, limit: 12, ...p }),
			).searchParams.get("places");
		expect(places({ places: false })).toBe("0");
		expect(places()).toBeNull();
	});

	it("asks for the pool without what is drawn over each film", () => {
		const url = feedPoolUrl({ stage: 4, offset: 0, limit: 12 });
		expect(new URL(url).searchParams.get("words")).toBe("0");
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

describe("the buyer's language on what is drawn in it", () => {
	const urls = () => [
		communityDetailUrl("millcroft"),
		communityAroundUrl("millcroft"),
		cityDetailUrl("suwanee-ga"),
		cityAroundUrl("suwanee-ga"),
		areaDetailUrl("greater-atlanta-ga"),
		filmUrl("a976813a113f0233156c57d503fbfe25"),
	];

	it("is not on it in English: the address is as it was", () => {
		for (const url of urls())
			expect(new URL(url).searchParams.has("lang")).toBe(false);
	});

	it("is on every page and film, and never on the pool", () => {
		useLangStore.setState({ lang: "es" });
		try {
			for (const url of urls())
				expect(new URL(url).searchParams.get("lang")).toBe("es");
			expect(new URL(communityAroundUrl("x")).searchParams.get("film")).toBe(
				"1",
			);
			expect(feedPoolUrl({ stage: 4, offset: 0, limit: 12 })).not.toContain(
				"lang",
			);
		} finally {
			useLangStore.setState({ lang: "en" });
		}
	});
});
