import { describe, expect, it } from "vitest";
import type { FeedCardV3 } from "./card-types";
import { readAheadUrls } from "./read-ahead";

const community = (slug: string, id: string, film = true) =>
	({
		kind: "community",
		slug,
		id,
		...(film ? { videoUrl: "https://v/x" } : {}),
	}) as unknown as FeedCardV3;
const city = (citySlug: string) =>
	({
		kind: "area",
		slug: citySlug,
		unit: { citySlug },
	}) as unknown as FeedCardV3;

describe("readAheadUrls", () => {
	it("reads the front card's and the next card's Explore pages, and the next card's after-film page", () => {
		const urls = readAheadUrls(
			community("millcroft", "c1"),
			community("great-sky", "c2"),
		);
		expect(urls).toHaveLength(3);
		expect(urls[0]).toMatch(/\/api\/mobile\/community\/millcroft$/);
		expect(urls[1]).toMatch(/\/api\/mobile\/community\/great-sky$/);
		expect(urls[2]).toMatch(/\/api\/mobile\/community\/c2\/around\?film=1$/);
	});

	it("reads a city card's page by its city, and nothing for a card without a page", () => {
		const urls = readAheadUrls(city("suwanee-ga"), {
			kind: "tradeoff",
		} as unknown as FeedCardV3);
		expect(urls).toHaveLength(1);
		expect(urls[0]).toMatch(/\/api\/mobile\/city\/suwanee-ga$/);
		expect(readAheadUrls(undefined, community("x", "c3", false))).toHaveLength(
			1,
		);
	});

	it("reads no after-film page for a city of photographs", () => {
		const basic = {
			kind: "area",
			unit: { citySlug: "ellenwood-ga", stills: ["1.jpg"] },
		} as unknown as FeedCardV3;
		expect(readAheadUrls(undefined, basic)).toHaveLength(1);
	});
});
