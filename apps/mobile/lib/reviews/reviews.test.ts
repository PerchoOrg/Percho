import { txKnown } from "@percho/shared/lang-tx";
import { describe, expect, it, vi } from "vitest";

vi.mock("../supabase", () => ({ supabase: () => ({}) }));

import {
	REVIEW_BODY_MAX,
	REVIEW_NOUN,
	draftProblem,
	parseDimensions,
	placeColumn,
	reviewKind,
	reviewMonth,
} from "./reviews";

describe("REVIEW_NOUN", () => {
	it("is the word the translated line has, for every kind of place", () => {
		for (const noun of Object.values(REVIEW_NOUN))
			for (const lang of ["zh", "ko", "es", "vi"] as const)
				expect(
					txKnown(
						`You’ve reviewed this ${noun} before. Saving sends the new version back for approval.`,
						lang,
					),
				).toBe(true);
	});
});

describe("placeColumn", () => {
	it("files a review under its kind's own column", () => {
		expect(placeColumn({ kind: "community", id: "c" })).toBe("community_id");
		expect(placeColumn({ kind: "city", id: "c" })).toBe("city_id");
		expect(placeColumn({ kind: "area", id: "a" })).toBe("metro_area_id");
	});
});

describe("reviewKind", () => {
	it("reads the screen's param, a community's when it names nothing", () => {
		expect(reviewKind("area")).toBe("area");
		expect(reviewKind("city")).toBe("city");
		expect(reviewKind(undefined)).toBe("community");
		expect(reviewKind("county")).toBe("community");
	});
});

describe("draftProblem", () => {
	it("needs a rating and a real paragraph", () => {
		expect(draftProblem({ rating: 0, dimensions: {}, body: "" })).toMatch(
			/rating/,
		);
		expect(draftProblem({ rating: 4, dimensions: {}, body: "short" })).toMatch(
			/at least 20/,
		);
		expect(
			draftProblem({
				rating: 4,
				dimensions: {},
				body: "x".repeat(REVIEW_BODY_MAX + 1),
			}),
		).toMatch(/under 1200/);
		expect(
			draftProblem({
				rating: 5,
				dimensions: { quiet: 4 },
				body: "  Quiet streets, friendly neighbours, easy to walk.  ",
			}),
		).toBeNull();
	});
});

describe("parseDimensions", () => {
	it("keeps only known keys scored 1–5", () => {
		expect(
			parseDimensions({ quiet: 3, walkable: 9, friendly: "5", crime: 1 }),
		).toEqual({ quiet: 3 });
		expect(parseDimensions(null)).toEqual({});
	});
});

describe("reviewMonth", () => {
	it("prints month and year only", () => {
		expect(reviewMonth("2026-08-15T12:00:00Z")).toBe("Aug 2026");
		expect(reviewMonth("junk")).toBe("");
	});
});
