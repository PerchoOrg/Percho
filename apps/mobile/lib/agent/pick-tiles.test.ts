import { describe, expect, it } from "vitest";
import type { CommunityCardV3 } from "../feed/card-types";
import type { GeoUnit } from "../feed/geo-unit";
import { pickTiles } from "./pick-tiles";

const windward: CommunityCardV3 = {
	kind: "community",
	id: "w",
	slug: "windward-alpharetta-ga",
	name: "Windward",
	city: "Alpharetta",
	state: "GA",
	heroUrl: "https://x/w.jpg",
	videoUrl: "https://x/w.m3u8",
	lat: 34.09,
	lng: -84.24,
	homesForSale: 12,
	glance: {
		place: { lead: "Alpharetta" },
		cells: [{ value: "$1M", label: "median asking price" }],
		named: [
			{ value: "$690K–$1.9M", label: "home price range" },
			{ value: "A+", label: "schools" },
		],
	},
};
const suwanee: GeoUnit = {
	id: "city:suwanee-ga",
	level: "city",
	name: "Suwanee",
	state: "GA",
	citySlug: "suwanee-ga",
	centroid: { lat: 34.05, lng: -84.07 },
	heroUrl: "https://x/s.jpg",
	videoUrl: "https://x/s.m3u8",
	glance: {
		place: { lead: "Suwanee" },
		cells: [
			{ value: "$620K", label: "median price" },
			{ value: "86K", label: "people" },
		],
	},
	communityCount: 9,
	sampleCommunityNames: [],
	stats: {},
};

describe("pickTiles", () => {
	it("is a community as the server's tile had it", () => {
		expect(pickTiles({ geoUnits: [], communities: [windward] })).toEqual([
			{
				kind: "community",
				id: "w",
				slug: "windward-alpharetta-ga",
				name: "Windward",
				place: "Alpharetta, GA",
				cover: "https://x/w.jpg",
				price: "$690K–$1.9M",
				facts: ["A+ schools"],
				homes: 12,
				homesAll: 12,
				at: { lat: 34.09, lng: -84.24 },
			},
		]);
	});

	it("is a city with its own film, and no point on the map", () => {
		expect(pickTiles({ geoUnits: [suwanee], communities: [] })).toEqual([
			{
				kind: "city",
				id: "city:suwanee-ga",
				slug: "suwanee-ga",
				name: "Suwanee",
				place: "Suwanee, GA",
				cover: "https://x/s.jpg",
				price: "$620K",
				facts: ["86K people"],
				homes: 0,
				homesAll: 0,
				at: null,
			},
		]);
	});

	it("leaves out a city with no film, and a unit that is no city", () => {
		const { videoUrl, ...unfilmed } = suwanee;
		const { citySlug, ...county } = suwanee;
		expect(
			pickTiles({ geoUnits: [unfilmed, county], communities: [] }),
		).toEqual([]);
	});
});
