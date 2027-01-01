import { describe, expect, it } from "vitest";
import type { FeedCardV3 } from "./card-types";
import { cardPoster, cardStills } from "./first-poster";

/** Only the fields `cardPoster` reads; the rest of each card is irrelevant here. */
const card = (c: unknown) => c as FeedCardV3;

describe("cardPoster", () => {
	it("is the hero of a community or listing card", () => {
		expect(
			cardPoster(card({ kind: "community", heroUrl: "https://x/c.jpg" })),
		).toBe("https://x/c.jpg");
		expect(
			cardPoster(card({ kind: "listing", heroUrl: "https://x/l.jpg" })),
		).toBe("https://x/l.jpg");
	});

	it("is a filmed community's opening frame, not its cover", () => {
		expect(
			cardPoster(
				card({
					kind: "community",
					heroUrl: "https://x/cover.jpg",
					posterUrl: "https://x/frame0.jpg",
				}),
			),
		).toBe("https://x/frame0.jpg");
	});

	it("is the unit's hero on an area card", () => {
		expect(
			cardPoster(card({ kind: "area", unit: { heroUrl: "https://x/a.jpg" } })),
		).toBe("https://x/a.jpg");
	});

	it("is undefined when there is no picture to wait for", () => {
		expect(cardPoster(card({ kind: "area", unit: {} }))).toBeUndefined();
		// A city film card is built with an empty hero when the unit has none.
		expect(
			cardPoster(card({ kind: "community", heroUrl: "" })),
		).toBeUndefined();
		expect(cardPoster(card({ kind: "tradeoff" }))).toBeUndefined();
	});
});

describe("cardStills", () => {
	const photos = [1, 2, 3, 4, 5, 6].map((n) => ({
		url: `https://x/${n}.jpg`,
		w: 3,
		h: 2,
	}));

	it("is the first photos of a home dealt as its strip", () => {
		expect(
			cardStills(card({ kind: "listing", heroUrl: "https://x/l.jpg", photos })),
		).toEqual([
			"https://x/1.jpg",
			"https://x/2.jpg",
			"https://x/3.jpg",
			"https://x/4.jpg",
		]);
	});

	it("is the poster of any other card", () => {
		expect(
			cardStills(
				card({
					kind: "listing",
					heroUrl: "https://x/l.jpg",
					photos: photos.slice(0, 1),
				}),
			),
		).toEqual(["https://x/l.jpg"]);
		expect(
			cardStills(card({ kind: "community", heroUrl: "https://x/c.jpg" })),
		).toEqual(["https://x/c.jpg"]);
		expect(cardStills(card({ kind: "tradeoff" }))).toEqual([]);
	});
});
