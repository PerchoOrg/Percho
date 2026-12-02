import {
	type TourSegment,
	bucketLabel,
	buildTourChapters,
	buildTourGroups,
	tourGroupProgress,
} from "@percho/shared/tour-buckets";
import { describe, expect, it } from "vitest";

/** A film's places, as the wire sends them. */
function seg(name: string, endFraction: number, bucket?: string): TourSegment {
	return { name, endFraction, ...(bucket ? { bucket } : {}) };
}

describe("bucketLabel", () => {
	it("names the buckets the page charts", () => {
		expect(bucketLabel("dining")).toBe("Food");
		expect(bucketLabel("schools")).toBe("Schools");
	});

	it("refuses the two the page will not name", () => {
		expect(bucketLabel("other")).toBeNull();
		expect(bucketLabel("asian_community")).toBeNull();
	});

	it("refuses a bucket it has never seen", () => {
		expect(bucketLabel("speakeasies")).toBeNull();
	});
});

describe("buildTourGroups", () => {
	it("groups a real tour by category, in film order", () => {
		// Peachtree Corners' live tour, 2026-09-05.
		const segments = [
			seg("Norcross High School", 0.11, "schools"),
			seg("Wesleyan School", 0.22, "schools"),
			seg("The Forum", 0.33, "shopping"),
			seg("Town Center", 0.44, "shopping"),
			seg("Trader Joe's", 0.55, "shopping"),
			seg("Jones Bridge Park", 0.66, "outdoor"),
			seg("Pinckneyville Park", 0.77, "outdoor"),
			seg("High Country Outfitters", 0.88, "daily_errands"),
			seg("Corners Connector Trail", 1, "waterfront"),
		];
		const { groups, keyByIndex } = buildTourGroups(segments);

		expect(groups.map((g) => [g.label, g.count])).toEqual([
			["Schools", 2],
			["Shopping", 3],
			["Parks", 2],
			["Errands", 1],
			["Water", 1],
		]);
		expect(groups.map((g) => g.firstSegmentIndex)).toEqual([0, 2, 5, 7, 8]);
		expect(keyByIndex).toHaveLength(segments.length);
		expect(keyByIndex[4]).toBe("shopping");
	});

	it("keeps one group when a category is revisited later in the film", () => {
		// Aberdeen's tour interleaves; a chip must not appear twice.
		const { groups, keyByIndex } = buildTourGroups([
			seg("Clubhouse", 0.25, "amenities"),
			seg("Sharon Elementary", 0.5, "schools"),
			seg("Pool", 0.75, "amenities"),
			seg("Riverwatch Middle", 1, "schools"),
		]);
		expect(groups.map((g) => [g.label, g.count, g.firstSegmentIndex])).toEqual([
			["Amenities", 2, 0],
			["Schools", 2, 1],
		]);
		expect(keyByIndex).toEqual([
			"amenities",
			"schools",
			"amenities",
			"schools",
		]);
	});

	it("folds unnamed buckets into More rather than printing them", () => {
		const { groups, keyByIndex } = buildTourGroups([
			seg("Park", 0.5, "outdoor"),
			seg("Somewhere", 0.75, "other"),
			seg("Unjoined place", 1),
		]);
		expect(groups.map((g) => [g.label, g.count])).toEqual([
			["Parks", 1],
			["More", 2],
		]);
		expect(keyByIndex).toEqual(["outdoor", "more", "more"]);
	});

	it("draws no strip when nothing can be categorised", () => {
		// Every chip would read "More" — chrome that says nothing.
		expect(buildTourGroups([seg("A", 0.5), seg("B", 1)]).groups).toEqual([]);
		expect(
			buildTourGroups([seg("A", 0.5, "other"), seg("B", 1, "other")]).groups,
		).toEqual([]);
	});

	it("draws no strip for a film with no places", () => {
		expect(buildTourGroups([])).toEqual({ groups: [], keyByIndex: [] });
	});
});

describe("buildTourChapters", () => {
	it("joins consecutive shots of a chapter into one stretch, in film order", () => {
		expect(
			buildTourChapters([
				seg("", 0.1, "overview"),
				seg("Shakerag Elementary", 0.2, "schools"),
				seg("Northview High", 0.3, "schools"),
				seg("", 0.6, "homes"),
				seg("", 1, "commute"),
			]),
		).toEqual([
			{ key: "overview", label: "Overview", endFraction: 0.1 },
			{ key: "schools", label: "Schools", endFraction: 0.3 },
			{ key: "homes", label: "Homes", endFraction: 0.6 },
			{ key: "commute", label: "Commute", endFraction: 1 },
		]);
	});

	it("names the signature chapter what the city calls it", () => {
		const chapters = buildTourChapters([
			seg("", 0.4, "overview"),
			{ ...seg("Atlanta Athletic Club", 1, "signature"), bucketLabel: "Golf" },
		]);
		expect(chapters.map((c) => c.label)).toEqual(["Overview", "Golf"]);
	});

	it("offers no chapters when any stretch of the film is outside one", () => {
		expect(buildTourChapters([seg("a", 0.5, "overview"), seg("b", 1)])).toEqual(
			[],
		);
		expect(
			buildTourChapters([seg("a", 0.5, "overview"), seg("b", 1, "signature")]),
		).toEqual([]);
	});
});

describe("buildTourGroups with classes", () => {
	// Rivermoore Park's film, 2026-12-02: ten chips, six of them a single place.
	const film = [
		"amenities",
		"outdoor",
		"waterfront",
		"schools",
		"dining",
		"asian_community",
		"other",
		"civic",
		"shopping",
		"daily_errands",
		"outdoor",
	].map((bucket, i) => seg(`place ${i}`, (i + 1) / 11, bucket));

	it("makes one chip per class of place, in film order", () => {
		const { groups, keyByIndex } = buildTourGroups(film, { classes: true });
		expect(groups.map((g) => [g.label, g.count, g.firstSegmentIndex])).toEqual([
			["Community", 1, 0],
			["Outdoors", 3, 1],
			["Schools", 1, 3],
			["Food & shops", 3, 4],
			["More", 3, 5],
		]);
		// The lit chip follows the class, also on a later return to it.
		expect(keyByIndex[2]).toBe("outdoors");
		expect(keyByIndex[10]).toBe("outdoors");
	});

	it("leaves the buckets alone unless asked", () => {
		expect(buildTourGroups(film).groups).toHaveLength(9);
	});
});

describe("tourGroupProgress", () => {
	const film = [
		seg("a", 0.2, "amenities"),
		seg("b", 0.5, "dining"),
		seg("c", 0.6, "schools"),
		seg("d", 1, "shopping"),
	];
	const { keyByIndex } = buildTourGroups(film, { classes: true });

	it("fills each group by the time of it that has played", () => {
		const at = tourGroupProgress(film, keyByIndex, 0.55);
		expect(at.community).toBe(1);
		// Food & shops: 0.2–0.5 played, 0.6–1 still to come.
		expect(at.food_shops).toBeCloseTo(0.3 / 0.7);
		expect(at.schools).toBeCloseTo(0.5);
	});

	it("is empty at the start and full at the end", () => {
		expect(tourGroupProgress(film, keyByIndex, 0).community).toBe(0);
		expect(
			Object.values(tourGroupProgress(film, keyByIndex, 1)).every(
				(v) => Math.abs(v - 1) < 1e-9,
			),
		).toBe(true);
	});
});
