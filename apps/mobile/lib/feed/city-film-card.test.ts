import { describe, expect, it } from "vitest";
import type { AreaCardV3 } from "./card-types";
import { aroundRouteParams, cityFilmCard } from "./city-film-card";

const area = (over: Partial<AreaCardV3["unit"]> = {}): AreaCardV3 => ({
	kind: "area",
	id: "area-city:suwanee-ga",
	unit: {
		id: "city:suwanee-ga",
		level: "city",
		name: "Suwanee",
		state: "GA",
		centroid: { lat: 34.05, lng: -84.07 },
		communityCount: 126,
		sampleCommunityNames: [],
		stats: {},
		...over,
	},
});

describe("cityFilmCard", () => {
	it("is null for a city without a film — AreaFace still draws that one", () => {
		expect(cityFilmCard(area())).toBeNull();
	});

	it("keeps the deck card's id, so a save and a swipe stay the city's", () => {
		const card = cityFilmCard(
			area({
				videoUrl: "https://videodelivery.net/abc/manifest/video.m3u8",
				heroUrl: "https://videodelivery.net/abc/thumbnails/thumbnail.jpg",
				citySlug: "suwanee-ga",
			}),
		);
		expect(card).toMatchObject({
			id: "area-city:suwanee-ga",
			slug: "suwanee-ga",
			name: "Suwanee",
			videoUrl: "https://videodelivery.net/abc/manifest/video.m3u8",
			heroUrl: "https://videodelivery.net/abc/thumbnails/thumbnail.jpg",
		});
	});

	it("hands the film's chapters to the card's bar", () => {
		const card = cityFilmCard(
			area({
				videoUrl: "https://v/x.m3u8",
				tourChapters: [
					{ name: "Overview", endFraction: 0.2 },
					{ name: "Schools", endFraction: 1 },
				],
			}),
		);
		expect(card?.tourChapters?.map((c) => c.name)).toEqual([
			"Overview",
			"Schools",
		]);
	});

	it("draws a plain bar when the film's structure did not come down with it", () => {
		const card = cityFilmCard(area({ videoUrl: "https://v/x.m3u8" }));
		expect(card && "tourSegments" in card).toBe(false);
	});

	it("carries a photograph's label and whose it is (phase1554)", () => {
		const card = cityFilmCard(
			area({
				stills: ["https://x.test/cover.jpg"],
				tourSegments: [{ name: "Town Green", endFraction: 1 }],
				frameCredits: [{ from: 0, to: 1, text: "Photo: Ann" }],
			}),
		);
		expect(card?.tourSegments).toEqual([
			{ name: "Town Green", endFraction: 1 },
		]);
		expect(card?.frameCredits?.[0]?.text).toBe("Photo: Ann");
	});
});

describe("aroundRouteParams", () => {
	it("opens a city film's map by the city's slug, in city scope", () => {
		expect(
			aroundRouteParams(
				area({ videoUrl: "https://v/x.m3u8", citySlug: "suwanee-ga" }),
			),
		).toEqual({ slug: "suwanee-ga", scope: "city" });
	});

	it("opens a community's by its id", () => {
		expect(
			aroundRouteParams({
				kind: "community",
				id: "c-1",
				slug: "avensong",
				name: "Avensong",
				city: "Milton",
				state: "GA",
				heroUrl: "",
			}),
		).toEqual({ slug: "c-1" });
	});

	it("is null for a city without a film, and for no card", () => {
		expect(aroundRouteParams(area())).toBeNull();
		expect(aroundRouteParams(undefined)).toBeNull();
	});
});
