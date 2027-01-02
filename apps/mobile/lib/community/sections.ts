/**
 * What each section of a community's Explore page says (phase1540): Price,
 * Homes, Community, Schools, Convenience, Getting around, Crime.
 *
 * The page was a grid of small tiles, one figure each, the rest behind a tap
 * (phase1083). Owner, 2026-12-30: 「buyer 不会去点每一个数字，所以 … 不要把重要
 * 的信息 … 隐藏起来。要用生动的形式展现出来」, 「左右左右的这个形式不好，还是每
 * 一个 section 讲一件事情」 — so a section is a card of its own that shows what
 * it has, and nothing on it waits for a tap. The seven and their forms are the
 * ones he chose on `/demos/explore-content-v6` (「按照你的建议」).
 *
 * Pure: `components/community/ExploreSections.tsx` only draws what these
 * return. A section with nothing behind it is null and is not drawn. A figure
 * that a feed card also prints is read from what the card reads (the middle
 * of its sales or its city's, `rankShare`, the dues by the month) — his rule:
 * 「卡片和页面的数据来源要统一」.
 */
import type { CityDetailDTO } from "@percho/shared/city";
import {
	type CommunityHomeFacts,
	type CommunityProfile,
	type HomeAmenity,
	type HomeFeature,
	type HomeKind,
	NEAREST_KINDS,
	type NearestKind,
	WORK_PLACES,
	type WorkPlace,
} from "@percho/shared/community-profile";
import { usdShort } from "@percho/shared/money";
import type { PriceLine, PriceTrend } from "@percho/shared/price-trend";
import { rankShare } from "@percho/shared/rank-share";
import { rankState } from "@percho/shared/school-grade";
import type { TourSegment } from "@percho/shared/tour-buckets";
import type { CommunityPhotoDTO, PoliceCrime } from "./detail-dto";
import { milesOf, schoolRanks } from "./explore";
import { taxRateOf } from "./payment";

/** The city's reported crime, as the server sends it with a community. */
export type CityCrime = NonNullable<CityDetailDTO["violentCrime"]> &
	Partial<Pick<PoliceCrime, "level" | "place">>;

// ─── price ──────────────────────────────────────────────────────────────────

/**
 * The Price section of all three pages — a community's, a city's, a metro
 * area's — in one form (phase1596; owner, 2026-12-31: 「有些只有一个数字 有些是
 * 数字和每月支出和计算机 我想统一这一个部分」): a figure and what it is, how it has
 * moved, and a month of owning a home at it.
 */
export interface PriceView {
	/** "$694K – $1.9M", or one figure where there is no range. */
	amount: string;
	/** What the amount is: "What homes here sold for". */
	line: string;
	/** What homes have cost month by month, where it is known. */
	trend?: PriceTrend;
	/** What the payment calculator starts from; absent where no price is a number. */
	calc?: {
		priceUsd: number;
		taxRate: number;
		hoaMonthlyUsd: number;
	};
}

/** The newest price of a line, for a place with no other figure. */
export const newest = (line: PriceLine | undefined): number | undefined => {
	const k = line?.k[line.k.length - 1];
	return k ? k * 1000 : undefined;
};

/** Whose the lines are: a community's own are FMLS's sales, the rest Zillow's. */
export const trendSource = (trend: PriceTrend): string =>
	[trend.own ? "FMLS" : null, trend.area ? "Zillow" : null]
		.filter(Boolean)
		.join(", ");

export function priceSection(
	profile: CommunityProfile,
	trend?: PriceTrend,
): PriceView | null {
	const { priceRange, cityPrice, estimate, homeValue, homeFacts, salesOf } =
		profile;
	const where = salesOf ? `across ${salesOf}` : "here";
	const value = homeValue?.series[homeValue.series.length - 1]?.value;
	const said: { amount: string; line: string } | null = priceRange
		? {
				amount:
					priceRange.lo === priceRange.hi
						? usdShort(priceRange.mid)
						: `${usdShort(priceRange.lo)} – ${usdShort(priceRange.hi)}`,
				line:
					priceRange.basis === "sold"
						? [
								// One sale is no "homes", and its price no range.
								priceRange.count === 1
									? `1 home sold ${where} in two years`
									: `What homes ${where} sold for`,
								estimate?.label.includes("asking")
									? `asking now about ${estimate.display}`
									: null,
							]
								.filter(Boolean)
								.join(" · ")
						: `What homes ${where} are asking`,
			}
		: cityPrice
			? {
					amount: usdShort(cityPrice.mid),
					line: `${cityPrice.city}'s median price`,
				}
			: estimate
				? { amount: estimate.display, line: estimate.label }
				: homeValue
					? { amount: homeValue.display, line: "typical home value" }
					: null;
	if (!said) return null;
	const priceUsd = priceRange?.mid ?? cityPrice?.mid ?? value;
	return {
		...said,
		...(trend ? { trend } : {}),
		...(priceUsd
			? {
					calc: {
						priceUsd: Math.round(priceUsd / 1000) * 1000,
						taxRate: taxRateOf(homeValue),
						hoaMonthlyUsd: homeFacts?.duesMonthly ?? 0,
					},
				}
			: {}),
	};
}

/**
 * A smooth line through the points, as an SVG path: each stretch a cubic whose
 * handles lie a sixth of the way along its neighbours (owner, 2026-12-30, of a
 * line drawn point to point: 「那条曲线不够顺滑」).
 */
export function smoothPath(points: readonly (readonly [number, number])[]) {
	const f = (n: number) => n.toFixed(1);
	return points
		.map((p, i) => {
			if (i === 0) return `M${f(p[0])},${f(p[1])}`;
			const b = points[i - 1] ?? p;
			const a = points[i - 2] ?? b;
			const d = points[i + 1] ?? p;
			return `C${f(b[0] + (p[0] - a[0]) / 6)},${f(b[1] + (p[1] - a[1]) / 6)} ${f(p[0] - (d[0] - b[0]) / 6)},${f(p[1] - (d[1] - b[1]) / 6)} ${f(p[0])},${f(p[1])}`;
		})
		.join("");
}

/** The values as points in a box, the lowest a little off its floor. */
export function sparkPoints(
	values: readonly number[],
	width: number,
	height: number,
): [number, number][] {
	const lo = Math.min(...values) * 0.92;
	const hi = Math.max(...values) * 1.03;
	const span = hi - lo || 1;
	const step = values.length > 1 ? width / (values.length - 1) : 0;
	return values.map((v, i) => [
		i * step,
		4 + (height - 4) * (1 - (v - lo) / span),
	]);
}

// ─── homes ──────────────────────────────────────────────────────────────────

export type SectionIcon =
	| "tag"
	| "home"
	| "users"
	| "school"
	| "pin"
	| "car"
	| "report"
	| "area"
	| "bed"
	| "lot"
	| "road"
	| "work"
	| "shop"
	| "city"
	| "plane"
	// A city's and a metro area's sections (phase1551).
	| "star"
	| "box"
	| "pill"
	| "cross"
	| "train"
	| "next"
	| "storm"
	| "map"
	| "sun";

export interface HomesView {
	stats: { icon: SectionIcon; figure: string; unit?: string; label: string }[];
	chips: string[];
}

const KINDS: Record<HomeKind, string> = {
	house: "houses",
	townhome: "townhomes",
	condo: "condos",
};
const FEATURES: Record<HomeFeature, string> = {
	mainBedroom: "Main-level bedroom",
	basement: "Basement",
	garage3: "Three-car garage",
};

/** "3,900": a size as every screen prints it, to the hundred. */
export const sqftWords = (sqft: number): string =>
	(Math.round(sqft / 100) * 100).toLocaleString("en-US");
/** "0.4", "0.08": a lot under a tenth of an acre keeps its second decimal. */
export const lotWords = (acres: number): string =>
	acres < 0.1 ? acres.toFixed(2) : acres.toFixed(1);

export function homesSection(
	facts: CommunityHomeFacts | undefined,
): HomesView | null {
	if (!facts) return null;
	const { sqft, beds, lotAcres, built, kinds } = facts;
	const stats: HomesView["stats"] = [];
	if (sqft)
		stats.push({
			icon: "area",
			figure: sqftWords(sqft.mid),
			unit: "sq ft",
			label: "typical home",
		});
	if (beds)
		stats.push({
			icon: "bed",
			figure:
				Math.round(beds.lo) === Math.round(beds.hi)
					? String(Math.round(beds.lo))
					: `${Math.round(beds.lo)}–${Math.round(beds.hi)}`,
			label: "bedrooms",
		});
	if (lotAcres)
		stats.push({
			icon: "lot",
			figure: lotWords(lotAcres.mid),
			unit: "acre",
			label: "typical lot",
		});
	const [only, ...others] = kinds.map((k) => KINDS[k]);
	const chips = [
		// One kind is all there is; more than one, a chip each.
		...(only && others.length === 0
			? [`All ${only}`]
			: kinds.map((k) => KINDS[k].charAt(0).toUpperCase() + KINDS[k].slice(1))),
		built
			? Math.round(built.lo) === Math.round(built.hi)
				? `Built ${Math.round(built.lo)}`
				: `Built ${Math.round(built.lo)}–${Math.round(built.hi)}`
			: null,
		...(facts.features ?? []).map((f) => FEATURES[f]),
	].filter((c): c is string => !!c);
	return stats.length > 0 || chips.length > 0 ? { stats, chips } : null;
}

// ─── community ──────────────────────────────────────────────────────────────

export interface CommunityView {
	/** The head's corner: "HOA $80 a month". */
	dues?: string;
	/** The community's own places as its film shows them; two or more, or none. */
	photos: { url: string; label: string }[];
	/** What the dues cover, in research's words: "The lake is yours. The pool is a club." */
	line?: string;
	/** What the association shares, where research has no line for it. */
	chips: string[];
}

const AMENITIES: Record<HomeAmenity, string> = {
	pool: "Pool",
	clubhouse: "Clubhouse",
	tennis: "Tennis",
	playground: "Playground",
	pickleball: "Pickleball",
	gated: "Gated",
	golf: "Golf",
	lake: "Lake",
	fitness: "Fitness",
	trails: "Trails",
	dogpark: "Dog park",
};
/** A place of the community's own, in a word. */
const OWN_PLACE: Record<string, string> = {
	"Walking Trails": "Trails",
	"Golf Course": "Golf",
	"Fitness Center": "Fitness",
	"Tennis Courts": "Tennis",
};
/** Not something the community has: its gate, its streets, a catch-all. */
const NOT_A_PLACE = new Set(["", "Entrance", "Neighborhood", "Amenities"]);
const STRIP = 5;

export function communitySection(
	profile: CommunityProfile,
	photos: readonly CommunityPhotoDTO[] | undefined,
	name: string,
): CommunityView | null {
	const own: CommunityView["photos"] = [];
	for (const p of photos ?? []) {
		if (milesOf(p.distance) !== 0) continue;
		const said = p.name.replace(name, "").trim();
		const label = OWN_PLACE[said] ?? said;
		if (NOT_A_PLACE.has(label) || own.some((o) => o.label === label)) continue;
		own.push({ url: p.thumbUrl, label });
	}
	const monthly = profile.homeFacts?.duesMonthly;
	const line = profile.dues?.headline;
	const view: CommunityView = {
		...(monthly ? { dues: `HOA $${Math.round(monthly / 5) * 5} a month` } : {}),
		photos: own.length >= 2 ? own.slice(0, STRIP) : [],
		...(line ? { line } : {}),
		chips: line
			? []
			: (profile.homeFacts?.amenities ?? []).map((a) => AMENITIES[a]),
	};
	return view.dues ||
		view.photos.length > 0 ||
		view.line ||
		view.chips.length > 0
		? view
		: null;
}

// ─── schools ────────────────────────────────────────────────────────────────

export interface SchoolsView {
	/** "Georgia": the schools each is ranked among. */
	state: string;
	schools: {
		/** The ring's fill, 0–100. */
		fill: number;
		/** "1%": the ring's figure, under "Top". */
		share: string;
		/** "Webb Bridge"; "Two schools" where two serve the community. */
		name: string;
		/** "Middle" */
		level: string;
		/** "#7 of 472" */
		rank: string;
	}[];
}

export function schoolsSection(
	ranks: CommunityProfile["ranks"],
): SchoolsView | null {
	const rows = schoolRanks(ranks);
	if (rows.length === 0) return null;
	return {
		state: rankState(rows[0]?.of),
		schools: rows.map((r) => {
			const share = rankShare(r);
			const note = r.note?.trim() ?? "";
			const count = /\d[\d,]*/.exec(r.of)?.[0];
			return {
				fill: 100 - share,
				share: `${share}%`,
				name: /^[a-z]/.test(note)
					? "Two schools"
					: note.replace(/ (HS|MS|ES)$/, "") || r.label,
				level: r.label,
				// Two schools in one row are "#3 · #6"; on one line, "#3 and #6".
				rank: count ? `${r.rank.replace(" · ", " and ")} of ${count}` : r.rank,
			};
		}),
	};
}

// ─── convenience ────────────────────────────────────────────────────────────

/** An everyday kind and the places of it: "Groceries", "Publix, 0.8 mi". */
export interface KindRow {
	kind: string;
	icon: SectionIcon;
	names: string;
}

const NEAR_KIND: Record<NearestKind, Omit<KindRow, "names">> = {
	groceries: { kind: "Groceries", icon: "shop" },
	pharmacy: { kind: "Pharmacy", icon: "pill" },
	park: { kind: "Park", icon: "lot" },
	library: { kind: "Library", icon: "school" },
};

export interface ConvenienceView {
	/** The head's corner: "miles from Windward". */
	from: string;
	/** Places outside the community that its film shows, nearest first. */
	places: { url: string; name: string; kind: string; miles: number }[];
	/** A place with no film (phase1682): the nearest of each everyday kind. */
	rows?: KindRow[];
	/** "Trader Joe's is 1.4 mi away, Emory Johns Creek Hospital 4.2 mi." */
	line?: string;
}

/** `intent_bucket` → the word under a place's name. */
const PLACE_KIND: Record<string, string> = {
	outdoor: "Park",
	dining: "Dining",
	shopping: "Shops",
	kids: "For kids",
	fitness: "Fitness",
	nightlife: "Night out",
	waterfront: "Waterfront",
	daily_errands: "Errands",
	pets: "Dogs",
	healthcare: "Hospital",
};

/** "Whole Foods Market at Avalon" → "Whole Foods Market": a name that fits under a photo. */
const shortName = (name: string) =>
	(name.split(/ at | - |, | \(/)[0] ?? name).trim();

export function convenienceSection(
	profile: CommunityProfile,
	photos: readonly CommunityPhotoDTO[] | undefined,
	segments: readonly TourSegment[] | undefined,
	name: string,
): ConvenienceView | null {
	const bucket = new Map((segments ?? []).map((s) => [s.name, s.bucket]));
	const places: ConvenienceView["places"] = [];
	for (const p of photos ?? []) {
		const miles = milesOf(p.distance);
		const kind = bucket.get(p.name);
		// Schools have a section of their own.
		if (miles === null || miles <= 0 || kind === "schools") continue;
		const short = shortName(p.name);
		if (!short || places.some((o) => o.name === short)) continue;
		places.push({
			url: p.thumbUrl,
			name: short,
			kind: PLACE_KIND[kind ?? ""] ?? "",
			miles,
		});
	}
	places.sort((a, b) => a.miles - b.miles);
	const from = `miles from ${name.length > 14 ? "here" : name}`;
	const groceries = profile.nearest?.find((n) => n.kind === "groceries");
	const hospital = profile.safety?.rows.find((r) => r.label === "Hospital");
	const hospitalMiles = milesOf(hospital?.note);
	if (places.length === 0 && (profile.nearest?.length ?? 0) > 1) {
		const row = (name: string, miles: number) =>
			`${shortName(name)}, ${miles} mi`;
		const rows: KindRow[] = NEAREST_KINDS.flatMap((kind) => {
			const at = profile.nearest?.find((n) => n.kind === kind);
			return at ? [{ ...NEAR_KIND[kind], names: row(at.name, at.miles) }] : [];
		});
		if (hospital && hospitalMiles !== null)
			rows.push({
				kind: "Hospital",
				icon: "cross",
				names: row(hospital.name, hospitalMiles),
			});
		return { from, places, rows };
	}
	const near = [
		groceries
			? { name: shortName(groceries.name), miles: groceries.miles }
			: null,
		hospital && hospitalMiles !== null
			? { name: hospital.name, miles: hospitalMiles }
			: null,
	].filter((n): n is { name: string; miles: number } => !!n);
	const [first, second] = near;
	const line = first
		? `${first.name} is ${first.miles} mi away${second ? `, ${second.name} ${second.miles} mi` : ""}.`
		: null;
	if (places.length === 0 && !line) return null;
	return {
		from,
		places: places.slice(0, STRIP),
		...(line ? { line } : {}),
	};
}

// ─── getting around ─────────────────────────────────────────────────────────

export interface RouteView {
	stops: {
		icon: SectionIcon;
		minutes: number;
		/** "GA-400", "Perimeter" */
		name: string;
	}[];
}

const WORK: Record<WorkPlace, { icon: SectionIcon; name: string }> = {
	perimeter: { icon: "work", name: "Perimeter" },
	buckhead: { icon: "shop", name: "Buckhead" },
	downtown: { icon: "city", name: "Downtown" },
	airport: { icon: "plane", name: "Airport" },
};

export function routeSection(profile: CommunityProfile): RouteView | null {
	const { highway, commute } = profile;
	const stops: RouteView["stops"] = [];
	const ramp = highway ? Number.parseInt(highway.display, 10) : Number.NaN;
	if (highway && Number.isFinite(ramp))
		stops.push({
			icon: "road",
			minutes: ramp,
			name: highway.label.replace(/^to /, ""),
		});
	const drives = WORK_PLACES.flatMap((place) => {
		const drive = commute?.to[place];
		return drive ? [{ ...WORK[place], minutes: drive.offPeak }] : [];
	});
	// The route reads left to right, the nearest first.
	drives.sort((a, b) => a.minutes - b.minutes);
	stops.push(...drives);
	return stops.length > 0 ? { stops } : null;
}

// ─── crime ──────────────────────────────────────────────────────────────────

export interface CrimeView {
	/** The head's corner: "all of Alpharetta, 2025". */
	scope: string;
	/** The city first, then what it stands beside; `share` is the bar, 0–1. */
	rows: { who: string; rate: number; share: number; own: boolean }[];
	/** "Whole city, not Windward alone · source: FBI" */
	note: string;
}

/**
 * Violent crime for each 100,000 residents beside the state's and the
 * country's — what the police who serve the community reported to the FBI,
 * never a word of ours for it (owner, 2026-12-29: 「不要去主观评价安全性的高低，
 * 给真实的数据」). No community has a figure of its own, so the card says whose
 * it is: its city's, or the county force's outside a city's limits (phase1563).
 */
export function crimeSection(
	crime: CityCrime | undefined,
	city: string,
	name: string,
): CrimeView | null {
	const who = crime?.place ?? city;
	if (!crime || !who) return null;
	const county = crime.level === "county";
	const all = [
		{ who, rate: crime.rate, own: true },
		{ who: crime.against, rate: crime.stateRate, own: false },
		...(crime.usRate ? [{ who: "U.S.", rate: crime.usRate, own: false }] : []),
	];
	const most = Math.max(...all.map((r) => r.rate), 1);
	return {
		scope: county ? String(crime.year) : `all of ${who}, ${crime.year}`,
		rows: all.map((r) => ({ ...r, share: r.rate / most })),
		note: `${
			county
				? `The area the ${crime.agency} serves, not ${name} alone`
				: `Whole city, not ${name} alone`
		} · source: FBI`,
	};
}
