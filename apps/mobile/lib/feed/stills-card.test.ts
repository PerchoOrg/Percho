/** A place with no film, off the wire and onto its card (phase1554). */
import { describe, expect, it, vi } from "vitest";

vi.mock("expo-router", () => ({ router: { push: vi.fn() } }));
vi.mock("../../state/auth", () => ({ useAuthStore: vi.fn() }));
vi.mock("../../state/tour-cards", () => ({ useTourCardsStore: vi.fn() }));
vi.mock("../haptics", () => ({ haptics: {} }));
vi.mock("../lang/alert", () => ({ Alert: {} }));
vi.mock("../search/empty-actions", () => ({}));
import { cardTour } from "../place/tour-ask";
import { cityFilmCard } from "./city-film-card";
import { metroAreaCard } from "./metro-area";
import { parsePoolResponse } from "./pool-dto";

const stills = ["https://p/1.jpg", "https://p/2.jpg"];
const unit = {
	state: "FL",
	centroid: { lat: 26, lng: -80 },
	communityCount: 0,
	sampleCommunityNames: [],
	stats: {},
	stills,
};
const community = {
	id: "c1",
	slug: "hamilton",
	name: "Hamilton",
	city: "Dacula",
	state: "GA",
	heroUrl: stills[0],
	stills,
};
const { pool } = parsePoolResponse({
	pool: {
		listings: [],
		communities: [community, { ...community, id: "c2", videoUrl: "film" }],
		geoUnits: [
			{
				...unit,
				id: "city:miami-fl",
				level: "city",
				name: "Miami",
				citySlug: "miami-fl",
				basicCommunities: 3,
			},
		],
		areas: [
			{
				...unit,
				id: "area:south-florida-fl",
				level: "area",
				name: "South Florida",
				areaSlug: "south-florida-fl",
			},
		],
	},
});
const [photographed, filmed] = pool.communities;
const [city] = pool.geoUnits;
const [area] = pool.areas ?? [];

describe("a card of photographs", () => {
	it("has them where there is no film, and never beside one", () => {
		expect(photographed?.stills).toEqual(stills);
		expect(filmed?.stills).toBeUndefined();
		expect(city).toMatchObject({ stills, basicCommunities: 3 });
		expect(area?.stills).toEqual(stills);
	});

	it("wears a film's face for a city and a metro area", () => {
		for (const u of [city, area]) {
			const card = u && cityFilmCard(metroAreaCard(u));
			expect(card).toMatchObject({ stills });
			expect(card).not.toHaveProperty("videoUrl");
		}
	});

	it("says what a tour is asked for of", () => {
		expect(cardTour(photographed)).toEqual({
			path: "/community/hamilton",
			name: "Hamilton",
			query: "Hamilton",
			communityId: "c1",
		});
		expect(city && cardTour(metroAreaCard(city))).toEqual({
			path: "/city/miami-fl",
			name: "Miami",
			query: "Miami FL",
		});
		expect(area && cardTour(metroAreaCard(area))).toEqual({
			path: "/area/south-florida-fl",
			name: "South Florida",
			query: "South Florida metro area",
		});
	});

	it("offers nothing on a card with a film", () => {
		expect(cardTour(filmed)).toBeNull();
		expect(cardTour(undefined)).toBeNull();
	});
});
