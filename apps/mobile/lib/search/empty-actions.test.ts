import { describe, expect, it, vi } from "vitest";

vi.mock("../install-id", () => ({ installId: async () => "x" }));
vi.mock("../supabase", () => ({ supabase: () => ({}) }));
vi.mock("../api/base", () => ({ communityRequestUrl: () => "" }));

import { showRequestActions, spotlightPath } from "./empty-actions";
import type { SearchResult } from "./search-dto";

describe("spotlightPath", () => {
	it("sends a signed-out user to sign in", () => {
		expect(spotlightPath({ signedIn: false, agent: false })).toBe("/auth");
	});
	it("sends a signed-in user without a card to the card", () => {
		expect(spotlightPath({ signedIn: true, agent: false })).toBe("/agent/join");
	});
	it("sends an agent straight to a new Spotlight", () => {
		expect(spotlightPath({ signedIn: true, agent: true })).toBe("/agent/new");
	});
});

const result = (over: Partial<SearchResult> = {}): SearchResult => ({
	cities: [],
	schools: [],
	listings: [],
	communities: [],
	...over,
});
const school = { id: "s", name: "Roswell High School", lat: 34, lng: -84 };

describe("showRequestActions", () => {
	it("shows on an empty result", () => {
		expect(showRequestActions(result())).toBe(true);
	});
	it("shows under schools when the words named a place without a film", () => {
		expect(
			showRequestActions(result({ schools: [school], placeKind: "city" })),
		).toBe(true);
	});
	it("stays away when only schools matched and no place was named", () => {
		expect(showRequestActions(result({ schools: [school] }))).toBe(false);
	});
	it("stays away when a community came back", () => {
		expect(
			showRequestActions(
				result({
					communities: [
						{ id: "c", slug: "c", name: "C", city: "X", state: "GA" },
					],
				}),
			),
		).toBe(false);
	});
});
