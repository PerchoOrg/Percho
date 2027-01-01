/**
 * What older builds held against a place is gone from a phone and from an
 * account (phase1586).
 */
import { describe, expect, it } from "vitest";
import { EMPTY_SIGNALS, SKIP_WEIGHT } from "./signals";
import { readTaste } from "./taste-merge";
import { voidDowns } from "./void-downs";

const row = (id: string, verdict?: "left" | "right") => ({
	id,
	kind: "community" as const,
	at: 1,
	title: id,
	subtitle: "",
	...(verdict ? { verdict, weight: 2 } : {}),
});

/** As a build before phase1586 kept it. */
const old = {
	signals: {
		...EMPTY_SIGNALS,
		likedCommunityIds: ["liked"],
		passedCommunityIds: ["passed", "hidden"],
		dryStreak: { city: 20 },
		skippedLayers: ["community"],
		geo: [
			{ unitId: "city:a", level: "city" as const, right: 1, left: 3 },
			{ unitId: "city:b", level: "city" as const, right: 0, left: 2 },
		],
	},
	recent: [row("liked", "right"), row("hidden", "left"), row("shown")],
	hiddenIds: ["hidden"],
};

const clean = {
	signals: {
		...EMPTY_SIGNALS,
		likedCommunityIds: ["liked"],
		geo: [{ unitId: "city:a", level: "city", right: 1, left: 0 }],
	},
	recent: [row("liked", "right"), row("hidden"), row("shown")],
	downsVoid: true,
};

describe("voidDowns", () => {
	it("keeps the likes, and nothing said against a place", () => {
		expect(voidDowns(old)).toEqual(clean);
	});

	it("is done once: what a card left at once says after it stays", () => {
		const done = voidDowns(old);
		const geo = [
			{ unitId: "city:b", level: "city" as const, right: 0, left: SKIP_WEIGHT },
		];
		const later = { ...done, signals: { ...done.signals, geo } };
		expect(voidDowns(later)).toEqual(later);
	});

	it("an account's row written by an older build is read the same way", () => {
		const t = readTaste(JSON.parse(JSON.stringify({ v: 1, ...old })));
		expect(t?.recent).toEqual(clean.recent);
		expect(t?.signals.geo).toEqual(clean.signals.geo);
		expect(t?.signals.likedCommunityIds).toEqual(["liked"]);
		for (const gone of ["passedCommunityIds", "hiddenIds", "dryStreak"]) {
			expect(JSON.stringify(t)).not.toContain(gone);
		}
	});
});
