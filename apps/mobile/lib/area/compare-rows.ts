/**
 * What the metro-area side-by-side says, tab by tab (phase1553): the
 * community side-by-side's form, filled from the areas' own pages. PURE.
 *
 *   Facts      each area's Facts, a topic at a time
 *   Numbers    Homes, Taxes and insurance, Work, Weather, a bar an area
 *   Counties   every county on one scale of price and one of the trip to work
 *   Weather    the twelve months, low to high, and the wet days
 *
 * For someone moving from one part of the country to another: what differs is
 * the tax, the insurance and the winter, not the school down the road. Areas
 * stand beside areas only; a city is never measured against nineteen
 * counties (owner, 2026-12-30, of `/demos/compare-v9`: 「按照你建议的」).
 */
import {
	AREA_FACT_GROUPS,
	type AreaDetailDTO,
	type AreaFactTopic,
} from "@percho/shared/area";
import { usdShort } from "@percho/shared/money";
import type { PlaceFacts } from "../community/compare-rows";
import {
	type CompareSection,
	bars,
	change,
	kept,
	whole,
} from "../compare/rows";
import { dollars, jobsShort } from "./sections";

export const AREA_COMPARE_MIN = 2;
/** The months' bars are read across a lane; five are too narrow for it. */
export const AREA_COMPARE_MAX = 3;

type Area = AreaDetailDTO;

// ── Facts ───────────────────────────────────────────────────────────────────

/** An area's Facts whole: what its sheet holds. */
export function areaFactsOf(a: Area): PlaceFacts {
	return {
		good: a.facts.flatMap((g) => g.good),
		watch: a.facts.flatMap((g) => g.watch),
	};
}

/**
 * One topic's facts: what an area's card prints. Where Numbers has the average
 * premium, a fact with another year's average of it is left to the sheet: two
 * figures of one thing on one screen read as a mistake.
 */
export function areaTopicFacts(a: Area, topic: AreaFactTopic): PlaceFacts {
	const group = a.facts.find((g) => g.topic === topic);
	const twice = (line: string) =>
		a.costs?.insurance !== undefined &&
		/home insurance averaged/i.test(line) &&
		!line.includes(whole(a.costs.insurance.usd));
	return {
		good: (group?.good ?? []).filter((f) => !twice(f.line)),
		watch: (group?.watch ?? []).filter((f) => !twice(f.line)),
	};
}

/** What a mover weighs first, first; the page's own order starts with where to live. */
const TOPICS: readonly AreaFactTopic[] = [
	"homes",
	"getting-about",
	"work",
	"schools",
	"costs",
	"weather",
	"life",
	"sides",
];

/** The topics any of the areas has a fact of. */
export function areaTopics(
	areas: readonly Area[],
): { key: AreaFactTopic; label: string }[] {
	return TOPICS.filter((topic) =>
		areas.some((a) => a.facts.some((g) => g.topic === topic)),
	).map((topic) => ({
		key: topic,
		label: AREA_FACT_GROUPS.find((g) => g.topic === topic)?.title ?? topic,
	}));
}

// ── Numbers ─────────────────────────────────────────────────────────────────

/** The card's own figure, by its label. */
const figure = (a: Area, label: string) =>
	a.figures.find((f) => f.label === label)?.value;
const numberIn = (value: string | undefined): number | undefined => {
	const n = Number.parseFloat(value ?? "");
	return Number.isFinite(n) ? n : undefined;
};
const priceOf = (a: Area) =>
	dollars(figure(a, "median price") ?? "") ?? undefined;
const commuteOf = (a: Area) => numberIn(figure(a, "avg commute"));

export function areaNumberSections(
	areas: readonly Area[],
): CompareSection<never>[] {
	const costs = areas.map((a) => a.costs);
	const work = areas.map((a) => a.work);
	const need = AREA_COMPARE_MIN;
	return [
		{
			title: "Homes",
			rows: kept([
				bars({
					label: "Price",
					unit: "median",
					values: areas.map(priceOf),
					show: usdShort,
					best: { end: "lo", gap: (v) => v * 0.05 },
					need,
				}),
			]),
		},
		{
			title: "Taxes and insurance",
			rows: kept([
				bars({
					label: "Income tax",
					unit: "state",
					values: costs.map((c) => c?.incomeTax?.rate),
					show: (v) => (v === 0 ? "None" : `${v}%`),
					best: { end: "lo", gap: () => 0.5 },
					need,
				}),
				bars({
					label: "Property tax",
					unit: "of the home's value, a year",
					values: costs.map((c) => c?.propertyTax?.rate),
					show: (v) => `${v.toFixed(2)}%`,
					best: { end: "lo", gap: () => 0.15 },
					need,
				}),
				bars({
					label: "Home insurance",
					unit: "a year, average",
					values: costs.map((c) => c?.insurance?.usd),
					show: (v) => `$${whole(v)}`,
					best: { end: "lo", gap: (v) => v * 0.1 },
					need,
				}),
			]),
		},
		{
			title: "Work",
			rows: kept([
				bars({
					label: "Jobs",
					unit: "on payrolls",
					values: work.map((w) => w?.jobs),
					show: jobsShort,
					need,
				}),
				bars({
					label: "Job growth",
					unit: "in a year",
					values: work.map((w) => w?.change),
					show: change,
					best: { end: "hi", gap: () => 0.5 },
					need,
				}),
				bars({
					label: "Unemployed",
					unit: "of the workforce",
					values: work.map((w) => w?.unemployment),
					show: (v) => `${v}%`,
					best: { end: "lo", gap: () => 0.5 },
					need,
				}),
				bars({
					label: "Trip to work",
					unit: "min, average",
					values: areas.map(commuteOf),
					show: String,
					best: { end: "lo", gap: () => 3 },
					need,
				}),
			]),
		},
		{
			title: "Weather",
			rows: kept([
				bars({
					label: "Days at 90°F",
					unit: "a year",
					values: areas.map((a) => numberIn(figure(a, "days at 90°F"))),
					show: String,
					need,
				}),
				bars({
					label: "Wet days",
					unit: "a year",
					values: areas.map((a) => numberIn(figure(a, "wet days a year"))),
					show: String,
					need,
				}),
			]),
		},
	].filter((s) => s.rows.length > 0);
}

// ── Counties ────────────────────────────────────────────────────────────────

/** Every county of every area on one scale: 0 at the foot, 1 at the top. */
export interface CountyScale {
	lines: { at: number; say: string }[];
	lanes: ({
		counties: number[];
		/** The area as a whole, on the same scale. */
		whole?: number;
		high: { at: number; say: string; name: string };
		low: { at: number; say: string; name: string };
	} | null)[];
}

/** The round steps a scale's lines stand on: the first that needs six or fewer. */
function linesOver(lo: number, hi: number, steps: readonly number[]): number[] {
	const step =
		steps.find((s) => Math.floor(hi / s) - Math.ceil(lo / s) < 6) ??
		(steps[steps.length - 1] as number);
	const out: number[] = [];
	for (let v = Math.ceil(lo / step) * step; v <= hi; v += step) out.push(v);
	return out;
}

function countyScale(
	lanes: readonly { rows: { name: string; value: number }[]; whole?: number }[],
	steps: readonly number[],
	say: (v: number) => string,
): CountyScale | null {
	const all = lanes.flatMap((l) => [
		...l.rows.map((r) => r.value),
		...(l.whole !== undefined ? [l.whole] : []),
	]);
	if (lanes.filter((l) => l.rows.length > 0).length < AREA_COMPARE_MIN)
		return null;
	const lo = Math.min(...all);
	const hi = Math.max(...all);
	if (hi <= lo) return null;
	const at = (v: number) => (v - lo) / (hi - lo);
	const end = (r: { name: string; value: number }) => ({
		at: at(r.value),
		say: say(r.value),
		name: r.name.replace(/ County\b/, ""),
	});
	return {
		lines: linesOver(lo, hi, steps).map((v) => ({ at: at(v), say: say(v) })),
		lanes: lanes.map((l) => {
			const sorted = [...l.rows].sort((a, b) => a.value - b.value);
			const low = sorted[0];
			const high = sorted[sorted.length - 1];
			if (!low || !high) return null;
			return {
				counties: sorted.map((r) => at(r.value)),
				...(l.whole !== undefined ? { whole: at(l.whole) } : {}),
				low: end(low),
				high: end(high),
			};
		}),
	};
}

export interface CountiesView {
	price: CountyScale | null;
	commute: CountyScale | null;
	/** "Realtor.com, November 2026 · U.S. Census Bureau, ACS 2024" */
	source: string;
}

export function countiesView(areas: readonly Area[]): CountiesView | null {
	const price = countyScale(
		areas.map((a) => ({
			rows: a.detail?.priceByCounty?.rows ?? [],
			whole: priceOf(a),
		})),
		[100_000, 200_000, 250_000, 500_000],
		usdShort,
	);
	const commute = countyScale(
		areas.map((a) => ({
			rows: (a.detail?.commuteByCounty?.rows ?? []).map((r) => ({
				name: r.name,
				value: r.minutes,
			})),
			whole: commuteOf(a),
		})),
		[5, 10],
		(v) => String(Math.round(v)),
	);
	if (!price && !commute) return null;
	return {
		price,
		commute,
		source: [
			...new Set(
				areas.flatMap((a) => [
					a.detail?.priceByCounty?.source ?? [],
					a.detail?.commuteByCounty?.source ?? [],
				]),
			),
		]
			.flat()
			.join(" · "),
	};
}

// ── Weather ─────────────────────────────────────────────────────────────────

export interface MonthsView {
	/** January first: a bar a lane from the normal low to the normal high. */
	months: {
		name: string;
		lanes: ({
			from: number;
			to: number;
			low: string;
			high: string;
		} | null)[];
	}[];
	/** The wet days of each month a lane, 0–1; the most and the fewest named. */
	wet: ({ tall: number; say?: string }[] | null)[];
	source: string;
}

const MONTHS = [
	"Jan",
	"Feb",
	"Mar",
	"Apr",
	"May",
	"Jun",
	"Jul",
	"Aug",
	"Sep",
	"Oct",
	"Nov",
	"Dec",
];

export function monthsView(areas: readonly Area[]): MonthsView | null {
	const years = areas.map((a) => {
		const rows = a.detail?.months?.rows;
		return rows?.length === 12
			? [...rows].sort((x, y) => x.month - y.month)
			: null;
	});
	const all = years.flatMap((y) => y ?? []);
	if (years.filter(Boolean).length < AREA_COMPARE_MIN) return null;
	const lo = Math.min(...all.map((m) => m.low));
	const hi = Math.max(...all.map((m) => m.high));
	const at = (t: number) => (t - lo) / (hi - lo || 1);
	const wettest = Math.max(1, ...all.map((m) => m.wetDays));
	return {
		months: MONTHS.map((name, i) => ({
			name,
			lanes: years.map((y) => {
				const m = y?.[i];
				return m
					? {
							from: at(m.low),
							to: at(m.high),
							low: String(Math.round(m.low)),
							high: String(Math.round(m.high)),
						}
					: null;
			}),
		})),
		wet: years.map((y) => {
			if (!y) return null;
			const days = y.map((m) => m.wetDays);
			const named = [
				days.indexOf(Math.max(...days)),
				days.indexOf(Math.min(...days)),
			];
			return days.map((d, i) => ({
				tall: d / wettest,
				...(named.includes(i) ? { say: String(Math.round(d)) } : {}),
			}));
		}),
		source: areas.flatMap((a) => a.detail?.months?.source ?? [])[0] ?? "",
	};
}
