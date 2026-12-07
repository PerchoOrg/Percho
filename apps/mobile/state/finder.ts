/**
 * What the buyer is looking for in the Search tab's finder (phase742): the
 * conditions and the kind. Kept on the device, so Search reopens on the same
 * search — the slots above the grid always say what it is.
 *
 * List or map is NOT kept: Search opens on the grid every time (owner,
 * 2026-12-07, on `/demos/community-filter-v3`: 「可以」 to "Search 一进来是
 * 格子、地图退到右上角").
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import {
	FINDER_KINDS,
	type FinderFilters,
	type FinderKind,
	NO_FILTERS,
} from "../lib/search/finder";

interface FinderState {
	filters: FinderFilters;
	kind: FinderKind;
	view: "list" | "map";
	setFilters: (patch: Partial<FinderFilters>) => void;
	setKind: (kind: FinderKind) => void;
	setView: (view: "list" | "map") => void;
	clear: () => void;
}

/** A kept value read back as the shape this build knows, group by group. */
function keptFilters(v: unknown): FinderFilters {
	if (typeof v !== "object" || v === null) return NO_FILTERS;
	const raw = v as Record<string, unknown>;
	const strings = (x: unknown) =>
		Array.isArray(x) ? x.filter((s): s is string => typeof s === "string") : [];
	const number = (x: unknown) => (typeof x === "number" ? x : null);
	const price = raw.price;
	return {
		where: strings(raw.where),
		price:
			Array.isArray(price) && price.length === 2
				? [number(price[0]), number(price[1])]
				: null,
		kinds: strings(raw.kinds) as FinderFilters["kinds"][number][],
		grade: number(raw.grade),
		minutes: number(raw.minutes),
		amenities: strings(raw.amenities) as FinderFilters["amenities"][number][],
		built: strings(raw.built) as FinderFilters["built"][number][],
		size: strings(raw.size) as FinderFilters["size"][number][],
		dues: strings(raw.dues) as FinderFilters["dues"][number][],
	};
}

export const useFinderStore = create<FinderState>()(
	persist(
		(set) => ({
			filters: NO_FILTERS,
			kind: "all",
			view: "list",
			setFilters: (patch) =>
				set((s) => ({ filters: { ...s.filters, ...patch } })),
			setKind: (kind) => set({ kind }),
			setView: (view) => set({ view }),
			clear: () => set({ filters: NO_FILTERS, kind: "all" }),
		}),
		{
			name: "percho-v3:finder:v1",
			storage: createJSONStorage(() => AsyncStorage),
			partialize: (s) => ({ filters: s.filters, kind: s.kind }),
			merge: (kept, current) => {
				const raw = kept as { filters?: unknown; kind?: unknown } | undefined;
				const kind = FINDER_KINDS.find((k) => k.key === raw?.kind)?.key;
				return {
					...current,
					filters: keptFilters(raw?.filters),
					kind: kind ?? "all",
				};
			},
		},
	),
);
