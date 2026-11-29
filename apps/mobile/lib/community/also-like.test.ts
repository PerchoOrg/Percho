import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { CommunityCardV3 } from "../feed/card-types";
import { parsePoolResponse } from "../feed/pool-dto";
import { EMPTY_SIGNALS, applySwipe } from "../feed/signals";
import { alsoLike } from "./also-like";

const pool = parsePoolResponse(
	JSON.parse(
		readFileSync(
			join(__dirname, "../feed/fixtures/live-pool-2026-11-29.json"),
			"utf8",
		),
	),
).pool;
const byName = (n: string) =>
	pool.communities.find((c) => c.name === n) as CommunityCardV3;
const names = (cs: readonly CommunityCardV3[]) => cs.map((c) => c.name);

describe("alsoLike", () => {
	const windward = byName("Windward");

	it("gives Windward the three the demo showed", () => {
		expect(
			names(
				alsoLike({
					hereId: windward.id,
					pool,
					signals: EMPTY_SIGNALS,
					hiddenIds: [],
				}),
			),
		).toEqual(["Windermere", "Wild Timber", "Medlock Bridge"]);
	});

	it("never this place, nor one turned down or hidden", () => {
		const down = applySwipe(EMPTY_SIGNALS, byName("Windermere"), "left");
		const got = names(
			alsoLike({
				hereId: windward.id,
				pool,
				signals: down,
				hiddenIds: [byName("Wild Timber").id],
			}),
		);
		expect(got).toHaveLength(3);
		expect(got).not.toContain("Windward");
		expect(got).not.toContain("Windermere");
		expect(got).not.toContain("Wild Timber");
	});

	it("a neighbourhood with no film still gets three, nearest first", () => {
		const got = alsoLike({
			hereId: "not-in-pool",
			herePoint: { lat: windward.lat as number, lng: windward.lng as number },
			pool,
			signals: EMPTY_SIGNALS,
			hiddenIds: [],
		});
		expect(got).toHaveLength(3);
		expect(got[0]?.city).toBe("Alpharetta");
	});
});
