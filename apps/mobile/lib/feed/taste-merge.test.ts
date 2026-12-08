import { defaultWeights } from "@percho/shared/priorities";
import { describe, expect, it } from "vitest";
import type { RecentEntry } from "./recent";
import { EMPTY_SIGNALS } from "./signals";
import {
	TASTE_VERSION,
	type TasteState,
	isBlankTaste,
	mergeTaste,
	readTaste,
} from "./taste-merge";

const blank: TasteState = {
	v: TASTE_VERSION,
	signals: EMPTY_SIGNALS,
	hiddenIds: [],
	recent: [],
	priorities: defaultWeights(),
};
const entry = (
	id: string,
	verdict: "left" | "right",
	at: number,
): RecentEntry => ({
	id,
	kind: "community",
	verdict,
	at,
	title: id,
	subtitle: "",
});

describe("readTaste", () => {
	it("reads back what was written", () => {
		const t: TasteState = {
			...blank,
			signals: {
				...EMPTY_SIGNALS,
				likedCommunityIds: ["c1"],
				geo: [{ unitId: "city:x", level: "city", right: 2, left: 0 }],
				answers: [
					{ axis: "club", cardId: "to-club", chose: "left", at: 5 },
					// A list question's answer keeps its option and its words.
					{
						axis: "near",
						cardId: "q-area",
						chose: "left",
						option: "city:suwanee-ga",
						said: "Suwanee",
						at: 6,
					},
				],
				interest: { c2: 0.5 },
			},
			hiddenIds: ["c9"],
			recent: [entry("c1", "right", 1)],
		};
		// Read back with the optional lists it lacked filled in empty.
		expect(readTaste(JSON.parse(JSON.stringify(t)))).toEqual({
			...t,
			signals: { ...t.signals, likedAreaIds: [], questionSkips: {} },
		});
	});

	it("is null for anything this build does not write", () => {
		for (const raw of [null, 1, "x", [], {}, { v: 2, signals: {} }, { v: 1 }]) {
			expect(readTaste(raw)).toBeNull();
		}
	});

	it("drops broken entries rather than failing", () => {
		const t = readTaste({
			v: 1,
			signals: {
				likedCommunityIds: ["ok", 3],
				geo: [{ nope: 1 }],
				interest: { a: "x", b: 1 },
			},
			recent: [{ id: "r" }, entry("c1", "right", 1)],
		});
		expect(t?.signals.likedCommunityIds).toEqual(["ok"]);
		expect(t?.signals.geo).toEqual([]);
		expect(t?.signals.interest).toEqual({ b: 1 });
		expect(t?.recent).toHaveLength(1);
	});

	it("keeps a row with no verdict — a film only shown (phase822)", () => {
		const { verdict: _v, ...shown } = entry("c2", "right", 2);
		const t = readTaste({
			v: 1,
			signals: {},
			recent: [shown, { ...entry("c3", "right", 3), verdict: "up" }],
		});
		expect(t?.recent).toEqual([shown]);
	});
});

describe("isBlankTaste", () => {
	it("is true for a new install, false once anything is known", () => {
		expect(isBlankTaste(blank)).toBe(true);
		expect(isBlankTaste({ ...blank, hiddenIds: ["x"] })).toBe(false);
		expect(
			isBlankTaste({
				...blank,
				priorities: { ...defaultWeights(), schools: 3 },
			}),
		).toBe(false);
	});
});

describe("mergeTaste", () => {
	it("keeps what either side knows", () => {
		const local: TasteState = {
			...blank,
			signals: { ...EMPTY_SIGNALS, likedCommunityIds: ["a"] },
			recent: [entry("a", "right", 10)],
		};
		const server: TasteState = {
			...blank,
			signals: { ...EMPTY_SIGNALS, likedCommunityIds: ["b"] },
			hiddenIds: ["h"],
			recent: [entry("b", "right", 5)],
		};
		const m = mergeTaste(local, server);
		expect([...m.signals.likedCommunityIds].sort()).toEqual(["a", "b"]);
		expect(m.hiddenIds).toEqual(["h"]);
		expect(m.recent.map((e) => e.id)).toEqual(["a", "b"]);
	});

	it("lets the newer verdict on a place win", () => {
		// A heart on the account an hour ago, a thumbs-down on this phone now.
		const server: TasteState = {
			...blank,
			signals: { ...EMPTY_SIGNALS, likedCommunityIds: ["w"] },
			recent: [entry("w", "right", 100)],
		};
		const local: TasteState = {
			...blank,
			signals: { ...EMPTY_SIGNALS, passedCommunityIds: ["w"] },
			hiddenIds: ["w"],
			recent: [entry("w", "left", 200)],
		};
		const m = mergeTaste(local, server);
		expect(m.signals.likedCommunityIds).toEqual([]);
		expect(m.signals.passedCommunityIds).toEqual(["w"]);
		expect(m.hiddenIds).toEqual(["w"]);
		// And the other way round: the heart is newer.
		const back = mergeTaste(
			{ ...server, recent: [entry("w", "right", 300)] },
			local,
		);
		expect(back.signals.likedCommunityIds).toEqual(["w"]);
		expect(back.hiddenIds).toEqual([]);
	});

	it("keeps the larger city tally, the stronger look, the newer answer", () => {
		const local: TasteState = {
			...blank,
			signals: {
				...EMPTY_SIGNALS,
				geo: [{ unitId: "u", level: "city", right: 1, left: 2 }],
				interest: { c: 0.3 },
				answers: [{ axis: "club", cardId: "to-club", chose: "left", at: 1 }],
			},
		};
		const server: TasteState = {
			...blank,
			signals: {
				...EMPTY_SIGNALS,
				geo: [{ unitId: "u", level: "city", right: 3, left: 0 }],
				interest: { c: -0.5 },
				answers: [{ axis: "club", cardId: "to-club", chose: "right", at: 2 }],
			},
		};
		const m = mergeTaste(local, server);
		expect(m.signals.geo).toEqual([
			{ unitId: "u", level: "city", right: 3, left: 2 },
		]);
		expect(m.signals.interest).toEqual({ c: -0.5 });
		expect(m.signals.answers).toEqual([
			{ axis: "club", cardId: "to-club", chose: "right", at: 2 },
		]);
	});

	it("keeps this phone's stated priorities, else the account's", () => {
		const said = { ...defaultWeights(), cost: 3 };
		expect(
			mergeTaste(blank, { ...blank, priorities: said }).priorities,
		).toEqual(said);
		const here = { ...defaultWeights(), schools: 2 };
		expect(
			mergeTaste({ ...blank, priorities: here }, { ...blank, priorities: said })
				.priorities,
		).toEqual(here);
	});
});
