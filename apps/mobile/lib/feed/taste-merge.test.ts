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
	recent: [],
	priorities: defaultWeights(),
	downsVoid: true,
};
const entry = (id: string, verdict: "right", at: number): RecentEntry => ({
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

	it("keeps a row with no verdict — a film only shown (phase822), a place turned down once", () => {
		const { verdict: _v, ...shown } = entry("c2", "right", 2);
		const t = readTaste({
			v: 1,
			signals: {},
			recent: [shown, { ...entry("c3", "right", 3), verdict: "left" }],
		});
		expect(t?.recent).toEqual([
			shown,
			{ ...shown, id: "c3", title: "c3", at: 3 },
		]);
	});
});

describe("isBlankTaste", () => {
	it("is true for a new install, false once anything is known", () => {
		expect(isBlankTaste(blank)).toBe(true);
		expect(isBlankTaste({ ...blank, recent: [entry("x", "right", 1)] })).toBe(
			false,
		);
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
			recent: [entry("b", "right", 5)],
		};
		const m = mergeTaste(local, server);
		expect([...m.signals.likedCommunityIds].sort()).toEqual(["a", "b"]);
		expect(m.recent.map((e) => e.id)).toEqual(["a", "b"]);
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
