import { NO_FILTERS } from "@percho/shared/finder";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { describe, expect, it } from "vitest";
import { keptFilters, useFinderStore } from "./finder";

const KEY = "percho-v3:finder:v1";
const keep = (state: Record<string, unknown>) =>
	AsyncStorage.setItem(KEY, JSON.stringify({ state, version: 0 }));

describe("a search kept from before phase1095, read back", () => {
	it("reads a run of price bands as the range they make", () => {
		expect(keptFilters({ price: ["to750", "to1m"] }, "all").budget).toEqual({
			min: 500_000,
			max: 1_000_000,
		});
		expect(keptFilters({ price: ["under500"] }, "all").budget).toEqual({
			min: null,
			max: 500_000,
		});
		expect(keptFilters({ price: ["over1500"] }, "all").budget).toEqual({
			min: 1_500_000,
			max: null,
		});
		// Every band, or the cheapest with the dearest: no range.
		expect(
			keptFilters({ price: ["under500", "over1500"] }, "all").budget,
		).toBeNull();
	});

	it("reads big lots as a quarter of an acre, and keeps no kind", () => {
		expect(keptFilters({ where: ["Suwanee"] }, "lots").lotMin).toBe(0.25);
		expect(keptFilters({}, "golf").lotMin).toBeNull();
	});

	it("keeps what says the same thing now, and lets the rest go", () => {
		const read = keptFilters(
			{
				where: ["Suwanee"],
				kinds: ["townhome"],
				amenities: ["pool"],
				grade: 2,
				minutes: 10,
				built: ["new"],
				size: ["large"],
				dues: ["low"],
			},
			"all",
		);
		expect(read).toEqual({
			...NO_FILTERS,
			where: ["Suwanee|GA"],
			kinds: ["townhome"],
			amenities: ["pool"],
			grade: 2,
			builtSince: 2020,
			duesMax: 100,
		});
		// "B or better" is no step of the rating's bar any more.
		expect(keptFilters({ grade: 4 }, "all").grade).toBeNull();
	});

	it("reads its own kind of search back as it was", () => {
		const own = {
			...NO_FILTERS,
			where: ["|north", "Suwanee|GA", "Walton High School|high:Cobb"],
			budget: { min: 450_000, max: 1_125_000 },
			commute: { to: "perimeter" as const, max: 45 },
			bedsMin: 6,
			bathsMin: 3,
			lotMin: 0.5,
			traits: ["basement" as const, "new" as const],
			amenities: ["gated" as const, "dogpark" as const],
		};
		expect(keptFilters(own, "all")).toEqual(own);
	});

	it("is no search when nothing readable was kept", () => {
		expect(keptFilters(undefined, "lots")).toEqual(NO_FILTERS);
		expect(keptFilters(7, "all")).toEqual(NO_FILTERS);
	});
});

describe("a search kept from before phase1653, read back", () => {
	it("knows a city by its state, whichever side of town it was asked on", () => {
		expect(
			keptFilters({ where: ["Suwanee", "Suwanee|northeast", "|north"] }, "all")
				.where,
		).toEqual(["Suwanee|GA", "|north"]);
	});

	it("reads what half the homes had as what the home has", () => {
		const read = keptFilters(
			{ features: ["basement"], newHomes: true, lotMin: 0.33 },
			"all",
		);
		expect(read).toEqual({
			...NO_FILTERS,
			traits: ["basement", "new"],
			lotMin: 0.25,
		});
	});

	it("reads a district as a place, unless a place was named", () => {
		const districts = ["Forsyth County"];
		expect(keptFilters({ districts }, "all").where).toEqual([
			"Forsyth County Schools|district",
		]);
		expect(keptFilters({ districts, where: ["|north"] }, "all").where).toEqual([
			"|north",
		]);
	});

	it("lets go what is offered no more", () => {
		const gone = {
			commute: { to: "perimeter", max: null },
			sqftMin: 5000,
			duesMax: 50,
			amenities: ["pool", "trails"],
		};
		expect(keptFilters(gone, "all")).toEqual({
			...NO_FILTERS,
			amenities: ["pool"],
		});
	});
});

describe("the finder on the phone", () => {
	it("comes back with a kept search and the tile size", async () => {
		await keep({ filters: { where: ["Suwanee"] }, kind: "lots", tiles: "big" });
		await useFinderStore.persist.rehydrate();
		const s = useFinderStore.getState();
		expect(s.filters.where).toEqual(["Suwanee|GA"]);
		expect(s.filters.lotMin).toBe(0.25);
		expect(s.kind).toBe("all");
		expect(s.tiles).toBe("big");
	});

	it("opens on small tiles when none was kept", async () => {
		await keep({ filters: {} });
		await useFinderStore.persist.rehydrate();
		expect(useFinderStore.getState().tiles).toBe("small");
	});

	it("opens on the map, whatever was looked at the last time", async () => {
		expect(useFinderStore.getState().view).toBe("map");
		useFinderStore.getState().setView("list");
		expect(await AsyncStorage.getItem(KEY)).not.toContain("view");
	});

	it("lets the search go with Clear, and keeps the tile size", () => {
		useFinderStore.getState().setFilters({ bedsMin: 4 });
		useFinderStore.getState().setTiles("big");
		useFinderStore.getState().clear();
		expect(useFinderStore.getState().filters).toEqual(NO_FILTERS);
		expect(useFinderStore.getState().tiles).toBe("big");
	});
});
