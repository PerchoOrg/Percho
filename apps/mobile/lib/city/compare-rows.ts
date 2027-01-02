/**
 * What the city side-by-side says, tab by tab (phase1553): the community
 * side-by-side's form (`lib/community/compare-rows.ts`), filled from the
 * cities' own pages. PURE: city detail DTOs in, rows out.
 *
 * Owner, 2026-12-30: 「类似community层面的compare 现在设计一下area和city的
 * compare」; of the drawing, `/demos/compare-v9`, 「按照你建议的」.
 *
 *   Facts      each city's Facts, for and against
 *   Numbers    every measure once, a bar a city: Homes, Schools, Getting
 *              around, Work, People, Crime
 *   Life       photographs from the cities' films, one kind a row
 *   Cost       the month of owning the typical home
 *
 * It replaces phase402's five cards. A row is on one basis for every lane:
 * the middle sale where every city has one, else the Census value for all of
 * them (where neither covers them all, each city's own, said so: `priceBasis`);
 * the people in a city's ZIP codes, else those inside its limits. So a
 * city in Georgia stands beside one in Washington, whose sales are not on
 * file, by the same measure.
 */
import type { CityDetailDTO } from "@percho/shared/city";
import type { WorkPlace } from "@percho/shared/community-profile";
import { usdShort } from "@percho/shared/money";
import {
	CITY_PHOTO_KINDS,
	type CityPhotoKind,
	bestOfKind,
} from "@percho/shared/photo-kinds";
import { crimeSection } from "../community/compare-rows";
import type { PayPlace } from "../compare/pay";
import {
	type CompareRow,
	type CompareSection,
	type PhotoCell,
	bars,
	change,
	kept,
	whole,
} from "../compare/rows";
import { cityPrice } from "./sections";

/**
 * Two cities at least. At most five: a lane is no narrower than that, and it
 * is what the Saved tab lets you pick, so no pick is silently left out.
 */
export const CITY_COMPARE_MIN = 2;
export const CITY_COMPARE_MAX = 5;

/** A figure is said for two places or for none: one bar compares nothing. */
const NEED = 2;

type City = CityDetailDTO;

const statOf = (c: City, label: string) =>
	c.stats.find((s) => s.label.trim().toLowerCase() === label.toLowerCase())
		?.value;
/** "$1,948 · 2024" → 1948. */
const numberOf = (value: string | undefined): number | undefined => {
	const m = /\d[\d,]*(?:\.\d+)?/.exec(value ?? "");
	return m ? Number(m[0].replace(/,/g, "")) : undefined;
};

// ── what a home costs, on one basis for every lane ──────────────────────────

/**
 * The price every lane is told in: the middle sale, or the Census value. A
 * city with no film has sales and no Census value, and one in Washington the
 * other way round: side by side they have no basis in common, and each is told
 * in its own ("each"), with no lane marked, since a sale and a value are not
 * the same measure. Until phase1681 the first one's lane stood empty there.
 * A city with neither figure is left out of the choice.
 */
export function priceBasis(cities: readonly City[]): {
	basis: "sold" | "census" | "each";
	prices: (number | undefined)[];
} {
	const sold = cities.map((c) => c.price?.mid);
	const census = cities.map(
		(c) =>
			c.compare.rows.find((r) => /median home value/i.test(r.label))?.city
				.value,
	);
	const each = cities.map((_, i) => sold[i] ?? census[i]);
	const covers = (prices: readonly (number | undefined)[]) =>
		each.every((v, i) => v === undefined || prices[i] !== undefined);
	if (covers(sold)) return { basis: "sold", prices: sold };
	if (covers(census)) return { basis: "census", prices: census };
	return { basis: "each", prices: each };
}

const PRICE_UNIT = {
	sold: "median sold",
	census: "median value, Census",
	each: "median sold, or Census value",
} as const;

/** What the payment is worked on: the price above, the county's tax, no HOA. */
export function cityPayPlaces(
	cities: readonly City[],
): (PayPlace | undefined)[] {
	const { prices } = priceBasis(cities);
	return cities.map((c, i) => {
		const priceUsd = prices[i];
		const calc = cityPrice(c)?.calc;
		return priceUsd && calc
			? {
					priceUsd: Math.round(priceUsd / 1000) * 1000,
					taxRate: calc.taxRate,
					hoaMonthlyUsd: 0,
				}
			: undefined;
	});
}

// ── the drives ──────────────────────────────────────────────────────────────

/** A place more than one of the cities is driven from, each city's minutes to it. */
interface Drive {
	key: string;
	/** On its chip. */
	label: string;
	/** Under the row's name: "min to Buckhead". */
	unit: string;
	minutes: ({ min: number; max: number } | undefined)[];
}

const AIRPORT = /^(Hartsfield|Sea-Tac)|\bairport\b/i;
/** A station is each city's own nearest, not one place two cities share. */
const STATION = /^MARTA\b/;

/**
 * The places two or more of the cities have a drive to. The area's own
 * downtown and its airport are one place each whatever they are called, so
 * Alpharetta's drive to Downtown Atlanta stands beside Bothell's to Downtown
 * Seattle; any other place is itself.
 */
export function drivesOf(cities: readonly City[]): Drive[] {
	const found = new Map<
		string,
		{ names: Set<string>; minutes: Drive["minutes"] }
	>();
	cities.forEach((c, i) => {
		let downtown = false;
		for (const r of c.gettingAround) {
			const name = r.label.split(" · ")[0]?.trim() ?? r.label;
			if (!r.minutes || STATION.test(name)) continue;
			// A city's first downtown is its area's; Bellevue's is a place like any.
			const core = !downtown && name.startsWith("Downtown ");
			if (core) downtown = true;
			const key = core ? "downtown" : AIRPORT.test(name) ? "airport" : name;
			const at = found.get(key) ?? {
				names: new Set<string>(),
				minutes: cities.map(() => undefined),
			};
			at.names.add(name);
			at.minutes[i] = r.minutes;
			found.set(key, at);
		}
	});
	return [...found]
		.filter(([, d]) => d.minutes.filter(Boolean).length >= NEED)
		.map(([key, { names, minutes }]) => {
			const [only = key] = names;
			const label =
				key === "airport"
					? "Airport"
					: names.size > 1
						? "Downtown"
						: only.replace(/ Center$/, "");
			return {
				key,
				label,
				unit:
					key === "airport"
						? "min to the airport"
						: names.size > 1
							? "min to its downtown"
							: `min to ${label}`,
				minutes,
			};
		});
}

const middle = (m: { min: number; max: number } | undefined) =>
	m ? Math.round((m.min + m.max) / 2) : undefined;

/** The names of the buyer's places of work, as a city's drives are named. */
const WORK_KEY: Record<WorkPlace, string> = {
	downtown: "downtown",
	buckhead: "Buckhead",
	perimeter: "Perimeter Center",
	airport: "airport",
};

/** The buyer's own place of work; else the one most cities have, and differ on most. */
function driveFor(
	drives: readonly Drive[],
	picked: string | null,
	work: WorkPlace | null,
): Drive | undefined {
	const named = (key: string | null) => drives.find((d) => d.key === key);
	const spread = (d: Drive) => {
		const known = d.minutes.flatMap((m) => middle(m) ?? []);
		return known.length * 1000 + Math.max(...known) - Math.min(...known);
	};
	return (
		named(picked) ??
		named(work ? WORK_KEY[work] : null) ??
		[...drives].sort((a, b) => spread(b) - spread(a))[0]
	);
}

// ── Numbers ─────────────────────────────────────────────────────────────────

const LEVELS = [
	["elementary", "Elementary"],
	["middle", "Middle"],
	["high", "High"],
] as const;

/** "146K", "1.2M", "5,016": a count of people, short from ten thousand on. */
const people = (n: number) =>
	n >= 1_000_000
		? `${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")}M`
		: n >= 10_000
			? `${Math.round(n / 1000)}K`
			: whole(n);

/** Residents inside the city limits, 2010 to 2020, in percent. */
function growthOf(c: City): number | undefined {
	const at = (year: string) =>
		c.growth.series.find((s) => s.label === year)?.value;
	const from = at("2010");
	const to = at("2020");
	return from && to ? Math.round((to / from - 1) * 100) : undefined;
}

export function cityNumberSections(
	cities: readonly City[],
	buyer: {
		/** The drive's place, once the buyer has tapped one. */
		to?: string | null;
		work?: WorkPlace | null;
	} = {},
): CompareSection<string>[] {
	const { basis, prices } = priceBasis(cities);
	const homes = kept([
		bars({
			label: "Price",
			unit: PRICE_UNIT[basis],
			values: prices,
			show: usdShort,
			...(basis === "each"
				? { notes: (i) => [cities[i]?.price ? "sold" : "Census value"] }
				: { best: { end: "lo", gap: (v) => v * 0.05 } }),
			need: NEED,
		}),
		bars({
			label: "Rent",
			unit: "median, a month",
			values: cities.map((c) => numberOf(statOf(c, "Median rent"))),
			show: (v) => `$${whole(v)}`,
			best: { end: "lo", gap: (v) => v * 0.05 },
			need: NEED,
		}),
	]);

	const schools = kept(
		LEVELS.map(([level, label]) => {
			const cells = cities.map((c) => {
				const all = (c.allSchools ?? []).filter((s) => s.level === level);
				return all.length > 0
					? { top: all.filter((s) => s.share <= 10).length, of: all.length }
					: undefined;
			});
			return bars({
				label,
				values: cells.map((c) => (c ? c.top / c.of : undefined)),
				show: (v) => `${Math.round(v * 100)}%`,
				best: { end: "hi", gap: () => 0.1 },
				share: (v) => v,
				notes: (i) => {
					const c = cells[i];
					return c ? [`${c.top} of ${c.of}`] : undefined;
				},
				need: NEED,
			});
		}),
	);

	const drives = drivesOf(cities);
	const drive = driveFor(drives, buyer.to ?? null, buyer.work ?? null);
	const driven = drive
		? bars({
				label: "Drive",
				unit: drive.unit,
				values: drive.minutes.map(middle),
				show: String,
				best: { end: "lo", gap: () => 8 },
				notes: (i) => {
					const m = drive.minutes[i];
					if (!m) return undefined;
					return [m.min === m.max ? "all day" : `${m.min}–${m.max}`];
				},
			})
		: null;
	const around = kept([
		driven,
		bars({
			label: "Trip to work",
			unit: "min, average",
			values: cities.map((c) =>
				numberOf(
					statOf(c, "Average trip to work") ??
						c.gettingAround.find((r) => r.label === "Average trip to work")
							?.value,
				),
			),
			show: String,
			best: { end: "lo", gap: () => 3 },
			need: NEED,
		}),
	]);

	const employers = cities.map((c) => c.work?.employers?.rows[0]);
	const work = kept([
		employers.filter(Boolean).length >= NEED
			? {
					kind: "words",
					label: "Largest employer",
					cells: employers.map((e) =>
						e ? { name: e.name, sub: `${whole(e.people)} jobs` } : null,
					),
				}
			: null,
		bars({
			label: "Works from home",
			unit: "of residents",
			values: cities.map((c) => c.work?.residents?.home),
			show: (v) => `${Math.round(v)}%`,
			need: NEED,
		}),
	]);

	const zips = cities.map((c) =>
		numberOf(statOf(c, "People in its ZIP codes")),
	);
	const zipped = zips.every((z) => z !== undefined);
	const residents = kept([
		bars({
			label: "People",
			unit: zipped ? "in its ZIP codes" : "in the city limits",
			values: zipped
				? zips
				: cities.map((c) => numberOf(statOf(c, "Population"))),
			show: people,
			need: NEED,
		}),
		bars({
			label: "Growth",
			unit: "2010 to 2020",
			values: cities.map(growthOf),
			show: change,
			need: NEED,
		}),
	]);

	const crime = crimeSection(
		cities.filter((c) => c.violentCrime).length >= NEED
			? cities.map((c) => ({ city: c.name, crime: c.violentCrime }))
			: [],
	);
	return [
		{ title: "Homes", rows: homes },
		{ title: "Schools", aside: "in the state's top 10%", rows: schools },
		{
			title: "Getting around",
			rows: around,
			...(drive && driven
				? {
						drive: {
							to: drive.key,
							places: drives.map((d) => ({ key: d.key, label: d.label })),
						},
					}
				: {}),
		},
		{ title: "Work", rows: work },
		{ title: "People", rows: residents },
		crime,
	].filter((s) => s.rows.length > 0);
}

// ── Life ────────────────────────────────────────────────────────────────────

const KIND_WORD: Record<CityPhotoKind, string> = {
	downtown: "Downtown",
	eat: "Eat & shop",
	park: "Park",
	trail: "Trail",
	arts: "Arts & culture",
	market: "Market",
};
/** The kinds fewest pictures show choose first: a market is also a place to eat. */
const CHOOSE: readonly CityPhotoKind[] = [
	"market",
	"arts",
	"trail",
	"park",
	"downtown",
	"eat",
];
/** The film's chapters about a street of homes or a school are not the town's life. */
const NOT_LIFE = new Set(["homes", "schools"]);

type CityPhoto = NonNullable<City["photos"]>[number];

/** A photograph a kind, no place twice. */
function lifeOf(c: City): Partial<Record<CityPhotoKind, CityPhoto>> {
	const chapter = new Map(c.tourSegments.map((s) => [s.name, s.bucket]));
	let left = (c.photos ?? []).filter(
		(p) => !NOT_LIFE.has(chapter.get(p.name) ?? ""),
	);
	const out: Partial<Record<CityPhotoKind, CityPhoto>> = {};
	for (const kind of CHOOSE) {
		const best = bestOfKind(left, kind);
		if (!best) continue;
		out[kind] = best;
		left = left.filter((p) => p.name !== best.name);
	}
	return out;
}

/**
 * The cities' films by what they show, a row a kind that two or more have;
 * and who took the photographs drawn.
 */
export function cityLifeSection(
	cities: readonly City[],
): { rows: CompareRow[]; credits: string[] } | null {
	const lives = cities.map(lifeOf);
	const kinds = CITY_PHOTO_KINDS.filter(
		(k) => lives.filter((l) => l[k]).length >= NEED,
	);
	if (kinds.length === 0) return null;
	return {
		rows: kinds.map((k) => ({
			kind: "photos",
			label: KIND_WORD[k],
			cells: lives.map((l): PhotoCell | null => {
				const p = l[k];
				return p ? { url: p.thumbUrl, name: p.name } : null;
			}),
		})),
		credits: [
			...new Set(
				kinds.flatMap((k) => lives.flatMap((l) => l[k]?.credit ?? [])),
			),
		],
	};
}
