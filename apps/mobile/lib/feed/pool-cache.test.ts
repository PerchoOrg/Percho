import { describe, expect, it, vi } from "vitest";

vi.mock("@react-native-async-storage/async-storage", () => ({ default: {} }));

import { POOL_CACHE_MAX_AGE_MS, poolFromStored } from "./pool-cache";

const COMMUNITY = {
	id: "c1",
	slug: "oakhurst",
	name: "Oakhurst",
	city: "Decatur",
	state: "GA",
	heroUrl: "https://example.com/c1.jpg",
	videoUrl: "https://example.com/c1.m3u8",
};

const NOW = 1_800_000_000_000;
const kept = (over: Record<string, unknown> = {}) =>
	JSON.stringify({
		at: NOW - 60_000,
		stage: 4,
		body: { stage: 4, done: true, pool: { communities: [COMMUNITY] } },
		...over,
	});

describe("poolFromStored", () => {
	it("reads a kept page back through the response parser", () => {
		const pool = poolFromStored(kept(), 4, NOW);
		expect(pool?.communities.map((c) => c.id)).toEqual(["c1"]);
		expect(pool?.communities[0]?.videoUrl).toBe(COMMUNITY.videoUrl);
	});

	it("has nothing when nothing was kept, or it cannot be read", () => {
		expect(poolFromStored(null, 4, NOW)).toBeNull();
		expect(poolFromStored("{not json", 4, NOW)).toBeNull();
		expect(poolFromStored(kept({ at: "yesterday" }), 4, NOW)).toBeNull();
	});

	it("does not deal from a page older than the limit", () => {
		const old = kept({ at: NOW - POOL_CACHE_MAX_AGE_MS - 1 });
		expect(poolFromStored(old, 4, NOW)).toBeNull();
	});

	it("does not deal from another stage's page", () => {
		expect(poolFromStored(kept(), 3, NOW)).toBeNull();
	});

	it("does not deal from a page with no card left after parsing", () => {
		const broken = kept({
			body: { pool: { communities: [{ id: "c2" }] } },
		});
		expect(poolFromStored(broken, 4, NOW)).toBeNull();
	});
});
