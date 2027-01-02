import { type FinderFilters, NO_FILTERS } from "@percho/shared/finder";
import { describe, expect, it } from "vitest";
import type { Asked } from "./among";
import { filterTags } from "./filter-tags";

const words = (f: Partial<Asked>) =>
	filterTags({ ...NO_FILTERS, ...f }).map((t) => t.words);

describe("filterTags", () => {
	it("says nothing when nothing is set, nor of the place, which is in the box", () => {
		expect(words({})).toEqual([]);
		expect(words({ where: ["Suwanee|GA"] })).toEqual([]);
	});

	it("says each thing asked, in the order of the page", () => {
		expect(
			words({
				budget: { min: 500_000, max: 1_125_000 },
				bedsMin: 4,
				bathsMin: 3,
				kinds: ["house", "townhome"],
				sqftMin: 3000,
				lotMin: 0.25,
				builtSince: 2010,
				traits: ["ownPool", "basement"],
				amenities: ["pool", "gated"],
				duesMax: 200,
				grade: 0,
				commute: { to: "perimeter", max: 45 },
			}),
		).toEqual([
			"$500K–$1.125M",
			"4+ beds, 3+ baths",
			"Houses, Townhomes",
			"3,000+ sq ft",
			"1/4 acre+",
			"Built since 2010",
			"Basement",
			"Private pool",
			"Gated",
			"Pool",
			"HOA up to $200",
			"Top-rated schools",
			"45 min to Perimeter",
		]);
	});

	it("takes off its own thing and no other", () => {
		const f: FinderFilters = {
			...NO_FILTERS,
			bedsMin: 4,
			traits: ["basement", "new"],
		};
		let left = f;
		for (const t of filterTags(f).slice(0, 2)) left = { ...left, ...t.off };
		expect(left).toEqual({ ...NO_FILTERS, traits: ["new"] });
	});

	it("says how lately a home was listed, after the kind of home", () => {
		expect(
			words({ listedDays: 7, kinds: ["townhome"], sqftMin: 2000 }),
		).toEqual(["Townhomes", "Last 7 days", "2,000+ sq ft"]);
		expect(words({ listedDays: null })).toEqual([]);
	});
});
