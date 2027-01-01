import {
	HOME_KINDS,
	HOME_TRAITS,
	SEARCH_AMENITIES,
	WORK_PLACES,
} from "@percho/shared/community-profile";
import {
	BATHS_MIN_OPTIONS,
	BEDS_MIN_OPTIONS,
	BUILT_SINCE_OPTIONS,
	DUES_MAX_OPTIONS,
	type FinderFilters,
	type FinderKind,
	GRADE_MIN_OPTIONS,
	LOT_MIN_OPTIONS,
	NO_FILTERS,
	PRICE_BANDS,
	RUSH_MAX_OPTIONS,
	SQFT_MIN_OPTIONS,
	cityKey,
	districtKey,
} from "@percho/shared/finder";
import { isRegion } from "@percho/shared/regions";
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
 * Phase1653 asks each home for sale (`@percho/shared/finder-homes`). What was
 * asked of a community's usual home is read as the same thing of one home; a
 * city is known with its state, and a school district is a place under Where.
 *
 * The tiles are small, two across, unless the buyer asked for large ones
 * (owner, 2026-12-21: 「就全部小图 然后给个大图选项」) — kept with the search.
 * Saved draws by the same choice (phase1624).
 *
 * List or map is NOT kept: Search opens on the map at every launch, a buyer's
 * as an agent's (owner, 2026-12-31: 「买家点进 Search 时默认显示地图,和经纪人
 * 现在一样」; phase1604). A buyer's opened on the grid from 2026-12-07 until then.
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
	/** The map until the switch says otherwise. */
	view: "list" | "map";
	setFilters: (patch: Partial<FinderFilters>) => void;
	setTiles: (tiles: TileSize) => void;
	setView: (view: "list" | "map") => void;
	clear: () => void;
}

const strings = (x: unknown) =>
	Array.isArray(x) ? x.filter((s): s is string => typeof s === "string") : [];
const number = (x: unknown) =>
	typeof x === "number" && Number.isFinite(x) ? x : null;
/** The values of a group that this build offers. */
const among = <T extends string>(x: unknown, offers: readonly T[]): T[] => {
	const kept = strings(x);
	return offers.filter((o) => kept.includes(o));
};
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

/**
 * Where as it is asked now. Until phase1653 a city could be kept by its name
 * alone, or on one side of town; those were all Atlanta's.
 */
function whereOf(where: readonly string[], districts: readonly string[]) {
	const keys = where.map((key) => {
		const bar = key.indexOf("|");
		if (bar === -1) return cityKey(key, "GA");
		return bar > 0 && isRegion(key.slice(bar + 1))
			? cityKey(key.slice(0, bar), "GA")
			: key;
	});
	// A district narrowed the places then; beside them now it would add to them.
	return [...new Set(keys.length > 0 ? keys : districts.map(districtKey))];
}

/** A kept search read back as this build's conditions, group by group. */
export function keptFilters(v: unknown, kind: unknown): FinderFilters {
	if (typeof v !== "object" || v === null) return NO_FILTERS;
	const raw = v as Record<string, unknown>;
	const budget = raw.budget as { min?: unknown; max?: unknown } | null;
	const commute = raw.commute as { to?: unknown; max?: unknown } | null;
	const to = WORK_PLACES.find((w) => w === commute?.to);
	const most = offered(commute?.max, RUSH_MAX_OPTIONS);
	const built = strings(raw.built);
	const dues = strings(raw.dues);
	const traits = [
		...strings(raw.traits),
		...strings(raw.features),
		...(raw.newHomes === true ? ["new"] : []),
	];
	return {
		...NO_FILTERS,
		where: whereOf(strings(raw.where), strings(raw.districts)),
		kinds: among(raw.kinds, HOME_KINDS),
		amenities: among(raw.amenities, SEARCH_AMENITIES),
		grade: offered(raw.grade, GRADE_MIN_OPTIONS),
		budget:
			budget && typeof budget === "object"
				? number(budget.min) === null && number(budget.max) === null
					? null
					: { min: number(budget.min), max: number(budget.max) }
				: budgetOfBands(strings(raw.price)),
		commute: to && most !== null ? { to, max: most } : null,
		bedsMin: offered(raw.bedsMin, BEDS_MIN_OPTIONS),
		bathsMin: offered(raw.bathsMin, BATHS_MIN_OPTIONS),
		sqftMin: offered(raw.sqftMin, SQFT_MIN_OPTIONS),
		// A third of an acre is offered no more, nor the kind that stood for it.
		lotMin:
			offered(raw.lotMin, LOT_MIN_OPTIONS) ??
			(raw.lotMin === 0.33 || kind === "lots" ? 0.25 : null),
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
		traits: among(traits, HOME_TRAITS),
	};
}

export const useFinderStore = create<FinderState>()(
	persist(
		(set) => ({
			filters: NO_FILTERS,
			kind: "all",
			tiles: "small",
			view: "map",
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
