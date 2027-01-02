/**
 * The sections of a metro area's Explore page, as data (phase1551): Where to
 * live, Price, Work, Getting around, Crime, Weather — a card each under the page's
 * Facts, as a city's page has them (`lib/city/sections.ts`). PURE.
 *
 * Owner, 2026-12-30: 「不错 类似这个现在设计city和metro area的explore」, then of
 * the drawing (`/demos/explore-city-area-v2`) that an area has a Work section
 * too, and no Crime: 「都会区的 crime 不好定义，地方太大了」. Crime came the
 * same day as a dot a city, with no figure for the whole (phase1568, drawn on
 * `/demos/area-crime-v1`: 「可以」). Price is the form a city's and a
 * community's have, its calculator too, since phase1596 (「我想统一这一个部分」):
 * a line of its months in the place of a figure by county.
 *
 * The four figures are the card's own, told apart by their label as the
 * server writes them (`apps/web/lib/cities/area-figures.ts`); a section
 * shows its figure one step finer — by county, by month — where the page had
 * that behind a tile's sheet (phase1467). A section with nothing is null.
 */
import type { AreaCityCard, AreaDetailDTO } from "@percho/shared/area";
import { usdShort } from "@percho/shared/money";
import { type Ruler, type WorkFigure, ruler } from "../city/sections";
import { type PriceView, newest } from "../community/sections";
import { DEFAULT_TAX_RATE } from "../listing/cost";

type Area = AreaDetailDTO;

const cell = (d: Area, label: string) =>
	(d.figures ?? []).find((f) => f.label === label);

/** Past this many counties, rows of bars are a table: a dot each on one line. */
const BARS_MOST = 6;
/** What the line's own dot is named: the figure is the area's as a whole. */
const WHOLE = "the whole area";

export interface CountyBar {
	who: string;
	display: string;
	share: number;
}

/** A figure by county: a line of dots past six of them, bars up to six. */
function byCounty(
	rows: readonly { name: string; value: number }[],
	whole: number | null,
	say: (value: number) => string,
): { ruler?: Ruler; bars?: CountyBar[] } {
	if (rows.length === 0) return {};
	if (rows.length > BARS_MOST && whole !== null) {
		const line = ruler(rows, { name: WHOLE, value: whole }, say);
		if (line) return { ruler: line };
	}
	const most = Math.max(...rows.map((r) => r.value), 1);
	return {
		bars: [...rows]
			.sort((a, b) => b.value - a.value)
			.map((r) => ({
				who: r.name,
				display: say(r.value),
				share: r.value / most,
			})),
	};
}

// ─── where to live ──────────────────────────────────────────────────────────

export interface AreaWhereView {
	/** "30 cities with a video tour" */
	corner?: string;
	parts: {
		name: string;
		knownFor: string;
		/** The row of photographs: the part's cities that have a card to open. */
		cards: AreaCityCard[];
		/** The named cities that have none: "Also here: Burien, Lake Forest Park". */
		rest?: string;
	}[];
}

export function areaWhere(d: Area): AreaWhereView | null {
	const parts = d.parts ?? [];
	if (parts.length === 0) return null;
	const filmed =
		d.citySlugs?.length ??
		parts.flatMap((p) => p.cities).filter((c) => c.slug).length;
	return {
		...(filmed > 1 ? { corner: `${filmed} cities with a video tour` } : {}),
		parts: parts.map((p) => {
			const cards = p.cards ?? [];
			const shown = new Set(cards.map((c) => c.name.toLowerCase()));
			const rest = p.cities
				.filter((c) => !shown.has(c.name.toLowerCase()))
				.map((c) => c.name)
				.join(", ");
			return {
				name: p.name,
				knownFor: p.knownFor,
				cards,
				...(rest
					? { rest: cards.length > 0 ? `Also here: ${rest}` : rest }
					: {}),
			};
		}),
	};
}

// ─── a figure by county ─────────────────────────────────────────────────────

export interface AreaFigureView {
	/** The card's figure: "32 min". Absent when it did not come. */
	amount?: string;
	line: string;
	ruler?: Ruler;
	bars?: CountyBar[];
	note?: string;
}

// ─── price ──────────────────────────────────────────────────────────────────

/** "$403K" → 403000, "$1.2M" → 1200000; anything else is no figure. */
export function dollars(value: string): number | null {
	const m = /^\$(\d+(?:\.\d+)?)([KM])$/.exec(value.trim());
	return m ? Number(m[1]) * (m[2] === "M" ? 1_000_000 : 1000) : null;
}

/** The card's figure and who says it; without one, the newest of the area's own line. */
export function areaPrice(d: Area): PriceView | null {
	const figure = cell(d, "median price");
	const price =
		(figure ? dollars(figure.value) : null) ?? newest(d.priceTrend?.area);
	if (!price) return null;
	const tax = d.costs?.propertyTax?.rate;
	return {
		...(figure
			? {
					amount: figure.value,
					line: ["median price", figure.source].filter(Boolean).join(" · "),
				}
			: { amount: usdShort(price), line: "typical home value" }),
		...(d.priceTrend ? { trend: d.priceTrend } : {}),
		calc: {
			priceUsd: Math.round(price / 1000) * 1000,
			taxRate: tax ? tax / 100 : DEFAULT_TAX_RATE,
			// An area has none; each community's is on its own page.
			hoaMonthlyUsd: 0,
		},
	};
}

// ─── work ───────────────────────────────────────────────────────────────────

/** A field of work as a slice of the pie: its share is written on the slice, its jobs beside its name. */
export interface JobSlice {
	who: string;
	percent: string;
	jobs: string;
	/** The slice, in a square of `PIE`. */
	d: string;
	/** The middle of its percentage. */
	x: number;
	y: number;
}

export interface AreaWorkView {
	/** "November 2026" */
	corner: string;
	figures: WorkFigure[];
	fields: JobSlice[];
	/** Where the jobs are, by name. */
	centres: string[];
	source: string;
}

/** "3.14M", "412K": a count of jobs, short. */
export const jobsShort = (n: number) =>
	n >= 1_000_000
		? `${(n / 1_000_000).toFixed(2).replace(/0$/, "")}M`
		: `${Math.round(n / 1000)}K`;

/** The pie's side, in points; its hole, and how far out the percentages stand. */
export const PIE = 112;
const HOLE = 20;
const SAID = 40;
/** The jobs no named field holds: the page is sent the six largest. */
const REST = "Everything else";

/**
 * The fields of work as a pie of ALL the area's jobs (owner, 2026-12-31:
 * 「饼图with percent and number」, phase1599), from twelve o'clock on, the largest
 * first and what is left over last.
 */
function jobSlices(w: NonNullable<Area["work"]>): JobSlice[] {
	const rest = w.jobs - w.fields.reduce((sum, f) => sum + f.jobs, 0);
	const all = rest > 0 ? [...w.fields, { name: REST, jobs: rest }] : w.fields;
	const whole = all.reduce((sum, f) => sum + f.jobs, 0);
	const spot = (radius: number, turn: number) => {
		const angle = (turn - 0.25) * 2 * Math.PI;
		return [
			Number((PIE / 2 + radius * Math.cos(angle)).toFixed(2)),
			Number((PIE / 2 + radius * Math.sin(angle)).toFixed(2)),
		] as const;
	};
	let from = 0;
	return all.map((f) => {
		const share = f.jobs / whole;
		const to = from + share;
		const big = share > 0.5 ? 1 : 0;
		const [x, y] = spot(SAID, from + share / 2);
		const d = `M${spot(PIE / 2, from)}A${PIE / 2},${PIE / 2} 0 ${big} 1 ${spot(PIE / 2, to)}L${spot(HOLE, to)}A${HOLE},${HOLE} 0 ${big} 0 ${spot(HOLE, from)}Z`;
		from = to;
		return {
			who: f.name,
			percent: `${Math.round(share * 100)}%`,
			jobs: jobsShort(f.jobs),
			d,
			x,
			y,
		};
	});
}

export function areaWork(d: Area): AreaWorkView | null {
	const w = d.work;
	if (!w) return null;
	return {
		corner: w.month,
		figures: [
			{ figure: jobsShort(w.jobs), label: "payroll jobs" },
			...(w.change !== undefined
				? [
						{
							figure: `${w.change > 0 ? "+" : w.change < 0 ? "−" : ""}${Math.abs(w.change)}%`,
							label: "in a year",
						},
					]
				: []),
			...(w.unemployment !== undefined
				? [{ figure: `${w.unemployment}%`, label: "unemployment" }]
				: []),
		],
		fields: jobSlices(w),
		centres: w.centres ?? [],
		source: w.source,
	};
}

// ─── getting around ─────────────────────────────────────────────────────────

const minutes = (n: number) => `${Math.round(n)} min`;

export function areaCommute(d: Area): AreaFigureView | null {
	const figure = cell(d, "avg commute");
	const counties = d.detail?.commuteByCounty;
	if (!figure && !counties?.rows.length) return null;
	const whole = Number.parseFloat(figure?.value ?? "");
	const split = byCounty(
		(counties?.rows ?? []).map((r) => ({ name: r.name, value: r.minutes })),
		Number.isFinite(whole) ? whole : null,
		minutes,
	);
	return {
		...(figure ? { amount: figure.value } : {}),
		line: "average trip to work, one way",
		...split,
		note: [
			split.ruler ? "A dot is a county" : null,
			counties?.source ?? figure?.source,
		]
			.filter(Boolean)
			.join(" · "),
	};
}

// ─── crime ──────────────────────────────────────────────────────────────────

export interface AreaCrimeView {
	corner: string;
	/** A dot a city: how far along the line, and how far above it, in points. */
	dots: { x: number; up: number }[];
	/** A dot's width, smaller where many cities would stack high. */
	dot: number;
	/** What the dots take above the line. */
	height: number;
	/** The state and the country, the lower first. */
	marks: { who: string; rate: number; x: number }[];
	ticks: { say: string; x: number }[];
	line: string;
	note: string;
}

/**
 * A dot's size in points, the step from one to the next above it, and the share
 * of the line under which two would cover each other. The largest that keeps
 * the stack under `TALLEST`: Chicagoland's 144 cities stood 430 points tall.
 */
const DOTS = [
	{ dot: 9, level: 10, apart: 0.03 },
	{ dot: 6, level: 6.6, apart: 0.02 },
	{ dot: 4, level: 4.7, apart: 0.014 },
] as const;
const TALLEST = 135;

/** The rates as dots of this size, each put on top of those it would cover. */
function piled(
	rates: readonly number[],
	top: number,
	{ dot, level: step, apart }: (typeof DOTS)[number],
): Pick<AreaCrimeView, "dots" | "dot" | "height"> {
	const last: number[] = [];
	const dots = rates.map((rate) => {
		const x = rate / top;
		let under = last.findIndex((l) => x - l >= apart);
		if (under < 0) under = last.length;
		last[under] = x;
		return { x, up: under * step };
	});
	return { dots, dot, height: last.length * step };
}

/**
 * The cities' rates on one line, dots that would cover each other stacked.
 * Neither the highest nor the lowest is named and no word says which is good:
 * each city's figure is on its own page.
 */
export function areaCrime(d: Area): AreaCrimeView | null {
	const crime = d.crime;
	if (!crime?.rates.length) return null;
	const rates = [...crime.rates].sort((a, b) => a - b);
	const most = Math.max(...rates, crime.stateRate, crime.usRate);
	const step = most > 1000 ? 500 : 200;
	const top = Math.ceil(most / step) * step;
	const [large, ...smaller] = DOTS;
	let pile = piled(rates, top, large);
	for (const size of smaller)
		if (pile.height > TALLEST) pile = piled(rates, top, size);
	const half = rates[Math.ceil(rates.length / 2) - 1];
	return {
		corner: String(crime.year),
		...pile,
		marks: [
			{ who: crime.against, rate: crime.stateRate },
			{ who: "U.S.", rate: crime.usRate },
		]
			.sort((a, b) => a.rate - b.rate)
			.map((m) => ({ ...m, x: m.rate / top })),
		ticks: Array.from({ length: top / step + 1 }, (_, i) => ({
			say: String(i * step),
			x: (i * step) / top,
		})),
		line: `Each dot is a city. Half are at ${half} or lower.`,
		note: `${rates.length} of ${crime.cities} cities have figures · source: FBI`,
	};
}

/**
 * Where the two rates' words start, in points: the lower's end at its line and
 * the higher's begin at theirs, moved in where they would run off the card or
 * into each other ("Connecticut 110" was cut to "nnecticut 110").
 */
export function markStarts(
	lines: readonly number[],
	words: readonly number[],
	width: number,
): [number, number] {
	const [low = 0, high = 0] = words;
	let first = Math.max(0, (lines[0] ?? 0) * width - low);
	const second = Math.min(
		Math.max((lines[1] ?? 0) * width, first + low),
		width - high,
	);
	first = Math.min(first, second - low);
	return [first, second];
}

// ─── weather ────────────────────────────────────────────────────────────────

export interface AreaWeatherView {
	figures: WorkFigure[];
	/** January first: the normal high and low in °F, the days with rain or snow. */
	months?: { high: number; low: number; wetDays: number }[];
	source: string;
}

export function areaWeather(d: Area): AreaWeatherView | null {
	const hot = cell(d, "days at 90°F");
	const wet = cell(d, "wet days a year");
	const months = d.detail?.months;
	const twelve = months?.rows.length === 12 ? months : undefined;
	if (!hot && !wet && !twelve) return null;
	return {
		figures: [hot, wet].flatMap((f) =>
			f ? [{ figure: f.value, label: f.label }] : [],
		),
		...(twelve
			? {
					months: [...twelve.rows]
						.sort((a, b) => a.month - b.month)
						.map((r) => ({ high: r.high, low: r.low, wetDays: r.wetDays })),
				}
			: {}),
		source: twelve?.source ?? hot?.source ?? wet?.source ?? "",
	};
}

// ─── the weather's picture ──────────────────────────────────────────────────

/**
 * A year of highs and lows as two lines and the band between them, in a box
 * `width` by `height`, with room under it for the months' wet days.
 */
export function weatherChart(
	months: NonNullable<AreaWeatherView["months"]>,
	width: number,
) {
	const PAD = 14;
	const TOP = 16;
	const TALL = 76;
	const lows = months.map((m) => m.low);
	const highs = months.map((m) => m.high);
	// A little under the coldest low and over the hottest high, to the ten.
	const floor = Math.floor((Math.min(...lows) - 5) / 10) * 10;
	const roof = Math.ceil((Math.max(...highs) + 5) / 10) * 10;
	const x = (i: number) => PAD + (i / 11) * (width - PAD * 2);
	const y = (t: number) => TOP + (1 - (t - floor) / (roof - floor || 1)) * TALL;
	const wettest = Math.max(...months.map((m) => m.wetDays), 1);
	const at = (list: readonly number[]) =>
		list.reduce((best, v, i) => (v > (list[best] ?? v) ? i : best), 0);
	const hottest = at(highs);
	const coldest = at(lows.map((v) => -v));
	return {
		high: months.map((m, i) => [x(i), y(m.high)] as const),
		low: months.map((m, i) => [x(i), y(m.low)] as const),
		hottest: {
			i: hottest,
			x: x(hottest),
			y: y(highs[hottest] ?? 0),
			say: `${Math.round(highs[hottest] ?? 0)}°`,
		},
		coldest: {
			i: coldest,
			x: x(coldest),
			y: y(lows[coldest] ?? 0),
			say: `${Math.round(lows[coldest] ?? 0)}°`,
		},
		wet: months.map((m, i) => ({
			x: x(i),
			tall: (m.wetDays / wettest) * 22,
		})),
	};
}
