import { describe, expect, it, vi } from "vitest";

vi.mock("../install-id", () => ({ installId: async () => "x" }));
vi.mock("../supabase", () => ({ supabase: () => ({}) }));
vi.mock("../api/base", () => ({ communityRequestUrl: () => "" }));

import { spotlightPath } from "./empty-actions";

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
