/**
 * The line of what homes have cost, as Explore's Price section draws and reads
 * it (phase1596): the stretch of months in view, the metro area's moved to
 * start where the place's does, and the words over it — at rest and with a
 * finger on a month. PURE: `components/community/PriceTrend.tsx` draws it.
 *
 * Owner, 2026-12-31: 「能不能做成可以拖拽的看历史的动态的价格走势？」, then 「3a」
 * on `/demos/price-section-v2`.
 *
 * The values of a ZIP, a city and a metro area are Zillow's and the figure at
 * the head of the card is not, so at rest their line says how far it has moved
 * and gives a price only where the finger is. A community's own is the middle
 * of what sold there, as the head is: it says its price.
 */
import { usdPrice } from "@percho/shared/money";
import type { PriceLine, PriceTrend } from "@percho/shared/price-trend";

export type TrendSource = "own" | "area";

/** Years back; 0 is all there is. */
export const RANGES = [1, 5, 10, 0] as const;
export type Range = (typeof RANGES)[number];
const FIRST_RANGE: Range = 5;

const MONTHS = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
const monthNo = (month: string) => {
	const [y = 0, m = 0] = month.split("-").map(Number);
	return y * 12 + m - 1;
};

/** The two lines there are, the community's own first. */
export function trendSources(
	trend: PriceTrend,
): { source: TrendSource; label: string }[] {
	return [
		...(trend.own ? [{ source: "own" as const, label: "Sold here" }] : []),
		...(trend.area
			? [{ source: "area" as const, label: trend.area.name }]
			: []),
	];
}

/** The ranges a line is long enough for, and all of it. */
export const rangesOf = (line: PriceLine): Range[] =>
	RANGES.filter((r) => r === 0 || line.k.length > r * 12);

/** The range asked for where the line has it; else all of it. */
export const rangeFor = (line: PriceLine, asked: Range = FIRST_RANGE): Range =>
	rangesOf(line).includes(asked) ? asked : 0;

export interface TrendCut {
	source: TrendSource;
	range: Range;
	name: string;
	/** The place's prices in view, in thousands, a month each. */
	k: number[];
	/** The same as they are drawn. */
	drawn: number[];
	sold: number[] | null;
	/** The larger place's, over the same months; null where it has not all of them. */
	base: { name: string; k: number[]; drawn: number[] } | null;
	/** The first month in view, in months since year 0. */
	first: number;
}

/**
 * Few sales a month make a community's line tremble, so it is drawn as the
 * middle of the months beside each one, its two ends where they are. What is
 * read off it is the month's own figure.
 */
const WEIGHTS = [1, 2, 3, 4, 3, 2, 1];
function smoothed(k: readonly number[]): number[] {
	const last = k.length - 1;
	return k.map((_, i) => {
		const reach = Math.min(3, i, last - i);
		let sum = 0;
		let weight = 0;
		for (let j = -reach; j <= reach; j++) {
			const w = WEIGHTS[j + 3] ?? 0;
			sum += (k[i + j] ?? 0) * w;
			weight += w;
		}
		return sum / weight;
	});
}

export function cutTrend(
	trend: PriceTrend,
	source: TrendSource,
	asked: Range,
): TrendCut | null {
	const line = trend[source];
	if (!line || line.k.length < 2) return null;
	const range = rangeFor(line, asked);
	const months = range === 0 ? line.k.length : range * 12 + 1;
	const from = line.k.length - months;
	const k = line.k.slice(from);
	const first = monthNo(line.from) + from;

	const wide = trend.base;
	const at = wide ? first - monthNo(wide.from) : -1;
	const beside = wide && at >= 0 ? wide.k.slice(at, at + months) : [];
	const start = beside[0] ?? 0;
	return {
		source,
		range,
		name: line.name,
		k,
		drawn: source === "own" ? smoothed(k) : k,
		sold: line.sold?.slice(from) ?? null,
		base:
			wide && beside.length === months && start > 0
				? {
						name: wide.name,
						k: beside,
						drawn: beside.map((v) => (v / start) * (k[0] ?? 0)),
					}
				: null,
		first,
	};
}

const change = (from: number, to: number) => {
	const pct = Math.round((to / from - 1) * 100);
	return `${pct < 0 ? "−" : "+"}${Math.abs(pct)}%`;
};

export interface TrendReading {
	/** "$899K"; absent at rest on a line whose source is not the card's own. */
	price?: string;
	/** "Nov 2026" */
	month: string;
	/** "ZIP 30005 home values", in the price's place. */
	whose?: string;
	/** "+28%" */
	change: string;
	/** "in 5 years", "since 2021" */
	since: string;
	/** "Median of 60 homes sold" */
	sold?: string;
	base?: { name: string; change: string };
}

/** What stands over and under the line; `held` is the month a finger is on. */
export function readTrend(cut: TrendCut, held: number | null): TrendReading {
	const last = cut.k.length - 1;
	const i = held ?? last;
	const no = cut.first + i;
	const now = cut.k[i] ?? 0;
	const start = cut.k[0] ?? now;
	const resting = held === null;
	const sold = cut.sold?.[i];
	return {
		...(resting && cut.source === "area"
			? { whose: `${cut.name} home values` }
			: { price: usdPrice(now * 1000) }),
		month: `${MONTHS[no % 12]} ${Math.floor(no / 12)}`,
		change: change(start, now),
		since:
			resting && cut.range === 1
				? "in a year"
				: resting && cut.range > 1
					? `in ${cut.range} years`
					: `since ${Math.floor(cut.first / 12)}`,
		...(sold === undefined ? {} : { sold: `Median of ${sold} homes sold` }),
		...(cut.base
			? {
					base: {
						name: cut.base.name,
						change: change(cut.base.k[0] ?? 0, cut.base.k[i] ?? 0),
					},
				}
			: {}),
	};
}

// ─── the drawing ────────────────────────────────────────────────────────────

/** The line's height in points, and what is kept clear at either end. */
export const PLOT_H = 96;
export const EDGE = 14;
const MARGIN = 8;
/** Heights a line is drawn by, whatever its months: one range turns into another. */
const STEPS = 97;

export interface TrendShape {
	/** The place's line and the larger place's, left to right, in points down. */
	own: number[];
	base: number[] | null;
	/** Where each month's point is, for the dot. */
	at: number[];
}

/** A value between its months, on a curve through all of them. */
function between(v: readonly number[], x: number): number {
	const j = Math.min(v.length - 1, Math.floor(x));
	const k = x - j;
	const b = v[j] ?? 0;
	const c = v[j + 1] ?? b;
	const a = v[j - 1] ?? b;
	const d = v[j + 2] ?? c;
	return (
		b +
		0.5 *
			k *
			(c - a + k * (2 * a - 5 * b + 4 * c - d + k * (3 * (b - c) + d - a)))
	);
}

export function trendShape(cut: TrendCut): TrendShape {
	const all = [...cut.drawn, ...(cut.base?.drawn ?? [])];
	const lo = Math.min(...all);
	const span = Math.max(...all) - lo || 1;
	const y = (v: number) =>
		MARGIN + (1 - (v - lo) / span) * (PLOT_H - MARGIN * 2);
	const take = (v: readonly number[]) =>
		Array.from({ length: STEPS }, (_, i) =>
			y(between(v, (i / (STEPS - 1)) * (v.length - 1))),
		);
	return {
		own: take(cut.drawn),
		base: cut.base ? take(cut.base.drawn) : null,
		at: cut.drawn.map(y),
	};
}

/** `part` of the way from one shape to another: 0 the first, 1 the second. */
export function mixShapes(
	a: TrendShape,
	b: TrendShape,
	part: number,
): Pick<TrendShape, "own" | "base"> {
	const mix = (p: readonly number[], q: readonly number[]) =>
		q.map((to, i) => (p[i] ?? to) + (to - (p[i] ?? to)) * part);
	return {
		own: mix(a.own, b.own),
		base: b.base ? mix(a.base ?? b.base, b.base) : null,
	};
}

/** Where along the plot a month stands, and the month under a finger. */
export const xOf = (i: number, months: number, width: number) =>
	EDGE + (i / (months - 1)) * (width - EDGE * 2);
export const monthAt = (x: number, months: number, width: number) =>
	Math.min(
		months - 1,
		Math.max(0, Math.round(((x - EDGE) / (width - EDGE * 2)) * (months - 1))),
	);

export function linePath(heights: readonly number[], width: number): string {
	return heights
		.map(
			(y, i) =>
				`${i === 0 ? "M" : "L"}${xOf(i, heights.length, width).toFixed(1)},${y.toFixed(1)}`,
		)
		.join("");
}

/** The place's line down to the plot's foot, for the wash under it. */
export const washPath = (heights: readonly number[], width: number) =>
	`${linePath(heights, width)}L${(width - EDGE).toFixed(1)},${PLOT_H}L${EDGE},${PLOT_H}Z`;
