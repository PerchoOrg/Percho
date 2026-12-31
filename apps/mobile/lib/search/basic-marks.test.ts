import { describe, expect, it } from "vitest";
import {
	ROOM_HOMES,
	ROOM_STREET,
	pointAt,
	pointsWithRoom,
} from "./basic-marks";
import { namesThatFit } from "./map-places";

// 100 points a hundredth of a degree, both ways.
const REGION = {
	latitude: 34,
	longitude: -84,
	latitudeDelta: 0.08,
	longitudeDelta: 0.04,
};
const SIZE = { w: 400, h: 800 };
/** A place this many screen points right of and below the middle. */
const at = (path: string, right: number, below = 0) => ({
	path,
	lat: 34 - below / 10_000,
	lng: -84 + right / 10_000,
});
const paths = (of: { path: string }[]) => of.map((p) => p.path);
const drawn = (
	places: ReturnType<typeof at>[],
	films: ReturnType<typeof at>[],
	room = ROOM_STREET,
	up: string | null = null,
) => paths(pointsWithRoom(places, films, [], REGION, SIZE, room, up));

describe("pointsWithRoom", () => {
	it("draws a point clear of the filmed places, and none beside one", () => {
		expect(drawn([at("a", 20), at("b", 60)], [at("film", 0)])).toEqual(["b"]);
	});

	it("gives the room to the place that comes first", () => {
		expect(drawn([at("a", 0), at("b", 10), at("c", 30)], [])).toEqual([
			"a",
			"c",
		]);
	});

	it("draws fewer from the homes' band than at street zoom", () => {
		const places = [at("a", 0), at("b", 30), at("c", 60)];
		expect(drawn(places, [], ROOM_HOMES)).toEqual(["a", "c"]);
		expect(drawn(places, [], ROOM_STREET)).toEqual(["a", "b", "c"]);
	});

	it("keeps the one whose card is up", () => {
		expect(drawn([at("a", 0), at("b", 10)], [], ROOM_STREET, "b")).toEqual([
			"b",
		]);
	});

	it("keeps clear of a school's dot", () => {
		const school = at("school", 0);
		expect(
			paths(
				pointsWithRoom(
					[at("a", 10), at("b", 40)],
					[],
					[school],
					REGION,
					SIZE,
					ROOM_STREET,
					null,
				),
			),
		).toEqual(["b"]);
	});
});

describe("pointAt", () => {
	const tap = { latitude: 34, longitude: -84 };
	const hit = (
		points: ReturnType<typeof at>[],
		films: ReturnType<typeof at>[],
	) => pointAt(points, films, tap, REGION, SIZE)?.path;

	it("is the nearest point in reach", () => {
		expect(hit([at("a", 30), at("b", -12)], [])).toBe("b");
		expect(hit([at("a", 60)], [])).toBeUndefined();
	});

	it("leaves the tap to a film as near or nearer", () => {
		expect(hit([at("a", 15)], [at("film", -15)])).toBeUndefined();
		expect(hit([at("a", 15)], [at("film", -10)])).toBeUndefined();
		expect(hit([at("a", 15)], [at("film", -40)])).toBe("a");
	});
});

describe("a point's name", () => {
	it("is nearer under it than a photograph's, and clears what that would not", () => {
		const place = { id: "a", name: "Oak Hill", lat: 34, lng: -84 };
		// A photograph 33 points under the middle of the place.
		const under = { id: "dot", name: "", lat: 33.9967, lng: -84 };
		const side = (point: boolean) =>
			namesThatFit(
				[under, { ...place, ...(point ? { as: "point" } : {}) }],
				REGION,
				SIZE,
				{ always: 1 },
			).get("a")?.side;
		expect(side(true)).toBe("below");
		expect(side(false)).toBe("right");
	});

	it("is not kept away by a place that is not drawn", () => {
		const big = { id: "big", name: "Houston", lat: 34, lng: -84 };
		// Under the big one's name, and with no room for its own.
		const small = { id: "small", name: "Sugar Land", lat: 33.9985, lng: -84 };
		const drawnOf = (nameless: boolean) => [
			...namesThatFit(
				[big, small].map((p) => ({ ...p, as: "place" as const })),
				REGION,
				SIZE,
				{ nameless },
			).keys(),
		];
		expect(drawnOf(false)).toEqual(["big"]);
		expect(drawnOf(true)).toEqual(["small"]);
	});

	it("keeps off a school's name, which is to the right of its dot", () => {
		const place = { id: "a", name: "Smithsonia", lat: 34, lng: -84 };
		const school = {
			id: "s",
			name: "Livsey Elem.",
			lat: 33.9988,
			lng: -84.005,
		};
		const written = (beside: boolean) =>
			namesThatFit(
				[
					{ ...school, ...(beside ? { as: "school" } : { name: "" }) },
					{ ...place, as: "point" },
				],
				REGION,
				SIZE,
				{ always: 1 },
			).has("a");
		expect(written(true)).toBe(false);
		expect(written(false)).toBe(true);
	});
});
