/**
 * What on Saved can be put side by side, and with what (phase1553). Four
 * kinds, one comparison each: homes, communities, cities and, since phase1553,
 * metro areas — a metro area is saved as an "area", as a city is, and is told
 * from one by the page it opens. No kind is compared with another.
 *
 * PURE.
 */
import {
	COMMUNITY_COMPARE_MAX,
	COMMUNITY_COMPARE_MIN,
} from "@percho/shared/community-compare";
import { AREA_COMPARE_MAX, AREA_COMPARE_MIN } from "../area/compare-rows";
import { CITY_COMPARE_MAX, CITY_COMPARE_MIN } from "../city/compare-rows";
import { COMPARE_MAX, COMPARE_MIN } from "../listing/compare";
import type { ShelfEntry } from "./shelves";

export const PICK_KINDS = ["listing", "community", "city", "metro"] as const;
export type PickKind = (typeof PICK_KINDS)[number];

/** Per-kind bounds, so the action bar can speak in the right units. */
export const BOUNDS: Record<
	PickKind,
	{ min: number; max: number; noun: string }
> = {
	listing: { min: COMPARE_MIN, max: COMPARE_MAX, noun: "homes" },
	community: {
		min: COMMUNITY_COMPARE_MIN,
		max: COMMUNITY_COMPARE_MAX,
		noun: "communities",
	},
	city: { min: CITY_COMPARE_MIN, max: CITY_COMPARE_MAX, noun: "cities" },
	metro: { min: AREA_COMPARE_MIN, max: AREA_COMPARE_MAX, noun: "metro areas" },
};

/** The slug of the city's or the metro area's page a save opens. */
const pageOf = (href: string | undefined) =>
	/^\/(city|area)\/([^/?#]+)$/.exec(href ?? "");

/**
 * The comparison a save belongs to, or null: a city with no page of its own
 * has nothing to be compared by.
 */
export function pickKindOf(
	save: Pick<ShelfEntry, "kind" | "href">,
): PickKind | null {
	if (save.kind !== "area") return save.kind;
	const page = pageOf(save.href);
	if (!page) return null;
	return page[1] === "area" ? "metro" : "city";
}

/** Where the picked saves are compared, in the order they were picked. */
export function compareRoute(
	kind: PickKind,
	picks: readonly Pick<ShelfEntry, "id" | "href">[],
): { pathname: string; params: Record<string, string> } {
	if (kind === "listing" || kind === "community") {
		return {
			pathname: kind === "listing" ? "/compare" : "/compare-communities",
			params: { ids: picks.map((p) => p.id).join(",") },
		};
	}
	return {
		pathname: kind === "city" ? "/compare-cities" : "/compare-areas",
		params: {
			slugs: picks.flatMap((p) => pageOf(p.href)?.[2] ?? []).join(","),
		},
	};
}
