import {
	bestOfKind,
	cityPhotoKinds,
	communityPhotoKinds,
} from "@percho/shared/photo-kinds";
import { describe, expect, it } from "vitest";

describe("communityPhotoKinds", () => {
	it("reads the tags in their order, the hyphens as spaces", () => {
		expect(
			communityPhotoKinds(["tennis-courts", "trees", "swimming pool"]),
		).toEqual(["tennis", "pool"]);
	});
	it("takes nothing from a picture of the way in", () => {
		expect(communityPhotoKinds(["entrance sign", "clubhouse"])).toEqual([]);
	});
	it("takes nothing from no tags", () => {
		expect(communityPhotoKinds(undefined)).toEqual([]);
		expect(communityPhotoKinds(["basketball court"])).toEqual([]);
	});
});

describe("cityPhotoKinds", () => {
	it("knows a market from the shops", () => {
		expect(cityPhotoKinds(["farmers' market", "produce"])).toEqual(["market"]);
		expect(cityPhotoKinds(["storefronts", "downtown"])).toEqual([
			"eat",
			"downtown",
		]);
	});
});

describe("bestOfKind", () => {
	it("takes the picture the kind is named earliest on, then the one showing least else", () => {
		const photos = [
			{ id: "a", shows: ["tennis", "pool"] },
			{ id: "b", shows: ["pool", "clubhouse", "tennis"] },
			{ id: "c", shows: ["pool", "clubhouse"] },
			{ id: "d" },
		];
		expect(bestOfKind(photos, "pool")?.id).toBe("c");
		expect(bestOfKind(photos, "tennis")?.id).toBe("a");
		expect(bestOfKind(photos, "lake")).toBeUndefined();
	});
});
