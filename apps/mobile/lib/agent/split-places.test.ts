import { describe, expect, it, vi } from "vitest";

vi.mock("../supabase", () => ({ supabase: () => ({}) }));
vi.mock("../api/base", () => ({ apiBase: () => "" }));

import { splitPlaces } from "./api";

describe("splitPlaces (phase916)", () => {
	it("keeps cities apart from communities, each in order; an unknown id is a community", () => {
		const kinds: Record<string, "community" | "city"> = {
			a: "community",
			t: "city",
			b: "community",
			u: "city",
		};
		const tile = (id: string) => (kinds[id] ? { kind: kinds[id] } : undefined);
		expect(splitPlaces(["a", "t", "b", "u", "x"], tile)).toEqual({
			communityIds: ["a", "b", "x"],
			cityIds: ["t", "u"],
		});
	});
});
