import { describe, expect, it, vi } from "vitest";

vi.mock("../supabase", () => ({ supabase: () => ({}) }));
vi.mock("../api/base", () => ({ apiBase: () => "" }));

import { buyerPickLine } from "./agent-picks";

describe("buyerPickLine", () => {
	const agent = { name: "Qiao Xue", photoUrl: null, brokerage: null };
	it("names the agent by first name and counts the communities", () => {
		expect(buyerPickLine({ agent, communities: 1, liked: 0 })).toBe(
			"From Qiao · 1 community",
		);
	});
	it("counts cities as places (phase916)", () => {
		expect(buyerPickLine({ agent, communities: 0, cities: 1, liked: 0 })).toBe(
			"From Qiao · 1 city",
		);
	});
	it("adds the hearts once there are some", () => {
		expect(buyerPickLine({ agent, communities: 3, liked: 2 })).toBe(
			"From Qiao · 3 communities · you liked 2",
		);
	});
});
