/**
 * The sections of a city's Explore page, as data (phase1551): Price,
 * Communities, Life, Schools, Convenience, Work, Getting around, Crime,
 * People — a card each under the page's Facts, as a community's page has had
 * since phase1540 (`lib/community/sections.ts`). PURE: the components only
 * draw what these return.
 *
 * Owner, 2026-12-30, of the community's sections: 「不错 类似这个现在设计city和
 * metro area的explore」; of the drawing (`/demos/explore-city-area-v2`): the
 * calculator and People stay, Crime goes on (「放吧」), Work is a section of
 * its own, What's next and one natural-hazard rating follow at the end, and
 * every school with its rank is behind a link at Schools' corner. The rules
 * are the community's: a section tells one thing, nothing waits behind a tap,
 * the figures are the feed card's own and carry no word of ours for good or
 * bad.
 *
 * A section with nothing behind it is null, and the page draws none.
 */
import type { CityDetailDTO } from "@percho/shared/city";
import { usdShort } from "@percho/shared/money";
import {
	type CrimeView,
	type PriceView,
	type SectionIcon,
	crimeSection,
} from "../community/sections";
import { DEFAULT_TAX_RATE } from "../listing/cost";
import { hazardLevel, otherRankings } from "./page";

type City = CityDetailDTO;

// ─── a line with a dot for each ─────────────────────────────────────────────

/**
 * Where one figure stands among others of its kind: a line from the lowest to
 * the highest, a dot for each, the one the page is about named over it. A
 * city among its metro area's cities; a metro area among its counties.
 */
export interface Ruler {
	/** The others, each 0–1 along the line. */
	dots: number[];
	own: { at: number; figure: string; name: string };
	low: { figure: string; name: string };
	high: { figure: string; name: string };
}

export function ruler(
	rows: readonly { name: string; value: number }[],
	own: { name: string; value: number },
	say: (value: number) => string,
): Ruler | null {
	const sorted = [...rows].sort((a, b) => a.value - b.value);
	const low = sorted[0];
	const high = sorted[sorted.length - 1];
	if (!low || !high || high.value <= low.value) return null;
	const at = (v: number) =>
		Math.min(1, Math.max(0, (v - low.value) / (high.value - low.value)));
	return {
		dots: sorted.filter((r) => r.name !== own.name).map((r) => at(r.value)),
		own: { at: at(own.value), figure: say(own.value), name: own.name },
		low: { figure: say(low.value), name: low.name },
		high: { figure: say(high.value), name: high.name },
	};
}

// ─── price ──────────────────────────────────────────────────────────────────

export interface CityPriceView {
	/** "$725K": the card's own figure. */
	amount: string;
	/** "median sale price · median rent $1,948 a month" */
	line: string;
	/** The city among its metro area's cities. */
	peers?: { ruler: Ruler; note: string };
	calc?: NonNullable<PriceView["calc"]>;
}

const homeValueRow = (d: City) =>
	d.compare.rows.find((r) => /median home value/i.test(r.label));
const stat = (d: City, label: string) =>
	d.stats.find((s) => s.label.trim().toLowerCase() === label.toLowerCase());
/** "$1,948" of "$1,948 · 2024": a stat's figure without what follows it. */
const figureOf = (value: string) => value.split(" · ")[0]?.trim() ?? value;

/**
 * The share of a home's value the county asks for a year, from the page's own
 * month of holding ("Property tax", "est. 1.02%"); without it the listing
 * page's flat rate.
 */
function taxRate(d: City): number {
	const note = d.holding?.rows.find((r) => r.label === "Property tax")?.note;
	const pct = Number(/(\d+(?:\.\d+)?)\s*%/.exec(note ?? "")?.[1]);
	return pct > 0 && pct < 10 ? pct / 100 : DEFAULT_TAX_RATE;
}

export function cityPrice(d: City): CityPriceView | null {
	const sold = d.price?.mid;
	const census = homeValueRow(d)?.city.value;
	const price = sold ?? census;
	if (!price) return null;
	const rent = stat(d, "Median rent");
	const among =
		sold && d.peers
			? ruler(
					d.peers.cities.map((c) => ({ name: c.name, value: c.mid })),
					{ name: d.name, value: sold },
					usdShort,
				)
			: null;
	const round = (n: number) => Math.round(n / 10_000) * 10_000;
	return {
		amount: usdShort(price),
		line: [
			sold ? "median sale price" : "median home value, Census",
			rent ? `median rent ${figureOf(rent.value)} a month` : null,
		]
			.filter(Boolean)
			.join(" · "),
		...(among && d.peers
			? {
					peers: {
						ruler: among,
						note: `Median sale price in each of ${d.peers.cities.length} cities of ${d.peers.area}`,
					},
				}
			: {}),
		calc: {
			priceUsd: Math.round(price / 1000) * 1000,
			loUsd: round(price * 0.5),
			hiUsd: round(price * 1.5),
			sold: false,
			taxRate: taxRate(d),
			// A city has none; each community's is on its own page.
			hoaMonthlyUsd: 0,
		},
	};
}

// ─── communities ────────────────────────────────────────────────────────────

export interface CommunitiesView {
	/** "38 with a video tour" */
	corner: string;
	rows: { slug: string; name: string; photo: string; price?: string }[];
}

export function cityCommunities(d: City): CommunitiesView | null {
	const all = d.communities;
	if (!all || all.rows.length === 0) return null;
	return {
		corner: `${all.count} with a video tour`,
		rows: all.rows.map((r) => ({
			slug: r.slug,
			name: r.name,
			photo: r.photo,
			...(r.mid ? { price: usdShort(r.mid) } : {}),
		})),
	};
}

// ─── life ───────────────────────────────────────────────────────────────────

export interface LifeView {
	photos: { url: string; label: string }[];
	/** "#2 in Georgia · Best Places to Live · U.S. News & World Report, 2026–27" */
	line?: string;
}

/** The film's chapters that show the city itself and what people do in it. */
const LIFE_BUCKETS = new Set(["about", "life"]);
const LIFE_STRIP = 8;

export function cityLife(d: City): LifeView | null {
	const bucket = new Map<string, string | undefined>();
	for (const s of d.tourSegments) {
		if (s.name && !bucket.has(s.name)) bucket.set(s.name, s.bucket);
	}
	const seen = new Set<string>();
	const photos: LifeView["photos"] = [];
	for (const p of d.photos ?? []) {
		if (seen.has(p.name) || !LIFE_BUCKETS.has(bucket.get(p.name) ?? ""))
			continue;
		seen.add(p.name);
		photos.push({ url: p.thumbUrl, label: p.name });
	}
	// One photograph is not a row of them.
	if (photos.length < 2) return null;
	const rank = otherRankings(d)[0];
	return {
		photos: photos.slice(0, LIFE_STRIP),
		...(rank
			? {
					line: [
						`${rank.rank} ${rank.scope}`,
						rank.title,
						[rank.source.name, rank.source.year].filter(Boolean).join(", "),
					].join(" · "),
				}
			: {}),
	};
}

// ─── schools ────────────────────────────────────────────────────────────────

const LEVELS = [
	["elementary", "Elementary"],
	["middle", "Middle"],
	["high", "High"],
] as const;

export interface CitySchoolsView {
	/** "Georgia": whose schools the shares are among. */
	state: string;
	/** The corner's link: "All 42 schools", or "State ranks" with no list. */
	link?: string;
	/** A level a row: every school a dot, by its share. Empty with no list. */
	levels: {
		level: string;
		/** "12 schools · 5 in the top 10%" */
		count: string;
		/** 1–100, best first. */
		shares: number[];
		/** The best of them, from the same list. */
		best: { name: string; share: string };
	}[];
	/** With no list: the schools a publisher ranked, two a level. */
	ranked: { rank: string; name: string; note: string }[];
	/** "Graduate in 4 years · class of 2025", and its rows. */
	graduation?: {
		measure: string;
		rows: { who: string; display: string; share: number; own: boolean }[];
	};
}

export function citySchools(d: City): CitySchoolsView | null {
	const all = d.allSchools ?? [];
	const levels = LEVELS.flatMap(([level, word]) => {
		const mine = all
			.filter((s) => s.level === level)
			.sort((a, b) => a.share - b.share);
		const best = mine[0];
		if (!best) return [];
		const top = mine.filter((s) => s.share <= 10).length;
		return [
			{
				level: word,
				count: [
					mine.length === 1 ? "1 school" : `${mine.length} schools`,
					`${top} in the top 10%`,
				].join(" · "),
				shares: mine.map((s) => s.share),
				best: { name: best.name, share: `Top ${best.share}%` },
			},
		];
	});
	const published = d.education.schools.filter((s) => s.rank);
	const ranked =
		levels.length > 0
			? []
			: LEVELS.flatMap(([level, word]) =>
					published
						.filter((s) => s.level === level)
						.slice(0, 2)
						.map((s) => ({
							rank: s.rank ?? "",
							name: s.name,
							note: [word, s.scope].filter(Boolean).join(" · "),
						})),
				);
	const rows = d.education.rows;
	if (levels.length === 0 && ranked.length === 0 && rows.length === 0)
		return null;
	return {
		state: d.compare.against,
		...(all.length > 0
			? { link: `All ${all.length} schools` }
			: published.length > 0
				? { link: "State ranks" }
				: {}),
		levels,
		ranked,
		...(rows.length > 0
			? {
					graduation: {
						measure: d.education.measure,
						rows: rows.map((r) => ({
							who: r.label,
							display: r.display,
							share: Math.min(1, r.pct / 100),
							own: !r.baseline,
						})),
					},
				}
			: {}),
	};
}

// ─── convenience ────────────────────────────────────────────────────────────

export interface CityConvenienceView {
	rows: { kind: string; icon: SectionIcon; names: string }[];
}

const KIND_ICON: Record<string, SectionIcon> = {
	Groceries: "shop",
	Wholesale: "box",
	Pharmacy: "pill",
	Park: "lot",
	Library: "school",
	Hospital: "cross",
};
/** A name longer than this is a sentence, and "Library 4" is a map's label. */
const NAME_MOST = 30;
const NAMES_A_KIND = 3;

export function cityConvenience(d: City): CityConvenienceView | null {
	const rows = (d.everyday ?? []).flatMap((k) => {
		const names = [...new Set(k.places.map((p) => p.name.trim()))]
			.filter((n) => n.length <= NAME_MOST && !/^Library \d/.test(n))
			.slice(0, NAMES_A_KIND);
		return names.length > 0
			? [
					{
						kind: k.kind,
						icon: KIND_ICON[k.kind] ?? "pin",
						names: names.join(" · "),
					},
				]
			: [];
	});
	return rows.length > 0 ? { rows } : null;
}

// ─── work ───────────────────────────────────────────────────────────────────

export interface WorkFigure {
	figure: string;
	/** "min", after the figure and smaller. */
	unit?: string;
	label: string;
	/** "Georgia 15.9%" */
	note?: string;
}

export interface CityWorkView {
	figures: WorkFigure[];
	employers?: {
		/** "Largest employers · 2025" */
		caption: string;
		rows: { name: string; people: string; share: number }[];
	};
	/** What the people who live here work in: the largest fields, then the rest. */
	fields?: { rows: { name: string; pct: number }[]; rest: number };
	source: string;
}

const pct1 = (n: number) => `${Math.round(n * 10) / 10}%`;

export function cityWork(d: City): CityWorkView | null {
	const work = d.work;
	if (!work) return null;
	const { residents, jobs, employers } = work;
	const byDay = stat(d, "People here by day");
	const trip =
		stat(d, "Average trip to work")?.value ??
		d.gettingAround.find((r) => r.label === "Average trip to work")?.value;
	const minutes = /(\d+(?:\.\d+)?)\s*min/.exec(trip ?? "")?.[1];
	const figures: WorkFigure[] = [
		...(jobs
			? [
					{
						figure: jobs.count.toLocaleString("en-US"),
						label: "jobs in the city",
					},
				]
			: byDay
				? [{ figure: figureOf(byDay.value), label: "people here by day" }]
				: []),
		...(residents
			? [
					{
						figure: pct1(residents.home),
						label: "work from home",
						note: `${residents.against} ${pct1(residents.stateHome)}`,
					},
				]
			: []),
		...(minutes
			? [{ figure: minutes, unit: "min", label: "average trip to work" }]
			: []),
	];
	const most = Math.max(1, ...(employers?.rows.map((r) => r.people) ?? []));
	const named = residents?.fields ?? [];
	if (figures.length === 0 && !employers && named.length === 0) return null;
	return {
		figures,
		...(employers
			? {
					employers: {
						caption: ["Largest employers", employers.year]
							.filter(Boolean)
							.join(" · "),
						rows: employers.rows.map((r) => ({
							name: r.name,
							people: r.people.toLocaleString("en-US"),
							share: r.people / most,
						})),
					},
				}
			: {}),
		...(named.length > 0
			? {
					fields: {
						rows: named.map((f) => ({ name: f.name, pct: Math.round(f.pct) })),
						rest: Math.max(
							0,
							100 - named.reduce((n, f) => n + Math.round(f.pct), 0),
						),
					},
				}
			: {}),
		source: [
			employers || jobs
				? "Employers and jobs: from the pages behind the Facts"
				: null,
			residents?.source,
		]
			.filter(Boolean)
			.join(" · "),
	};
}

// ─── getting around ─────────────────────────────────────────────────────────

export interface CityRouteView {
	stops: {
		icon: SectionIcon;
		/** Between off-peak and rush: the figure the feed card prints. */
		minutes: number;
		name: string;
		/** "45–65": off-peak to rush. */
		range?: string;
	}[];
	/** "Georgia 400, the city's highway" */
	notes: string[];
}

/** A stop's name, short enough for a fifth of the card. */
const SHORT: readonly (readonly [RegExp, string])[] = [
	[/^Downtown Atlanta$/, "Downtown"],
	[/^Hartsfield-Jackson.*$/, "Airport"],
	[/^Perimeter Center$/, "Perimeter"],
	[/^MARTA .*$/, "MARTA rail"],
	[/^Sea-Tac.*$/, "Sea-Tac"],
	[/^Downtown (Seattle|Bellevue)$/, "$1"],
];
const STOP_ICON: readonly (readonly [RegExp, SectionIcon])[] = [
	[/^(Downtown|Seattle|Bellevue)/, "city"],
	[/^(Airport|Sea-Tac)/, "plane"],
	[/^MARTA/, "train"],
];
const STOPS = 5;

export function cityRoute(d: City): CityRouteView | null {
	const stops: CityRouteView["stops"] = [];
	const notes: string[] = [];
	for (const r of d.gettingAround) {
		const place = r.label.split(" · ")[0]?.trim() ?? r.label;
		if (r.minutes) {
			const name = SHORT.reduce((n, [from, to]) => n.replace(from, to), place);
			const { min, max } = r.minutes;
			stops.push({
				icon: STOP_ICON.find(([k]) => k.test(name))?.[1] ?? "work",
				minutes: Math.round((min + max) / 2),
				name,
				...(max > min ? { range: `${min}–${max}` } : {}),
			});
		} else if (place !== "Average trip to work") {
			notes.push(`${place}, ${r.value}`);
		}
	}
	if (stops.length === 0) return null;
	return {
		stops: stops.sort((a, b) => a.minutes - b.minutes).slice(0, STOPS),
		notes,
	};
}

// ─── crime ──────────────────────────────────────────────────────────────────

/** The community's card, said of the city itself: the year, and who reported. */
export function cityCrime(d: City): CrimeView | null {
	const crime = d.violentCrime;
	const view = crimeSection(crime, d.name, d.name);
	if (!crime || !view) return null;
	return {
		...view,
		scope: String(crime.year),
		note: `Reported by the ${crime.agency} · source: FBI`,
	};
}

// ─── people ─────────────────────────────────────────────────────────────────

export interface PeopleView {
	/** "146,100" */
	amount: string;
	/** "people with an Alpharetta address · 65,818 inside the city limits" */
	line: string;
	trend?: {
		values: number[];
		/** "21×" */
		change: string;
		/** "since 1980" */
		since: string;
		/** "residents inside the city limits, 1980–2020" */
		basis: string;
	};
	/** Against the state: income, and how many finished college. */
	rows: {
		label: string;
		bars: { who: string; display: string; share: number; own: boolean }[];
	}[];
	source: string;
}

const AGAINST_STATE = [
	"Median household income",
	"Adults with a bachelor's or higher",
];

export function cityPeople(d: City): PeopleView | null {
	const zip = stat(d, "People in its ZIP codes");
	const pop = stat(d, "Population");
	const series = d.growth.series;
	const last = series[series.length - 1];
	const inside = pop
		? figureOf(pop.value)
		: last?.value.toLocaleString("en-US");
	const amount = zip ? figureOf(zip.value) : inside;
	if (!amount) return null;
	const [change = "", ...since] = d.growth.takeaway.split(" ");
	const first = series[0];
	return {
		amount,
		line: zip
			? [
					`people with ${/^[AEIOU]/.test(d.name) ? "an" : "a"} ${d.name} address`,
					inside ? `${inside} inside the city limits` : null,
				]
					.filter(Boolean)
					.join(" · ")
			: "residents",
		...(series.length >= 3 && first && last
			? {
					trend: {
						values: series.map((s) => s.value),
						change,
						since: since.join(" "),
						basis: `residents inside the city limits, ${first.label}–${last.label}`,
					},
				}
			: {}),
		rows: AGAINST_STATE.flatMap((label) => {
			const row = d.compare.rows.find((r) => r.label === label);
			if (!row) return [];
			const most = Math.max(row.city.value, row.state.value, 1);
			return [
				{
					label,
					bars: [
						{
							who: d.name,
							display: row.city.display,
							share: row.city.value / most,
							own: true,
						},
						{
							who: d.compare.against,
							display: row.state.display,
							share: row.state.value / most,
							own: false,
						},
					],
				},
			];
		}),
		source: d.compare.source.name,
	};
}

// ─── after the sections: one rating of natural hazards ──────────────────────

export interface HazardView {
	/** FEMA's own word for the place as a whole: "Relatively Low". */
	overall: string;
	/** The hazards FEMA rates moderate or higher here, by name. */
	highest: string[];
	/** "FEMA National Risk Index, December 2025" */
	source: string;
}

const HAZARDS_NAMED = 3;
/** "Relatively Moderate" on FEMA's five steps. */
const MODERATE = 3;

export function cityHazards(d: City): HazardView | null {
	const h = d.hazards;
	if (!h) return null;
	return {
		overall: h.overall,
		// The rows come highest first.
		highest: h.rows
			.filter((r) => hazardLevel(r.rating) >= MODERATE)
			.slice(0, HAZARDS_NAMED)
			.map((r) => r.label),
		source: ["FEMA National Risk Index", h.version].filter(Boolean).join(", "),
	};
}
