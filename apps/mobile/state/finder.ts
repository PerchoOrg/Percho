import {
	BUILT_SINCE_OPTIONS,
	DUES_MAX_OPTIONS,
	type FinderFilters,
	type FinderKind,
	GRADE_MIN_OPTIONS,
	NO_FILTERS,
	PRICE_BANDS,
} from "@percho/shared/finder";
/**
 * What the buyer is looking for in the Search tab's finder (phase742): the
 * conditions, and how the result is laid out. Kept on the device, so Search
 * reopens on the same search — the slots above the grid always say what it is.
 *
 * The kind was a row of nine words over the grid until phase1083 (owner,
 * 2026-12-20: 「全部按照推荐的做」, on `/demos/app-subtraction-v1`), then held
 * only big lots, More's "Lot size". Since phase1095 the lot size is a floor
 * of its own (`lotMin`) and this build sets no kind; one kept from before is
 * read into the floor it meant.
 *
 * Phase1095 (owner, 2026-12-21, over `/demos/search-saved-v1`…`v3`) changed
 * the conditions themselves: a price range dragged, parts of the metro and the
 * drive to work under Where, floors and ceilings under More. A search kept
 * from before is read into them where it says the same thing (a run of price
 * bands is a range, "Under $100" dues is a ceiling of $100), and let go where
 * it does not — the highway minutes, the size and age bands.
 *
 * The tiles are small, two across, unless the buyer asked for large ones
 * (owner, 2026-12-21: 「就全部小图 然后给个大图选项」) — kept with the search.
 *
 * List or map is NOT kept: a buyer's Search opens on the grid every time (owner,
 * 2026-12-07, on `/demos/community-filter-v3`: 「可以」 to "Search 一进来是
 * 格子、地图退到右上角"), an agent's on the map (owner, 2026-12-30: 「对 agent
 * 显示地图是第一页面」; phase1500).
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

export type TileSize = "small" | "big";

interface FinderState {
	filters: FinderFilters;
	/** Always "all" from this build: the server still reads one an older build sends. */
	kind: FinderKind;
	tiles: TileSize;
	/** Null until the switch, or a link to a place on the map, says which. */
	view: "list" | "map" | null;
	setFilters: (patch: Partial<FinderFilters>) => void;
	setTiles: (tiles: TileSize) => void;
	setView: (view: "list" | "map") => void;
	clear: () => void;
}

/** Big lots, the kind More's "Lot size" set before phase1095: a third of an acre. */
const LOTS_ACRES = 0.33;

const strings = (x: unknown) =>
	Array.isArray(x) ? x.filter((s): s is string => typeof s === "string") : [];
const number = (x: unknown) =>
	typeof x === "number" && Number.isFinite(x) ? x : null;
/** A value kept only when this build offers it. */
const offered = (
	x: unknown,
	options: readonly { value: number }[],
): number | null => {
	const n = number(x);
	return n !== null && options.some((o) => o.value === n) ? n : null;
};

/** Price bands kept from before phase1095, as the range from the lowest to the highest. */
function budgetOfBands(bands: readonly string[]): FinderFilters["budget"] {
	const chosen = PRICE_BANDS.filter((b) => bands.includes(b.value));
	if (chosen.length === 0) return null;
	const min = Math.min(...chosen.map((b) => b.from));
	const max = Math.max(...chosen.map((b) => b.to));
	// Every band, or the cheapest with the dearest: no range at all.
	if (min <= 0 && !Number.isFinite(max)) return null;
	return {
		min: min > 0 ? min : null,
		max: Number.isFinite(max) ? max : null,
	};
}

/** A kept search read back as this build's conditions, group by group. */
export function keptFilters(v: unknown, kind: unknown): FinderFilters {
	if (typeof v !== "object" || v === null) return NO_FILTERS;
	const raw = v as Record<string, unknown>;
	const budget = raw.budget as { min?: unknown; max?: unknown } | null;
	const commute = raw.commute as { to?: unknown; max?: unknown } | null;
	const to = commute?.to;
	const built = strings(raw.built);
	const dues = strings(raw.dues);
	return {
		...NO_FILTERS,
		where: strings(raw.where),
		kinds: strings(raw.kinds) as FinderFilters["kinds"][number][],
		amenities: strings(raw.amenities) as FinderFilters["amenities"][number][],
		grade: offered(raw.grade, GRADE_MIN_OPTIONS),
		budget:
			budget && typeof budget === "object"
				? number(budget.min) === null && number(budget.max) === null
					? null
					: { min: number(budget.min), max: number(budget.max) }
				: budgetOfBands(strings(raw.price)),
		commute:
			to === "downtown" ||
			to === "buckhead" ||
			to === "perimeter" ||
			to === "airport"
				? { to, max: number(commute?.max) }
				: null,
		bedsMin: number(raw.bedsMin),
		sqftMin: number(raw.sqftMin),
		lotMin: number(raw.lotMin) ?? (kind === "lots" ? LOTS_ACRES : null),
		builtSince:
			offered(raw.builtSince, BUILT_SINCE_OPTIONS) ??
			(built.length === 1 && built[0] === "new" ? 2020 : null),
		duesMax:
			offered(raw.duesMax, DUES_MAX_OPTIONS) ??
			(dues.length === 1 && dues[0] === "low"
				? 100
				: dues.length === 2 && dues.includes("low") && dues.includes("mid")
					? 200
					: null),
		features: strings(raw.features) as FinderFilters["features"][number][],
		newHomes: raw.newHomes === true,
		districts: strings(raw.districts),
	};
}

export const useFinderStore = create<FinderState>()(
	persist(
		(set) => ({
			filters: NO_FILTERS,
			kind: "all",
			tiles: "small",
			view: null,
			setFilters: (patch) =>
				set((s) => ({ filters: { ...s.filters, ...patch } })),
			setTiles: (tiles) => set({ tiles }),
			setView: (view) => set({ view }),
			clear: () => set({ filters: NO_FILTERS, kind: "all" }),
		}),
		{
			name: "percho-v3:finder:v1",
			storage: createJSONStorage(() => AsyncStorage),
			partialize: (s) => ({ filters: s.filters, tiles: s.tiles }),
			merge: (kept, current) => {
				const raw = kept as
					| { filters?: unknown; kind?: unknown; tiles?: unknown }
					| undefined;
				return {
					...current,
					filters: keptFilters(raw?.filters, raw?.kind),
					kind: "all",
					tiles: raw?.tiles === "big" ? "big" : "small",
				};
			},
		},
	),
);
