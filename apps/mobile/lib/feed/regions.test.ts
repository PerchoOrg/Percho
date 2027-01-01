import { readFileSync } from "node:fs";
import { join } from "node:path";
import { regionOf } from "@percho/shared/regions";
import { describe, expect, it } from "vitest";
import { areaFeatures, communityFeatures } from "./place-score";
import { parsePoolResponse } from "./pool-dto";

const pool = parsePoolResponse(
	JSON.parse(
		readFileSync(join(__dirname, "fixtures/live-pool-2026-12-07.json"), "utf8"),
	),
).pool;

const place = (slug: string) => {
	const c = pool.communities.find((x) => x.slug === slug);
	if (!c) throw new Error(`no ${slug}`);
	return regionOf(communityFeatures(c));
};
const city = (name: string) => {
	const u = pool.geoUnits.find((x) => x.name === name);
	if (!u) throw new Error(`no ${name}`);
	return regionOf(areaFeatures(u));
};

describe("regionOf — the part of Atlanta a place is in", () => {
	it("goes by the highway on a neighbourhood's card", () => {
		// GA-400: north — Johns Creek and Cumming with it, east of due north.
		expect(place("white-columns")).toBe("north");
		expect(place("medlock-bridge")).toBe("north");
		expect(place("windermere")).toBe("north");
		// I-85, I-985 and GA-316: northeast.
		expect(place("rivermoore-park")).toBe("northeast");
		expect(place("hillbrooke")).toBe("north");
		// I-575 and I-75: northwest, though Canton is due north on the map.
		expect(place("great-sky")).toBe("northwest");
		expect(place("the-view-at-shiloh-ridge")).toBe("northwest");
	});

	it("goes by the bearing from downtown where no highway says", () => {
		// A city's film names no highway.
		expect(city("Alpharetta")).toBe("north");
		expect(city("Cumming")).toBe("north");
		expect(city("Johns Creek")).toBe("north");
		expect(city("Suwanee")).toBe("northeast");
		expect(city("Buford")).toBe("northeast");
		const at = (lat: number, lng: number) => regionOf({ point: { lat, lng } });
		expect(at(33.76, -84.37)).toBe("intown");
		expect(at(33.45, -84.45)).toBe("south");
		expect(at(33.75, -84.75)).toBe("west");
		expect(at(33.77, -84.0)).toBe("east");
	});

	it("takes the highway's word only north of downtown", () => {
		// Sable Chase, South Fulton: its drive is to I-85, at the airport.
		expect(
			regionOf({ point: { lat: 33.599, lng: -84.503 }, corridor: "I-85" }),
		).toBe("south");
		expect(
			regionOf({ point: { lat: 34.0, lng: -84.05 }, corridor: "I-85" }),
		).toBe("northeast");
	});

	it("is nothing for a place that is not Atlanta, or that has no point and no highway", () => {
		expect(place("fripp-island")).toBeUndefined();
		expect(regionOf({})).toBeUndefined();
	});

	it("puts every filmed neighbourhood but the island in the north, northeast or northwest", () => {
		const count: Record<string, number> = {};
		for (const c of pool.communities) {
			const r = regionOf(communityFeatures(c)) ?? "none";
			count[r] = (count[r] ?? 0) + 1;
		}
		expect(count).toEqual({ north: 30, northeast: 23, northwest: 5, none: 1 });
	});
});
