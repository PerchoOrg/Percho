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
	WORK_PLACES,
	type WorkPlace,
} from "@percho/shared/community-profile";
import { usdShort } from "@percho/shared/money";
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

export interface PriceView {
	/** "$694K – $1.9M", or one figure where there is no range. */
	amount: string;
	/** What the amount is: "What homes here sold for". */
	line: string;
	/** The area's home values over the years, where the profile has them. */
	trend?: {
		values: number[];
		/** "+60%" */
		change: string;
		/** "since 2020" */
		since: string;
		/** "ZIP 30005 home values · Metro Atlanta +43%" */
		basis: string;
	};
	/** What the payment calculator starts from; absent where no price is a number. */
	calc?: {
		priceUsd: number;
		/** The ends of the price slider. */
		loUsd: number;
		hiUsd: number;
		/** The ends are the lowest and highest sale here, and say so. */
		sold: boolean;
		taxRate: number;
		hoaMonthlyUsd: number;
	};
}

const signed = (pct: number) => `${pct < 0 ? "−" : "+"}${Math.abs(pct)}%`;

function trendOf(
	homeValue: CommunityProfile["homeValue"],
): PriceView["trend"] | undefined {
	if (!homeValue || homeValue.series.length < 2) return undefined;
	const [, change = "", since = homeValue.change] =
		/^([+−-]?\d+%)\s+(.+)$/.exec(homeValue.change) ?? [];
	// The baseline over the same years the place's own change is told for.
	const year = Number(/\b(19|20)\d\d\b/.exec(homeValue.change)?.[0]);
	const from = homeValue.series.find((p) => p.year === year);
	const last = homeValue.series[homeValue.series.length - 1];
	const beside =
		from && last && from.baseline > 0 && homeValue.baseline
			? `${homeValue.baseline} ${signed(Math.round((last.baseline / from.baseline - 1) * 100))}`
			: null;
	return {
		values: homeValue.series.map((p) => p.value),
		change,
		since,
		basis: [`${homeValue.area} home values`, beside]
			.filter(Boolean)
			.join(" · "),
	};
}

export function priceSection(profile: CommunityProfile): PriceView | null {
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
								`What homes ${where} sold for`,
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
	const trend = trendOf(homeValue);
	const round = (n: number) => Math.round(n / 10_000) * 10_000;
	const ranged = priceRange && priceRange.hi > priceRange.lo;
	return {
		...said,
		...(trend ? { trend } : {}),
		...(priceUsd
			? {
					calc: {
						priceUsd: Math.round(priceUsd / 1000) * 1000,
						loUsd: ranged
							? Math.round(priceRange.lo / 1000) * 1000
							: round(priceUsd * 0.5),
						hiUsd: ranged
							? Math.round(priceRange.hi / 1000) * 1000
							: round(priceUsd * 1.5),
						sold: !!ranged && priceRange.basis === "sold",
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

export interface ConvenienceView {
	/** The head's corner: "miles from Windward". */
	from: string;
	/** Places outside the community that its film shows, nearest first. */
	places: { url: string; name: string; kind: string; miles: number }[];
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
	const groceries = profile.nearest?.find((n) => n.kind === "groceries");
	const hospital = profile.safety?.rows.find((r) => r.label === "Hospital");
	const hospitalMiles = milesOf(hospital?.note);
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
		from: `miles from ${name.length > 14 ? "here" : name}`,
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
		/** The same drive at eight in the morning. */
		rush?: number;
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
		return drive
			? [{ ...WORK[place], minutes: drive.offPeak, rush: drive.rush }]
			: [];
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
