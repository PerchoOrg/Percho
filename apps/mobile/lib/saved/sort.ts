/**
 * The order of the Saved tab (phase1599; owner, 2026-12-31: 「能不能增加一个
 * 排序的功能」). PURE: saves in, saves out.
 *
 * As they were saved, newest first, unless the buyer asks otherwise. By price
 * it is the figure printed on the tile, so what is read down the page is in
 * order: a community's range from its low end going up, from its high end
 * coming down. By city, the city itself stands with what is saved in it. What
 * a save does not say puts it last, and equals keep the order they were saved
 * in.
 */
import { type ShelfEntry, linesOf } from "./shelves";

export type SavedSort = "saved" | "priceUp" | "priceDown" | "city";

/** As the menu says them, and as the button does once one is chosen. */
export const SORTS: readonly {
	value: SavedSort;
	label: string;
	button: string;
}[] = [
	{ value: "saved", label: "Recently saved", button: "Sort" },
	{ value: "priceUp", label: "Price, low to high", button: "Price ↑" },
	{ value: "priceDown", label: "Price, high to low", button: "Price ↓" },
	{ value: "city", label: "City, A to Z", button: "City" },
];

const TIMES: Record<string, number> = { K: 1_000, M: 1_000_000 };

/** The dollars in a printed price: "$535K–$1.2M" → [535000, 1200000]. */
export function dollarsIn(price: string | undefined): number[] {
	return [...(price ?? "").matchAll(/\$([\d,]*\.?\d+)([KM]?)/g)].map(
		([, figure = "", unit = ""]) =>
			Number(figure.replace(/,/g, "")) * (TIMES[unit] ?? 1),
	);
}

export function sortSaves(
	saves: readonly ShelfEntry[],
	sort: SavedSort,
): readonly ShelfEntry[] {
	if (sort === "saved") return saves;
	if (sort === "city") {
		return [...saves].sort((a, b) =>
			a.place && b.place
				? a.place.localeCompare(b.place)
				: Number(!a.place) - Number(!b.place),
		);
	}
	const up = sort === "priceUp";
	const keyed = saves.map((save) => {
		const prices = dollarsIn(linesOf(save).price);
		const none = prices.length === 0;
		return {
			save,
			// Lowest first either way; no price is after them all.
			key: none
				? Number.POSITIVE_INFINITY
				: up
					? Math.min(...prices)
					: -Math.max(...prices),
		};
	});
	return keyed
		.sort((a, b) => (a.key === b.key ? 0 : a.key - b.key))
		.map((k) => k.save);
}
