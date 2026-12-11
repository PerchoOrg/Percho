/**
 * How the Saved tab lays the shortlist out (phase386, owner: "saved 重新设计
 * 一下 支持多种视图"). Kept on the device, so the tab reopens the way it was
 * left.
 *
 *   · grid  — photographs, two across, the default (phase404.25)
 *   · list  — one row a save, the grid's words beside a smaller photograph
 *
 * A third, towns — a shelf per city (phase272), labelled "City" — became the
 * Filter's list of cities in phase961 (owner: 「city可以放到filter里」). A
 * fourth, map, was taken out in phase502; its rail of cards under a map is the
 * Search map's preview now (phase503).
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

export const SAVED_VIEWS = ["grid", "list"] as const;
export type SavedView = (typeof SAVED_VIEWS)[number];

export const SAVED_VIEW_LABEL: Record<SavedView, string> = {
	grid: "Grid",
	list: "List",
};

interface SavedViewState {
	view: SavedView;
	setView: (view: SavedView) => void;
}

export const useSavedViewStore = create<SavedViewState>()(
	persist(
		(set) => ({
			view: "grid",
			setView: (view) => set({ view }),
		}),
		{
			// v2 (phase404.25): Grid became the default, and everyone starts on
			// it once rather than keeping the City view v1 defaulted them to.
			name: "percho-v3:saved-view:v2",
			storage: createJSONStorage(() => AsyncStorage),
			partialize: (s) => ({ view: s.view }),
			// A phone left on a view since removed — Map (phase502), City
			// (phase961) — opens on Grid.
			merge: (kept, current) => {
				const view = (kept as { view?: unknown } | undefined)?.view;
				const known = SAVED_VIEWS.find((v) => v === view);
				return known ? { ...current, view: known } : current;
			},
		},
	),
);
