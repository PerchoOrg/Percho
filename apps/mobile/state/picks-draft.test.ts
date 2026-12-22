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
			where: ["Suwanee"],
			budget: { min: 500_000, max: 1_000_000 },
		});
		expect(d.kind).toBe("all");
		expect(d.ticked).toEqual(["city:suwanee-ga", "a", "b"]);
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
			where: ["Cumming"],
			budget: { min: null, max: 500_000 },
			lotMin: 0.33,
		});
	});
});
