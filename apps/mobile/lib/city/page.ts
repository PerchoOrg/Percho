/**
 * What a city's schools sheet, the listing page and the side-by-side comparison
 * read of a city's answer. PURE.
 *
 * From phase333 this shaped the whole city page: tiles of one figure, a
 * timeline, drive times as bars, and the sheets behind the tiles (phase371,
 * phase1083). Since phase1551 the page is sections, shaped by `sections.ts`;
 * what the tiles and their sheets alone read went with them.
 */
import type { CityDetailDTO } from "@percho/shared/city";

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
 * 排名最高的"): what a listing's page says of its city's schools. Every
 * ranked school, and every other in and around the city, is in the sheet at
 * the corner of the city page's Schools.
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
 * the pips beside the word (phase390). 0
 * for a rating that is not one of the five ("No Rating", "Insufficient
 * Data"): no pips, the words alone.
 */
export function hazardLevel(rating: string): number {
	return HAZARD_SCALE.indexOf(shortRating(rating).toLowerCase()) + 1;
}

/** How many drives the side-by-side compares. */
export const TILE_DRIVES = 2;

/**
 * The drives that have a time, off-peak to rush. A label is "Downtown Atlanta
 * · 30 mi"; the miles are kept apart from the name.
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
