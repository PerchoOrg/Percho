import { describe, expect, it } from "vitest";
import type { PickListItem } from "./api";
import { bannerFor, bannerTitle } from "./picks-banner";

const pick = (
	id: string,
	freshIds: string[],
	closed = false,
): PickListItem => ({
	id,
	code: id,
	url: `https://www.percho.co/p/${id}`,
	clientName: `Client ${id}`,
	title: "t",
	communities: 3,
	liked: 0,
	passed: 0,
	notes: 0,
	watched: 0,
	openedAt: null,
	newHomes: freshIds.length,
	freshIds,
	closed,
	createdAt: "2026-12-10T00:00:00Z",
});

describe("bannerFor", () => {
	it("speaks of the first open list with a home not told yet", () => {
		const picks = [
			pick("a", ["h1"], true),
			pick("b", ["h2", "h3"]),
			pick("c", ["h4"]),
		];
		expect(bannerFor(picks, [])).toEqual({
			pick: picks[1],
			homes: ["h2", "h3"],
		});
		expect(bannerFor(picks, ["h2"])?.homes).toEqual(["h3"]);
		expect(bannerFor(picks, ["h2", "h3"])?.pick.id).toBe("c");
		expect(bannerFor(picks, ["h2", "h3", "h4"])).toBeNull();
	});
	it("says how many and for whom", () => {
		expect(bannerTitle(pick("b", []), 2)).toBe("2 new homes for Client b");
		expect(bannerTitle(pick("b", []), 1)).toBe("A new home for Client b");
	});
});
