/**
 * The city page's charts, as data (phase333). PURE — the screen and its chart
 * components only draw what these return.
 *
 * Owner, 2026-11-15, on the first city page: "现在太多文字 又臭又长 重新设计 比如
 * 可以用一些图表". So every section is a figure first: the numbers become tiles
 * with their own small chart, the history a timeline of short labels, drive
 * times bars on one scale. Sentences survive only where a reader asks for them
 * (a tap on a timeline stop, a plan, the sources).
 */
import type { CityDetailDTO } from "@percho/shared/city";
import type { GlanceTopic } from "@percho/shared/glance";
import { usdShort } from "@percho/shared/money";
import { holdingLine } from "../community/explore";

type Fundamentals = Pick<
	CityDetailDTO,
	"stats" | "compare" | "growth" | "education" | "gettingAround" | "history"
>;

export type GlanceTile =
	| {
			kind: "growth";
			label: string;
			value: string;
			series: readonly { label: string; value: number }[];
			takeaway: string;
	  }
	| {
			kind: "compare";
			label: string;
			city: { value: number; display: string };
			state: { value: number; display: string };
			against: string;
			takeaway: string;
	  }
	| { kind: "share"; label: string; pct: number; value: string; note?: string }
	| { kind: "stat"; label: string; value: string; note?: string };

/** "59%" → 59; anything that is not a plain percentage → null. */
export function percentOf(value: string): number | null {
	const m = /^(\d+(?:\.\d+)?)\s*%$/.exec(value.trim());
	if (!m) return null;
	const pct = Number(m[1]);
	return pct >= 0 && pct <= 100 ? pct : null;
}

/**
 * The small cards the sheets draw — under "At a glance" on the page itself
 * until phase1083; `glancePart` says which sheet each is in. Growth first (its
 * last value IS the population, so a separate population card is dropped),
 * then the state comparisons, then the remaining stats — a percentage as a
 * split bar, anything else as a figure.
 */
export function glanceTiles(d: Fundamentals): GlanceTile[] {
	const tiles: GlanceTile[] = [];
	const series = d.growth.series;
	const last = series[series.length - 1];
	if (series.length > 1 && last) {
		tiles.push({
			kind: "growth",
			label: "Residents",
			value: last.value.toLocaleString("en-US"),
			series,
			takeaway: d.growth.takeaway,
		});
	}
	for (const row of d.compare.rows) {
		tiles.push({
			kind: "compare",
			label: row.label,
			city: row.city,
			state: row.state,
			against: d.compare.against,
			takeaway: row.takeaway,
		});
	}
	for (const s of d.stats) {
		if (tiles[0]?.kind === "growth" && /^population$/i.test(s.label.trim()))
			continue;
		const pct = percentOf(s.value);
		tiles.push(
			pct === null
				? {
						kind: "stat",
						label: s.label,
						value: s.value,
						...(s.note ? { note: s.note } : {}),
					}
				: {
						kind: "share",
						label: s.label,
						pct,
						value: s.value,
						...(s.note ? { note: s.note } : {}),
					},
		);
	}
	return tiles;
}

type School = CityDetailDTO["education"]["schools"][number];

export const SCHOOL_COLUMNS = [
	["elementary", "Elementary"],
	["middle", "Middle"],
	["high", "High"],
] as const;

/** Schools as the page's three columns, best rank first, and the colleges apart. */
export function schoolColumns(schools: readonly School[]): {
	columns: { level: School["level"]; heading: string; schools: School[] }[];
	colleges: School[];
} {
	const rankNo = (s: School) =>
		Number((s.rank ?? "").replace(/[^\d]/g, "")) || Number.MAX_SAFE_INTEGER;
	const columns = SCHOOL_COLUMNS.map(([level, heading]) => ({
		level,
		heading,
		schools: schools
			.filter((s) => s.level === level)
			.sort((a, b) => rankNo(a) - rankNo(b)),
	})).filter((c) => c.schools.length > 0);
	return { columns, colleges: schools.filter((s) => s.level === "college") };
}

/**
 * The drive-time chart: the rows with minutes, on one axis rounded up to the
 * next half hour; the rest (no rail, the interstate) become chips.
 */
export function driveTimes(rows: Fundamentals["gettingAround"]): {
	bars: { label: string; min: number; max: number }[];
	axisMax: number;
	notes: { label: string; value: string }[];
} {
	const bars = rows.flatMap((r) =>
		r.minutes
			? [{ label: r.label, min: r.minutes.min, max: r.minutes.max }]
			: [],
	);
	const top = Math.max(0, ...bars.map((b) => b.max));
	return {
		bars,
		axisMax: Math.max(60, Math.ceil(top / 30) * 30),
		notes: rows
			.filter((r) => !r.minutes)
			.map((r) => ({ label: r.label, value: r.value })),
	};
}

/** A timeline stop's label: the profile's short one, else the first few words. */
export function stopLabel(e: Fundamentals["history"][number]): string {
	if (e.short) return e.short;
	const words = e.text.split(/\s+/).slice(0, 3).join(" ");
	return words.replace(/[,;:—.]+$/, "");
}

// ─── the five tiles (phase371) ──────────────────────────────────────────────

type City = Pick<
	CityDetailDTO,
	| "rankings"
	| "stats"
	| "compare"
	| "growth"
	| "education"
	| "gettingAround"
	| "planning"
	| "everyday"
	| "hazards"
	| "crime"
	| "violentCrime"
	| "holding"
	| "price"
>;

/** "South Forsyth Middle" → "South Forsyth Middle School"; any other name as it is. */
export function fullSchoolName(name: string): string {
	return /\b(Elementary|Middle|High)$/.test(name.trim())
		? `${name.trim()} School`
		: name.trim();
}

/**
 * The rankings that are not a school's. The badges under the city's name used
 * to carry "#6 in Georgia · Daves Creek Elementary School" beside the Schools
 * section that says the same thing — the repeat the owner had removed from the
 * community page (2026-11-22: "和下面的内容重复了").
 */
export function otherRankings(d: City): City["rankings"] {
	const schools = new Set(
		d.education.schools.flatMap((s) => [
			s.name.toLowerCase(),
			fullSchoolName(s.name).toLowerCase(),
		]),
	);
	return d.rankings.filter((r) => !schools.has(r.title.trim().toLowerCase()));
}

/**
 * The best-ranked school at each level — elementary, middle, high — the name
 * in full and its published rank (owner 2026-11-24: "schools 只显示3个小初高
 * 排名最高的"). The Schools tile names the best of the three (`cityTiles`).
 * For a day it listed every ranked school (phase372, "学校应该有很多吧 只看到
 * 三个"); those, and every other school in and around the city, are in the
 * sheet the tile opens.
 */
export function schoolRows(d: City): {
	name: string;
	/** "Elementary" */
	level: string;
	/** "#10 in Georgia" */
	rank?: string;
	/** The two halves of `rank`, for a tile that sets them apart. */
	place?: string;
	scope?: string;
}[] {
	return schoolColumns(d.education.schools).columns.flatMap((c) =>
		c.schools.slice(0, 1).map((s) => ({
			name: fullSchoolName(s.name),
			level: c.heading,
			...(s.rank
				? {
						rank: [s.rank, s.scope].filter(Boolean).join(" "),
						place: s.rank,
						...(s.scope ? { scope: s.scope } : {}),
					}
				: {}),
		})),
	);
}

const LEVEL_HEADING = {
	elementary: "Elementary",
	middle: "Middle",
	high: "High",
} as const;

/** The sheet's full list: every school in and around the city, under its level. */
export function schoolsByLevel(
	all: CityDetailDTO["allSchools"],
): { heading: string; schools: NonNullable<CityDetailDTO["allSchools"]> }[] {
	return (["elementary", "middle", "high"] as const)
		.map((level) => ({
			heading: LEVEL_HEADING[level],
			schools: (all ?? []).filter((s) => s.level === level),
		}))
		.filter((g) => g.schools.length > 0);
}

/**
 * The crime row's figure: "Well below Georgia's rate". Words only — the page
 * carries no count (owner 2026-11-24: "只定性 … 不显示具体数量").
 */
export function crimeFigure(d: Pick<City, "crime">): string | null {
	return d.crime ? `${d.crime.violent} ${d.crime.against}'s rate` : null;
}

/** FEMA's "Relatively Low" → "Low"; "Very Low" → "Very low". The sheet keeps FEMA's words. */
export function shortRating(rating: string): string {
	const short = rating.replace(/^Relatively /, "");
	return short.charAt(0) + short.slice(1).toLowerCase();
}

const HAZARD_SCALE = ["very low", "low", "moderate", "high", "very high"];

/**
 * Where a FEMA rating sits on its five steps, 1 (Very Low) to 5 (Very High) —
 * the pips beside the word (phase390; in the Safety sheet since phase1083). 0
 * for a rating that is not one of the five ("No Rating", "Insufficient
 * Data"): no pips, the words alone.
 */
export function hazardLevel(rating: string): number {
	return HAZARD_SCALE.indexOf(shortRating(rating).toLowerCase()) + 1;
}

const CRIME_SCALE = ["Well below", "Below", "Near", "Above", "Well above"];

/** The crime band on its five steps, 1 (Well below the state) to 5. */
export function crimeLevel(d: Pick<City, "crime">): number {
	return d.crime ? CRIME_SCALE.indexOf(d.crime.violent) + 1 : 0;
}

/**
 * How many everyday kinds are read for the Convenience tile's nearest place,
 * and how many drives the side-by-side compares.
 */
export const TILE_EVERYDAY = 4;
export const TILE_DRIVES = 2;

/**
 * The closest place of each kind to the city's centre — "Groceries · Publix ·
 * 0.9 mi" (owner 2026-11-24: "不只是距离downtown和机场的距离 要生活上的方便").
 * The Convenience tile's rows until phase1083; now what its figure falls back
 * on for a city with no drive time. Every place of each kind is in the sheet.
 */
export function everydayRows(
	d: Pick<City, "everyday">,
): { kind: string; name: string; miles: number }[] {
	return (d.everyday ?? []).slice(0, TILE_EVERYDAY).flatMap((k) => {
		const first = k.places[0];
		return first
			? [{ kind: k.kind, name: first.name, miles: first.miles }]
			: [];
	});
}

/**
 * The drives that have a time, off-peak to rush. A label is "Downtown Atlanta
 * · 30 mi"; the miles are kept apart from the name. The tile's figure is the
 * first; the sheet charts them all.
 */
export function driveRows(d: City): {
	place: string;
	miles?: string;
	time: string;
	/** Off-peak to rush. */
	minutes: { min: number; max: number };
}[] {
	return d.gettingAround.flatMap((r) =>
		r.minutes
			? [
					{
						...placeAndMiles(r.label),
						minutes: r.minutes,
						time:
							r.minutes.min === r.minutes.max
								? `${r.minutes.min} min`
								: `${r.minutes.min}–${r.minutes.max} min`,
					},
				]
			: [],
	);
}

function placeAndMiles(label: string): { place: string; miles?: string } {
	const m = /^(.+?) · (\d+(?:\.\d+)? mi)$/.exec(label.trim());
	return m?.[1] && m[2] ? { place: m[1], miles: m[2] } : { place: label };
}

const isHomeValue = (label: string) => /median home value/i.test(label);
const isRent = (label: string) => /^median rent$/i.test(label.trim());
const isOwned = (label: string) => /owner-occupied/i.test(label);

/**
 * What a home is worth here, and what one rents for — the Cost tile's figure
 * for a city with no month of holding worked out.
 */
export function costRows(
	d: City,
): { label: string; value: string; note?: string }[] {
	// The city's own middle sale first — the figure its card prints (phase1101);
	// the census row after it says it is the census's.
	const sold = d.price
		? [{ label: "Median price", value: usdShort(d.price.mid) }]
		: [];
	const rows = d.compare.rows
		.filter((r) => isHomeValue(r.label))
		.map((r) => ({
			label: r.label,
			value: r.city.display,
			note: r.takeaway,
		}));
	const rent = d.stats.find((s) => isRent(s.label));
	return rent
		? [
				...sold,
				...rows,
				{ label: rent.label, value: rent.value, note: "a month" },
			]
		: [...sold, ...rows];
}

/**
 * Which sheet a small card is drawn in: growth is Potential's; home value,
 * rent and the share of homes owned are Cost's. The rest — income, schooling,
 * whatever else the city counts — had a section of the page, "At a glance",
 * until phase1083 (owner 2026-12-20 「全部按照推荐的做」 on
 * `/demos/app-subtraction-v1`); it follows the forecast in the Potential
 * sheet. One figure, one place.
 */
export function glancePart(t: GlanceTile): "potential" | "cost" | "rest" {
	if (t.kind === "growth") return "potential";
	if (t.kind === "compare" && isHomeValue(t.label)) return "cost";
	if (t.kind === "stat" && isRent(t.label)) return "cost";
	if (isOwned(t.label)) return "cost";
	return "rest";
}

// ─── the tiles, small (phase1083) ───────────────────────────────────────────

export interface CityTile {
	/** The sheet the tile opens, named as a feed figure names it. */
	key: GlanceTopic;
	/** The tile's head: "Safety". */
	label: string;
	figure: string;
	line: string;
}

type Finding = Pick<CityTile, "figure" | "line">;

const placeNo = (place: string | undefined) =>
	Number((place ?? "").replace(/[^\d]/g, "")) || Number.MAX_SAFE_INTEGER;

/** A rate as the page prints it: "1,041". */
export const crimeRate = (rate: number) =>
	Math.round(rate).toLocaleString("en-US");

/**
 * Safety: the city's violent crime for each 100,000 residents, with the
 * state's figure after it (phase1398; owner 2026-12-28: the figure itself for
 * every city that has one, the same way, and no word of ours for whether it
 * is high or low). Until the server sends it, the word it sent before
 * (2026-11-24: "只定性 … 不显示具体数量"); for a city with no figure, FEMA's
 * overall natural-hazard rating.
 */
function safetyTile(d: City): Finding | null {
	if (d.violentCrime) {
		return {
			figure: crimeRate(d.violentCrime.rate),
			line: `violent crimes per 100,000 · ${d.violentCrime.against} ${crimeRate(d.violentCrime.stateRate)}`,
		};
	}
	if (d.crime) {
		return {
			figure: d.crime.violent,
			line: `${d.crime.against}'s violent-crime rate`,
		};
	}
	return d.hazards
		? {
				figure: shortRating(d.hazards.overall),
				line: "natural hazards, overall",
			}
		: null;
}

/** Schools: the best published rank of the three levels, and whose it is. */
function schoolsTile(d: City): Finding | null {
	const [first, ...rest] = schoolRows(d);
	if (!first) return null;
	const best = rest.reduce(
		(a, r) => (placeNo(r.place) < placeNo(a.place) ? r : a),
		first,
	);
	return best.place
		? {
				figure: best.place,
				line: [best.scope, best.name].filter(Boolean).join(" · "),
			}
		: { figure: best.level, line: best.name };
}

/**
 * Convenience: the first drive, off-peak to rush — "49–74 min" over "to
 * downtown Atlanta". With no drive that has a time, the nearest everyday
 * place.
 */
function convenienceTile(d: City): Finding | null {
	const drive = driveRows(d)[0];
	if (drive) {
		return {
			figure: drive.time,
			line: `to ${drive.place.replace(/^Downtown\b/, "downtown")}`,
		};
	}
	const [first, ...rest] = everydayRows(d);
	if (!first) return null;
	const nearest = rest.reduce((a, r) => (r.miles < a.miles ? r : a), first);
	return { figure: `${nearest.miles} mi`, line: nearest.name };
}

/** Potential: how many live here, and how that has grown. */
function potentialTile(d: City): Finding | null {
	const latest = d.growth.series[d.growth.series.length - 1];
	return latest
		? {
				figure: latest.value.toLocaleString("en-US"),
				line: ["residents", d.growth.takeaway].filter(Boolean).join(" · "),
			}
		: null;
}

/** Cost: a month of holding the typical home; without one, what a home is worth. */
function costTile(d: City): Finding | null {
	if (d.holding) {
		return { figure: d.holding.display, line: holdingLine(d.holding) };
	}
	const first = costRows(d)[0];
	return first
		? { figure: first.value, line: first.label.toLowerCase() }
		: null;
}

/**
 * The page's tiles, in the owner's order (2026-11-22: "safety, schools,
 * convenience, potential, cost"), each ONE figure and one line — phase1083,
 * owner 2026-12-20 「全部按照推荐的做」 on `/demos/app-subtraction-v1`. From
 * phase390 a tile was a full row of rows, badges, bars and a donut that its
 * sheet drew again. A tile with nothing behind it is not in the list.
 */
export function cityTiles(d: City): CityTile[] {
	const all: [GlanceTopic, string, Finding | null][] = [
		["safety", "Safety", safetyTile(d)],
		["schools", "Schools", schoolsTile(d)],
		["convenience", "Convenience", convenienceTile(d)],
		["potential", "Potential", potentialTile(d)],
		["cost", "Cost", costTile(d)],
	];
	return all.flatMap(([key, label, finding]) =>
		finding ? [{ key, label, ...finding }] : [],
	);
}
