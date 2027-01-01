/**
 * A place as the Search and Saved tabs write it (phase958): three lines, the
 * same for a community, a city and a home.
 *
 *   name     — the community, the city, or the home's street address
 *   where    — "Suwanee, GA"; a city's county, "Gwinnett County, GA"
 *   figures  — the price first (drawn green), then the rest
 *
 * Owner, 2026-12-11: 「search 和saved 页面里的community和city 还有home tag
 * price 等等看上去有点乱糟糟的」 — the same community was drawn five ways
 * there, with three different prices (`/demos/place-rows-v1`); he took the
 * three lines with the kind as a word tag (`/demos/place-rows-v3`): 「改」.
 *
 * A community's price is its range wherever it is shown, so the tile, the
 * row and the card on the map print one figure. PURE: no react imports.
 */
import type { PlaceGlance } from "@percho/shared/glance";
import type { KindWord } from "../../theme/tokens";
import { formatPrice } from "../saved/rows";

export type PlaceKind = "community" | "area" | "listing";

export interface PlaceLines {
	name: string;
	where: string;
	/** Drawn first on the figures line, in green. */
	price?: string;
	/** The rest of the figures line, in order. */
	figures: string[];
}

/** The word a place's kind is tagged with. */
export const KIND_WORD: Record<PlaceKind, KindWord> = {
	community: "Community",
	area: "City",
	listing: "Home",
};

/** A no-break space: a figure that wraps moves to the next line whole. */
const NB = " ";
const whole = (s: string) => s.replace(/ /g, NB);

/** `535000` → "$535K", `2075000` → "$2.1M". */
export function moneyShort(value: number): string {
	const k = Math.round(value / 1000);
	if (k < 1000) return `$${k}K`;
	return `$${(value / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`;
}

/** "$535K–$746K"; one figure when the two ends print alike. */
export function rangeShort(range: { lo: number; hi: number }): string {
	const lo = moneyShort(range.lo);
	const hi = moneyShort(range.hi);
	return lo === hi ? lo : `${lo}–${hi}`;
}

/**
 * The server's card figures: the price cell (the one with a "$") apart, and
 * every other cell with the label it is printed over — "A+" alone is not a
 * fact, "A+ schools" is.
 */
export function glanceFigures(glance: PlaceGlance | undefined): {
	price?: string;
	figures: string[];
} {
	const cells = glance?.cells ?? [];
	const priced = cells.find((c) => c.value.startsWith("$"));
	return {
		...(priced ? { price: priced.value } : {}),
		figures: cells
			.filter((c) => c !== priced)
			.map((c) => whole(`${c.value} ${c.label}`)),
	};
}

export function communityLines(c: {
	name: string;
	city: string;
	state?: string;
	priceRange?: { lo: number; hi: number };
	glance?: PlaceGlance;
}): PlaceLines {
	const g = glanceFigures(c.glance);
	const price = c.priceRange ? rangeShort(c.priceRange) : g.price;
	return {
		name: c.name,
		where: [c.city, c.state].filter(Boolean).join(", "),
		...(price ? { price } : {}),
		figures: g.figures,
	};
}

/** `county` bare ("Gwinnett") or worded ("Gwinnett County"); either reads the same. */
export function cityLines(c: {
	name: string;
	state?: string;
	county?: string;
	glance?: PlaceGlance;
}): PlaceLines {
	const county = c.county?.trim()
		? c.county.endsWith("County")
			? c.county
			: `${c.county} County`
		: undefined;
	const g = glanceFigures(c.glance);
	return {
		name: c.name,
		where: [county ?? c.name, c.state].filter(Boolean).join(", "),
		...(g.price ? { price: g.price } : {}),
		figures: g.figures,
	};
}

export function homeLines(h: {
	address: string;
	city: string;
	state?: string;
	price?: number;
	beds?: number;
	baths?: number;
	sqft?: number;
}): PlaceLines {
	const price = formatPrice(h.price);
	const figures: string[] = [];
	if (h.beds !== undefined && h.beds > 0) figures.push(whole(`${h.beds} bd`));
	if (h.baths !== undefined && h.baths > 0) {
		figures.push(whole(`${h.baths} ba`));
	}
	if (h.sqft !== undefined && h.sqft > 0) {
		figures.push(whole(`${Math.round(h.sqft).toLocaleString("en-US")} sqft`));
	}
	return {
		name: h.address,
		where: [h.city, h.state].filter(Boolean).join(", "),
		...(price ? { price } : {}),
		figures,
	};
}

/**
 * What a tile, half a row wide, prints: a place's price alone, a home's price
 * with its beds and baths. A row prints every figure.
 *
 * The school grade stays off a tile: the owner took it off the finder's
 * (phase744, 2026-12-07: 「结果preview去掉学校评级的字母」), and every grid
 * draws the same tile.
 */
export function tileLines(lines: PlaceLines, kind: PlaceKind): PlaceLines {
	return {
		...lines,
		figures: kind === "listing" ? lines.figures.slice(0, 2) : [],
	};
}

/** The figures line as one string — for a screen reader. */
export function figuresLine(lines: PlaceLines): string {
	return [lines.price, ...lines.figures].filter(Boolean).join(" · ");
}
