import { NO_FILTERS } from "@percho/shared/finder";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { describe, expect, it } from "vitest";
import { LOTS_KIND, keptKind, useFinderStore } from "./finder";

const KEY = "percho-v3:finder:v1";
const keep = (kind: unknown) =>
	AsyncStorage.setItem(
		KEY,
		JSON.stringify({
			state: { filters: { ...NO_FILTERS, where: ["Suwanee"] }, kind },
			version: 0,
		}),
	);

describe("a kind kept on the phone", () => {
	it("stays when it is More's lot size", () => {
		expect(keptKind("lots")).toBe(LOTS_KIND);
	});

	it("is let go when it came from the row of kinds that is gone", () => {
		for (const old of ["new", "swim", "golf", "gated", "lake", "townhomes"]) {
			expect(keptKind(old)).toBe("all");
		}
		expect(keptKind("dues")).toBe("all");
	});

	it("is none when nothing readable was kept", () => {
		expect(keptKind(undefined)).toBe("all");
		expect(keptKind(7)).toBe("all");
		expect(keptKind("all")).toBe("all");
	});
});

describe("the finder read back", () => {
	it("comes up with no kind where the row of kinds had left one", async () => {
		await keep("golf");
		await useFinderStore.persist.rehydrate();
		expect(useFinderStore.getState().kind).toBe("all");
		// The conditions the slots show are kept as they were.
		expect(useFinderStore.getState().filters.where).toEqual(["Suwanee"]);
	});

	it("keeps big lots, which More still offers", async () => {
		await keep("lots");
		await useFinderStore.persist.rehydrate();
		expect(useFinderStore.getState().kind).toBe(LOTS_KIND);
	});

	it("lets the kind go with Clear", () => {
		useFinderStore.getState().setKind(LOTS_KIND);
		useFinderStore.getState().clear();
		expect(useFinderStore.getState().kind).toBe("all");
		expect(useFinderStore.getState().filters).toEqual(NO_FILTERS);
	});
});
