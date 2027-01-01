import { describe, expect, it } from "vitest";
import { compareRoute, pickKindOf } from "./pick";

describe("pickKindOf", () => {
	it("tells a metro area from a city by the page it opens", () => {
		expect(pickKindOf({ kind: "area", href: "/city/duluth-ga" })).toBe("city");
		expect(pickKindOf({ kind: "area", href: "/area/greater-atlanta-ga" })).toBe(
			"metro",
		);
	});

	it("is null for a city with no page", () => {
		expect(pickKindOf({ kind: "area" })).toBeNull();
	});

	it("is the save's own kind for a home and a community", () => {
		expect(pickKindOf({ kind: "listing", href: "/listing/1" })).toBe("listing");
		// Its row may not have answered yet; it is picked by its id.
		expect(pickKindOf({ kind: "community" })).toBe("community");
	});
});

describe("compareRoute", () => {
	it("opens homes and communities by id, in the order picked", () => {
		expect(compareRoute("community", [{ id: "b" }, { id: "a" }])).toEqual({
			pathname: "/compare-communities",
			params: { ids: "b,a" },
		});
		expect(compareRoute("listing", [{ id: "x" }]).pathname).toBe("/compare");
	});

	it("opens cities and metro areas by their pages", () => {
		expect(
			compareRoute("city", [
				{ id: "1", href: "/city/suwanee-ga" },
				{ id: "2", href: "/city/duluth-ga" },
			]),
		).toEqual({
			pathname: "/compare-cities",
			params: { slugs: "suwanee-ga,duluth-ga" },
		});
		expect(
			compareRoute("metro", [
				{ id: "1", href: "/area/greater-atlanta-ga" },
				{ id: "2", href: "/area/greater-seattle-wa" },
			]),
		).toEqual({
			pathname: "/compare-areas",
			params: { slugs: "greater-atlanta-ga,greater-seattle-wa" },
		});
	});
});
