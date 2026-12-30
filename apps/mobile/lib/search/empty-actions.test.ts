import { describe, expect, it, vi } from "vitest";

vi.mock("../install-id", () => ({ installId: async () => "x" }));
vi.mock("../supabase", () => ({ supabase: () => ({}) }));
vi.mock("../api/base", () => ({ communityRequestUrl: () => "" }));

import { showRequestActions, takePhotosRoute } from "./empty-actions";
import type { SearchResult } from "./search-dto";

describe("takePhotosRoute", () => {
	const base = { q: "hamilton commons" };
	it("sends a signed-out user to sign in", () => {
		expect(takePhotosRoute({ ...base, signedIn: false, agent: false })).toBe(
			"/auth",
		);
	});
	it("sends an agent to a new Spotlight", () => {
		expect(takePhotosRoute({ ...base, signedIn: true, agent: true })).toBe(
			"/agent/new",
		);
	});
	it("sends anyone else to contribute, with the community when it is known", () => {
		expect(
			takePhotosRoute({
				...base,
				signedIn: true,
				agent: false,
				communityId: "e1",
				name: "Hamilton Commons",
			}),
		).toEqual({
			pathname: "/contribute",
			params: {
				q: "hamilton commons",
				communityId: "e1",
				name: "Hamilton Commons",
			},
		});
		expect(takePhotosRoute({ ...base, signedIn: true, agent: false })).toEqual({
			pathname: "/contribute",
			params: { q: "hamilton commons" },
		});
	});
});

const result = (over: Partial<SearchResult> = {}): SearchResult => ({
	cities: [],
	areas: [],
	schools: [],
	listings: [],
	communities: [],
	candidates: [],
	...over,
});
const school = { id: "s", name: "Roswell High School", lat: 34, lng: -84 };

describe("showRequestActions", () => {
	it("stays away when a metro area came back", () => {
		const areas = [{ slug: "tampa-bay-fl", name: "Tampa Bay", state: "FL" }];
		expect(showRequestActions(result({ areas }))).toBe(false);
	});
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
