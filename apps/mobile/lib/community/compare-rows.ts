/**
 * What the community side-by-side says, tab by tab (phase1210). PURE:
 * detail DTOs in, rows out; `components/compare/CompareTabs.tsx` draws them.
 *
 * The screen the owner settled over eight drawings (`/demos/compare-v1` …
 * `-v8`, 2026-12-23). His words, in order: 「太长了 做成多个tab」, 「喜欢
 * tradeoff」, 「每一个tab尽量短 切中要害 / 能用图表的话不要纯文字」, 「价格等
 * 信息重复了？」, 「好多大绿点点 不好看」, 「facts 单独放第一个 then tradeoff,
 * community, homes」. So:
 *
 *   Facts      what research found about each place itself
 *   Trade-off  every measure once, a bar a place: Homes, Convenience, Schools
 *   Community  what the association shares
 *   Homes      what the first tab does not say, and a month of holding one
 *
 * A place is a lane, named once in a row that stays pinned. A measure is a
 * row: each lane's figure and a bar as long as the figure is large; the one
 * worth having — clear of the next by the gaps below — is marked. What every
 * place shares is said once. No figure is on two tabs, and no sentence reads
 * a row out again.
 *
 * It replaces the five cards of phase386 (`compare-visuals.ts`, which the
 * city side-by-side still fills): those drew a community's price from its
 * city's home value, its holding cost with HOA in one lane and not the next,
 * and "the closest of each kind" from the film's own stops.
 */
import {
	type CommunityFact,
	type CommunityProfile,
	HOME_AMENITIES,
	HOME_FEATURES,
	type HomeAmenity,
	type HomeFeature,
	type HomeKind,
	WORK_PLACES,
	type WorkPlace,
	communityPrice,
} from "@percho/shared/community-profile";
import { WORK_LABEL } from "@percho/shared/finder";
import { usdShort } from "@percho/shared/money";
import { rankShare } from "@percho/shared/rank-share";
import { milesOf, schoolName, schoolRanks } from "./explore";

/** The slice of a community's detail the screen reads. */
export interface RowCommunity {
	name: string;
	profile?: CommunityProfile;
}

/** What the buyer has told Search: a budget, and where they work. */
export interface CompareBuyer {
	budget?: { min: number | null; max: number | null } | null;
	work?: WorkPlace | null;
}

/** One lane of a measure. */
export interface BarCell {
	/** As printed: "$900K", "3,878", "Top 1%". */
	value: string;
	/** How much of the lane the bar fills, 0–1. */
	share: number;
	/** The one worth having, when it is clear of the next. */
	best: boolean;
	/** A name under the bar: the grocery, the school. */
	note?: string;
	/** Where the buyer's budget falls in what sold here. */
	you?: string;
}

export type CompareRow =
	| {
			kind: "bars";
			label: string;
			/** What the figures count, said once under the label: "sq ft". */
			unit?: string;
			cells: (BarCell | null)[];
	  }
	/** Every place has the same: said once. */
	| { kind: "same"; label: string; unit?: string; value: string }
	/** Words, or yes and no. */
	| {
			kind: "words";
			label: string;
			unit?: string;
			cells: (string | boolean | null)[];
	  };

export interface CompareSection {
	title: string;
	rows: CompareRow[];
	/** Set on the section whose first row is a drive: the place of work it is to. */
	work?: WorkPlace;
}

// ── which end stands out ────────────────────────────────────────────────────

/**
 * The lowest and the highest of a row, each only when clear of the next by
 * `gap(next)`. Two places with a figure at least: one figure leads nothing.
 */
export function ends(
	values: readonly (number | undefined)[],
	gap: (next: number) => number,
): { lo: number | null; hi: number | null } {
	const known = values
		.map((v, i) => ({ v, i }))
		.filter((x): x is { v: number; i: number } => x.v !== undefined)
		.sort((a, b) => a.v - b.v);
	const [first, second] = known;
	const last = known[known.length - 1];
	const before = known[known.length - 2];
	if (!first || !second || !last || !before) return { lo: null, hi: null };
	return {
		lo: second.v - first.v >= gap(second.v) ? first.i : null,
		hi: last.v - before.v >= gap(last.v) ? last.i : null,
	};
}

/**
 * How far apart two places must be for one to be named. The drive's is the
 * commute method's own error at the ninetieth place (`community:commute`).
 */
const GAP = {
	price: (v: number) => v * 0.05,
	sqft: (v: number) => v * 0.1,
	lot: (v: number) => Math.max(0.05, v * 0.25),
	built: () => 5,
	dues: () => 50,
	drive: () => 8,
	miles: () => 0.5,
	hospital: () => 1,
	share: () => 5,
	month: () => 50,
};

const max = (values: readonly (number | undefined)[]): number =>
	Math.max(0, ...values.filter((v): v is number => v !== undefined));

/** A row of figures with their bars: `end` is the one worth having. */
function bars(
	label: string,
	unit: string | undefined,
	values: readonly (number | undefined)[],
	show: (v: number) => string,
	gap: (next: number) => number,
	end: "lo" | "hi",
	extra?: (i: number) => Partial<BarCell> | undefined,
): CompareRow | null {
	if (!values.some((v) => v !== undefined)) return null;
	const top = max(values);
	const stands = ends(values, gap)[end];
	const cells = values.map((v, i): BarCell | null => {
		if (v === undefined) return null;
		return {
			value: show(v),
			share: top > 0 ? v / top : 0,
			best: stands === i,
			...extra?.(i),
		};
	});
	return collapse({ kind: "bars", label, ...(unit ? { unit } : {}), cells });
}

/** A row every place answers the same is said once. */
function collapse(row: CompareRow): CompareRow {
	if (row.kind === "bars") {
		const [first] = row.cells;
		const same =
			row.cells.length > 1 &&
			first !== null &&
			first !== undefined &&
			row.cells.every(
				(c) => c !== null && c.value === first.value && !c.note && !c.you,
			);
		return same && first
			? {
					kind: "same",
					label: row.label,
					...(row.unit ? { unit: row.unit } : {}),
					value: first.value,
				}
			: row;
	}
	if (row.kind === "words") {
		const [first] = row.cells;
		const same =
			row.cells.length > 1 &&
			typeof first === "string" &&
			row.cells.every((c) => c === first);
		return same && typeof first === "string"
			? {
					kind: "same",
					label: row.label,
					...(row.unit ? { unit: row.unit } : {}),
					value: first,
				}
			: row;
	}
	return row;
}

const kept = (rows: readonly (CompareRow | null)[]): CompareRow[] =>
	rows.filter((r): r is CompareRow => r !== null);

const whole = (n: number): string => Math.round(n).toLocaleString("en-US");
const five = (n: number): number => Math.round(n / 5) * 5;

// ── the buyer ───────────────────────────────────────────────────────────────

/**
 * The place of work the drive row is to: the buyer's, else the one the
 * compared places differ on most — a row all agree on says nothing.
 */
export function workFor(
	communities: readonly RowCommunity[],
	buyer?: CompareBuyer,
): WorkPlace {
	if (buyer?.work) return buyer.work;
	let best: WorkPlace = "perimeter";
	let spread = -1;
	for (const place of WORK_PLACES) {
		const rush = communities.flatMap((c) => {
			const d = c.profile?.commute?.to[place];
			return d ? [d.rush] : [];
		});
		if (rush.length < 2) continue;
		const s = Math.max(...rush) - Math.min(...rush);
		if (s > spread) {
			spread = s;
			best = place;
		}
	}
	return best;
}

/**
 * Where a budget falls in what sold in a place — the tenth, middle and
 * ninetieth sale. Null when the place has no range or the budget no end.
 */
export function budgetFit(
	range: CommunityProfile["priceRange"],
	budget: CompareBuyer["budget"],
): string | null {
	if (!range || !budget || (budget.min === null && budget.max === null))
		return null;
	const lo = budget.min ?? 0;
	const hi = budget.max ?? Number.POSITIVE_INFINITY;
	if (hi < range.lo) return "below what sells";
	if (lo > range.hi) return "above what sells";
	if (lo <= range.lo && hi >= range.hi) return "any home";
	if (lo <= range.mid && range.mid <= hi) return "the typical home";
	return hi < range.mid ? "the lower end" : "the upper end";
}

// ── Trade-off ───────────────────────────────────────────────────────────────

/** "Publix Super Market at Abbotts Village at Ocee" → "Publix". */
function shortPlace(name: string): string {
	return name
		.replace(/ Super Market.*$/, "")
		.replace(/ Elementary School$/, " Elementary")
		.replace(/ Middle School$/, " Middle")
		.replace(/ High School$/, " High")
		.replace(/ Hospital$/, "");
}

function hospitalOf(
	c: RowCommunity,
): { name: string; miles: number } | undefined {
	const row = c.profile?.safety?.rows.find((r) => r.label === "Hospital");
	const miles = milesOf(row?.note);
	return row && miles !== null ? { name: row.name, miles } : undefined;
}

const SCHOOL_LEVELS = ["Elementary", "Middle", "High"] as const;

/**
 * Every measure once, a bar a place, in three parts: the homes, getting
 * about, the schools.
 */
export function tradeoffSections(
	communities: readonly RowCommunity[],
	work: WorkPlace,
	buyer?: CompareBuyer,
): CompareSection[] {
	const profiles = communities.map((c) => c.profile);
	const facts = profiles.map((p) => p?.homeFacts);

	const price = profiles.map((p) => (p ? communityPrice(p)?.mid : undefined));
	const homes = kept([
		bars("Price", "median sold", price, usdShort, GAP.price, "lo", (i) => {
			const fit = budgetFit(profiles[i]?.priceRange, buyer?.budget);
			return fit ? { you: `Yours: ${fit}` } : undefined;
		}),
		bars(
			"Home size",
			"sq ft",
			facts.map((f) => f?.sqft?.mid),
			whole,
			GAP.sqft,
			"hi",
		),
		bars(
			"Lot",
			"acres",
			facts.map((f) => f?.lotAcres?.mid),
			(v) => String(v),
			GAP.lot,
			"hi",
		),
		bars(
			"Built",
			"typical year",
			facts.map((f) => f?.built?.mid),
			(v) => String(v),
			GAP.built,
			"hi",
			// A year is not a length: the bar is how new, over half a century.
			(i) => {
				const y = facts[i]?.built?.mid;
				return y === undefined
					? undefined
					: { share: Math.min(1, Math.max(0.05, (y - 1970) / 56)) };
			},
		),
		bars(
			"HOA fee",
			"a month",
			facts.map((f) => f?.duesMonthly),
			(v) => `$${five(v)}`,
			GAP.dues,
			"lo",
		),
	]);

	const near = (kind: "groceries" | "park") =>
		profiles.map((p) => p?.nearest?.find((n) => n.kind === kind));
	const hospitals = communities.map(hospitalOf);
	const distance = (
		label: string,
		found: readonly ({ name: string; miles: number } | undefined)[],
		gap: (next: number) => number,
	) =>
		bars(
			label,
			"miles",
			found.map((f) => f?.miles),
			(v) => String(v),
			gap,
			"lo",
			(i) => {
				const f = found[i];
				return f ? { note: shortPlace(f.name) } : undefined;
			},
		);
	const convenience = kept([
		bars(
			buyer?.work ? "Your drive" : "Rush drive",
			`min to ${WORK_LABEL[work]}`,
			profiles.map((p) => p?.commute?.to[work]?.rush),
			(v) => String(v),
			GAP.drive,
			"lo",
		),
		distance("Groceries", near("groceries"), GAP.miles),
		distance("A park", near("park"), GAP.miles),
		distance("Hospital", hospitals, GAP.hospital),
	]);

	const ranks = profiles.map((p) => schoolRanks(p?.ranks));
	const schools = kept([
		...SCHOOL_LEVELS.map((level) => {
			const rows = ranks.map((rs) => rs.find((r) => r.label === level));
			const shares = rows.map((r) => (r ? rankShare(r) : undefined));
			if (!shares.some((s) => s !== undefined)) return null;
			const stands = ends(shares, GAP.share).lo;
			return collapse({
				kind: "bars",
				label: level,
				unit: "in Georgia",
				cells: rows.map((r, i): BarCell | null => {
					const share = shares[i];
					if (!r || share === undefined) return null;
					return {
						value: `Top ${share}%`,
						share: (100 - share) / 100,
						best: stands === i,
						note: shortPlace(schoolName(r)),
					};
				}),
			});
		}),
		profiles.some((p) => p?.schoolDistrict)
			? collapse({
					kind: "words",
					label: "District",
					cells: profiles.map((p) => p?.schoolDistrict ?? null),
				})
			: null,
	]);

	return [
		{ title: "Homes", rows: homes },
		{ title: "Convenience", rows: convenience, work },
		{ title: "Schools", rows: schools },
	].filter((s) => s.rows.length > 0);
}

// ── Community ───────────────────────────────────────────────────────────────

export const AMENITY_WORD: Record<HomeAmenity, string> = {
	pool: "Pool",
	clubhouse: "Clubhouse",
	tennis: "Tennis",
	playground: "Playground",
	pickleball: "Pickleball",
	gated: "Gate",
	golf: "Golf",
	lake: "Lake",
	fitness: "Fitness",
	trails: "Trails",
	dogpark: "Dog park",
};

/**
 * What each association shares: what all have, in one line, then a row a
 * thing that some have. Null when no place's sales name anything.
 */
export function communitySection(
	communities: readonly RowCommunity[],
): { shared: string[]; rows: CompareRow[] } | null {
	const has = (c: RowCommunity, a: HomeAmenity) =>
		c.profile?.homeFacts?.amenities.includes(a) ?? false;
	const any = HOME_AMENITIES.filter((a) => communities.some((c) => has(c, a)));
	if (any.length === 0) return null;
	const all = any.filter((a) => communities.every((c) => has(c, a)));
	return {
		shared: all.map((a) => AMENITY_WORD[a]),
		rows: any
			.filter((a) => !all.includes(a))
			.map((a) => ({
				kind: "words",
				label: AMENITY_WORD[a],
				cells: communities.map((c) =>
					c.profile?.homeFacts ? has(c, a) : null,
				),
			})),
	};
}

// ── Homes ───────────────────────────────────────────────────────────────────

const KIND_WORD: Record<HomeKind, string> = {
	house: "Houses",
	townhome: "Townhomes",
	condo: "Condos",
};
const FEATURE_WORD: Record<HomeFeature, string> = {
	mainBedroom: "Main-level bedroom",
	basement: "Basement",
	garage3: "Three-car garage",
};

/** What the homes are, beyond the first tab's figures. */
export function homesSection(
	communities: readonly RowCommunity[],
): CompareRow[] {
	const facts = communities.map((c) => c.profile?.homeFacts);
	const features = HOME_FEATURES.filter((f) =>
		facts.some((x) => x?.features?.includes(f)),
	);
	return kept([
		facts.some((f) => f && f.kinds.length > 0)
			? collapse({
					kind: "words",
					label: "Type",
					cells: facts.map((f) =>
						f && f.kinds.length > 0
							? f.kinds.map((k) => KIND_WORD[k]).join(", ")
							: null,
					),
				})
			: null,
		facts.some((f) => f?.beds)
			? collapse({
					kind: "words",
					label: "Bedrooms",
					cells: facts.map((f) =>
						f?.beds
							? f.beds.lo === f.beds.hi
								? String(f.beds.lo)
								: `${f.beds.lo} – ${f.beds.hi}`
							: null,
					),
				})
			: null,
		...features.map(
			(feature): CompareRow => ({
				kind: "words",
				label: FEATURE_WORD[feature],
				unit: "most homes",
				cells: facts.map((f) =>
					f?.features ? f.features.includes(feature) : null,
				),
			}),
		),
	]);
}

/** A month of holding the typical home, before the mortgage. */
export interface MonthCost {
	tax: number;
	hoa: number;
	utilities: number;
	total: number;
}

/**
 * One basis for every place: the county's tax rate on the community's own
 * middle sale, its HOA fee, the county's utilities. Undefined when the
 * profile lacks the price or the county's figures.
 */
export function monthOf(
	profile: CommunityProfile | undefined,
): MonthCost | undefined {
	const price = profile ? communityPrice(profile)?.mid : undefined;
	const rows = profile?.homeValue?.holding?.rows;
	if (price === undefined || !rows) return undefined;
	const taxRow = rows.find((r) => r.label === "Property tax");
	const rate = Number(/([\d.]+)%/.exec(taxRow?.note ?? "")?.[1]);
	if (!(rate > 0)) return undefined;
	const tax = Math.round(((rate / 100) * price) / 12);
	const hoa = Math.round(profile?.homeFacts?.duesMonthly ?? 0);
	const utilities = rows
		.filter((r) => r.label !== "Property tax" && r.label !== "HOA dues")
		.reduce((a, r) => a + r.usd, 0);
	return { tax, hoa, utilities, total: tax + hoa + utilities };
}

/** The months side by side, and the lowest when it is clear of the next. */
export function monthSection(
	communities: readonly RowCommunity[],
): { months: (MonthCost | undefined)[]; best: number | null } | null {
	const months = communities.map((c) => monthOf(c.profile));
	if (!months.some((m) => m !== undefined)) return null;
	return {
		months,
		best: ends(
			months.map((m) => m?.total),
			GAP.month,
		).lo,
	};
}

/** "$1,080": a month's total as printed. */
export function monthWords(total: number): string {
	return `$${whole(five(total))}`;
}

// ── Facts ───────────────────────────────────────────────────────────────────

export interface PlaceFacts {
	good: readonly CommunityFact[];
	watch: readonly CommunityFact[];
}

const NO_FACTS: PlaceFacts = { good: [], watch: [] };

/** A place's researched lines; two empty lists where none are on file. */
export function factsOf(profile: CommunityProfile | undefined): PlaceFacts {
	return profile?.facts ?? NO_FACTS;
}

/** Where a fact comes from, as printed: the page's host, or Percho's own research. */
export function factSource(source: string): string {
	if (!/^https?:\/\//.test(source)) return "Percho research";
	return source.replace(/^https?:\/\/(www\.)?/, "").split("/")[0] ?? source;
}
