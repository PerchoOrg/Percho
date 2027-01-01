import { NO_FILTERS } from "@percho/shared/finder";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { describe, expect, it } from "vitest";
import type { SavedPicks } from "../lib/agent/api";
import { fromSaved, usePicksDraft } from "./picks-draft";

const saved: SavedPicks = {
	id: "s",
	name: "Suwanee",
	filters: { ...NO_FILTERS, where: ["Suwanee"], price: ["to750", "to1m"] },
	kind: "all",
	communityIds: ["a", "b"],
	cityIds: ["city:suwanee-ga"],
	reasons: {},
	sentTo: 1,
	updatedAt: "2026-12-11T00:00:00Z",
};

describe("conditions kept from before phase1127", () => {
	it("are read as Search's when saved picks go into a draft", () => {
		const d = fromSaved(saved);
		expect(d.filters).toEqual({
			...NO_FILTERS,
			where: ["Suwanee|GA"],
			budget: { min: 500_000, max: 1_000_000 },
		});
		expect(d.kind).toBe("all");
		expect(d.ticked).toEqual(["city:suwanee-ga", "a", "b"]);
		expect(d.step).toBe(3);
	});

	it("stop at the communities when they hold more than a list takes now", () => {
		const ten = { ...saved, communityIds: [..."abcdefghi"] };
		const d = fromSaved(ten);
		expect(d.ticked).toHaveLength(10);
		expect(d.step).toBe(2);
		expect(fromSaved({ ...saved, communityIds: [..."abcd"] }).step).toBe(3);
	});

	it("are read as Search's in a draft the phone kept", async () => {
		const draft = {
			...usePicksDraft.getState().draft,
			userId: "u",
			step: 2,
			clients: ["Lily"],
			filters: { where: ["Cumming"], price: ["under500"], minutes: 10 },
			kind: "lots",
		};
		await AsyncStorage.setItem(
			"percho-v3:picks-draft:v1",
			JSON.stringify({ state: { draft }, version: 0 }),
		);
		await usePicksDraft.persist.rehydrate();
		const d = usePicksDraft.getState().draft;
		expect(d.clients).toEqual(["Lily"]);
		expect(d.kind).toBe("all");
		expect(d.filters).toEqual({
			...NO_FILTERS,
			where: ["Cumming|GA"],
			budget: { min: null, max: 500_000 },
			lotMin: 0.25,
		});
	});

	it("and so are those of the ones kept beside it", async () => {
		const kept = {
			...usePicksDraft.getState().draft,
			id: "k",
			userId: "u",
			filters: { where: ["Cumming"], newHomes: true },
		};
		await AsyncStorage.setItem(
			"percho-v3:picks-draft:v1",
			JSON.stringify({ state: { draft: kept, kept: [kept] }, version: 0 }),
		);
		await usePicksDraft.persist.rehydrate();
		expect(usePicksDraft.getState().kept[0]?.filters).toEqual({
			...NO_FILTERS,
			where: ["Cumming|GA"],
			traits: ["new"],
		});
	});

	it("of a link for anyone keep their places and ask who they are for", async () => {
		const draft = {
			...usePicksDraft.getState().draft,
			userId: "u",
			step: 4,
			clients: [],
			anyone: true,
			ticked: ["a", "b"],
			lists: { "": "link" },
			unsure: [""],
		};
		await AsyncStorage.setItem(
			"percho-v3:picks-draft:v1",
			JSON.stringify({
				state: { draft, kept: [draft, { ...draft, clients: ["Lily"] }] },
				version: 0,
			}),
		);
		await usePicksDraft.persist.rehydrate();
		const s = usePicksDraft.getState();
		for (const d of [s.draft, s.kept[0]])
			expect(d).toMatchObject({
				step: 1,
				ticked: ["a", "b"],
				lists: {},
				unsure: [],
			});
		// Once somebody is chosen it goes on as any other.
		expect(s.kept[1]?.step).toBe(4);
	});
});

describe("beginning picks", () => {
	const begin = (
		start: Parameters<ReturnType<typeof usePicksDraft.getState>["begin"]>[1],
	) => usePicksDraft.getState().begin("u", start);
	const state = () => usePicksDraft.getState();
	const clear = () =>
		usePicksDraft.setState({
			draft: { ...state().draft, userId: null, clients: [], ticked: [] },
			kept: [],
		});

	it("keeps the ones in hand beside the new ones", () => {
		clear();
		begin({ clients: ["Lily"], step: 2 });
		state().patch("u", { ticked: ["a", "b"] });
		begin({ clients: ["Vivian"], step: 2 });
		expect(state().draft.clients).toEqual(["Vivian"]);
		expect(state().kept.map((k) => [k.clients, k.ticked])).toEqual([
			[["Lily"], ["a", "b"]],
		]);
	});

	it("takes up a client's own unfinished picks where they stopped", () => {
		clear();
		begin({ clients: ["Vivian"], step: 2 });
		state().patch("u", { ticked: ["a"], step: 3 });
		begin({ clients: ["Lily"], step: 2 });
		begin({ clients: [" vivian "], step: 2, chat: "k1" });
		expect(state().draft.ticked).toEqual(["a"]);
		expect(state().draft.step).toBe(3);
		expect(state().draft.chat).toBe("k1");
		expect(state().kept.map((k) => k.clients)).toEqual([["Lily"]]);
	});

	it("keeps nothing of picks with nobody and nothing chosen", () => {
		clear();
		begin({});
		begin({ clients: ["Vivian"] });
		expect(state().kept).toEqual([]);
	});

	it("takes up and drops the ones kept", () => {
		clear();
		begin({ clients: ["Lily"] });
		begin({ clients: ["Vivian"] });
		const lily = state().kept[0]?.id ?? "";
		state().resume("u", lily);
		expect(state().draft.clients).toEqual(["Lily"]);
		expect(state().kept.map((k) => k.clients)).toEqual([["Vivian"]]);
		state().drop(state().kept[0]?.id ?? "");
		expect(state().kept).toEqual([]);
	});

	it("never takes up another account's", () => {
		clear();
		begin({ clients: ["Lily"] });
		state().patch("u", { ticked: ["a"] });
		begin({ clients: ["Vivian"] });
		usePicksDraft.getState().begin("other", { clients: ["Lily"] });
		expect(state().draft.userId).toBe("other");
		expect(state().draft.ticked).toEqual([]);
		expect(state().kept.map((k) => k.userId)).toEqual(["u"]);
	});
});
