/**
 * The main feed deals no homes (owner, 2026-12-13: 「主feed里暂时不放房源」;
 * phase1072). `generateFeed` still deals someone who said "Buying a home" a
 * filmed home one card in six when it is handed `homes` (phase759) — so the
 * tab must not hand it any. Read as text: the screen pulls in React Native.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const FEED = readFileSync("app/(tabs)/feed.tsx", "utf8");

describe("the main feed's deal", () => {
	it("hands the composer no homes", () => {
		expect(FEED).toContain("generateFeed({");
		expect(FEED).toContain("recomposeTail(d, from, {");
		expect(FEED).not.toMatch(/^\s*homes[:,]/m);
	});
});
