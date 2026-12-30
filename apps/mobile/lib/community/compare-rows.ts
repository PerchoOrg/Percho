/**
 * What the community side-by-side says, tab by tab (phase1210; gone over
 * against the community's own page in phase1553). PURE: detail DTOs in, rows
 * out; `components/compare/CompareTabs.tsx` draws them.
 *
 * The screen the owner settled over nine drawings (`/demos/compare-v1` …
 * `-v9`). His words, in order: 「太长了 做成多个tab」, 「喜欢tradeoff」, 「每一个
 * tab尽量短 切中要害 / 能用图表的话不要纯文字」, 「价格等信息重复了？」, 「好多大
 * 绿点点 不好看」, 「facts 单独放第一个 then tradeoff, community, homes」; and on
 * 2026-12-30, of the second tab, 「TradeOff 里边其实都是数据的罗列 … 把第一个部分
 * 换成 TradeOff」. So:
 *
 *   Trade-off  what research found about each place itself, for and against
 *   Numbers    every measure once, a bar a place: Homes, Getting around,
 *              Convenience, Schools, Crime
 *   Community  what the association shares, by its photographs
 *   Homes      what the second tab does not say, and the month of owning one
 *
 * A figure here is the one the community's page prints, rounded as it is
 * there: both come from `sections.ts` and `payment.ts`. What every place
 * shares is said once. No figure is on two tabs, and no sentence reads a row
 * out again.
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
	factHost,
} from "@percho/shared/community-profile";
import { WORK_LABEL } from "@percho/shared/finder";
import { usdShort } from "@percho/shared/money";
import { bestOfKind } from "@percho/shared/photo-kinds";
import type { PayPlace } from "../compare/pay";
import {
	type CompareRow,
	type CompareSection,
	type PhotoCell,
	bars,
	collapse,
	kept,
	whole,
} from "../compare/rows";
import type { CommunityPhotoDTO } from "./detail-dto";
import { milesOf } from "./explore";
import {
	type CityCrime,
	lotWords,
	priceSection,
	schoolsSection,
	sqftWords,
} from "./sections";

/** The slice of a community's detail the screen reads. */
export interface RowCommunity {
	name: string;
	/** Whose police's figure the Crime row is. */
	city?: string;
	profile?: CommunityProfile;
	photos?: readonly CommunityPhotoDTO[];
	cityCrime?: CityCrime;
	/** The force that serves it, over its address's city (phase1563). */
	policeCrime?: CityCrime;
}

/** What the buyer has told Search: a budget, and where they work. */
export interface CompareBuyer {
	budget?: { min: number | null; max: number | null } | null;
	work?: WorkPlace | null;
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
};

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

// ── Numbers ─────────────────────────────────────────────────────────────────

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

/** Every measure once, a bar a place. */
export function numberSections(
	communities: readonly RowCommunity[],
	work: WorkPlace,
	buyer?: CompareBuyer,
): CompareSection<WorkPlace>[] {
	const profiles = communities.map((c) => c.profile);
	const facts = profiles.map((p) => p?.homeFacts);

	const homes = kept([
		bars({
			label: "Price",
			unit: "median sold",
			values: profiles.map((p) => (p ? communityPrice(p)?.mid : undefined)),
			show: usdShort,
			best: { end: "lo", gap: GAP.price },
			notes: (i) => {
				const r = profiles[i]?.priceRange;
				return r && r.basis === "sold" && r.hi > r.lo
					? [`${usdShort(r.lo)}–${usdShort(r.hi)}`]
					: r?.basis !== "sold" && profiles[i]?.cityPrice
						? // Too few of its own homes sold: the figure is its city's.
							[`all of ${profiles[i]?.cityPrice?.city}`]
						: undefined;
			},
			you: (i) => {
				const fit = budgetFit(profiles[i]?.priceRange, buyer?.budget);
				return fit ? `Yours: ${fit}` : undefined;
			},
		}),
		bars({
			label: "Home size",
			unit: "sq ft",
			values: facts.map((f) => f?.sqft?.mid),
			show: sqftWords,
			best: { end: "hi", gap: GAP.sqft },
		}),
		bars({
			label: "Lot",
			unit: "acres",
			values: facts.map((f) => f?.lotAcres?.mid),
			show: lotWords,
			best: { end: "hi", gap: GAP.lot },
		}),
		bars({
			label: "Built",
			unit: "typical year",
			values: facts.map((f) => f?.built?.mid),
			show: String,
			best: { end: "hi", gap: GAP.built },
			// A year is not a length: the bar is how new, over half a century.
			share: (y) => Math.min(1, Math.max(0.05, (y - 1970) / 56)),
		}),
		bars({
			label: "HOA fee",
			unit: "a month",
			values: facts.map((f) => f?.duesMonthly),
			show: (v) => `$${five(v)}`,
			best: { end: "lo", gap: GAP.dues },
		}),
	]);

	const drives = profiles.map((p) => p?.commute?.to[work]);
	const around = kept([
		bars({
			label: buyer?.work ? "Your drive" : "Rush drive",
			unit: `min to ${WORK_LABEL[work]}`,
			values: drives.map((d) => d?.rush),
			show: String,
			best: { end: "lo", gap: GAP.drive },
			notes: (i) => {
				const d = drives[i];
				return d ? [`${d.offPeak} off-peak`] : undefined;
			},
		}),
	]);

	const near = (kind: "groceries" | "park") =>
		profiles.map((p) => p?.nearest?.find((n) => n.kind === kind));
	const distance = (
		label: string,
		found: readonly ({ name: string; miles: number } | undefined)[],
		gap: (next: number) => number,
	) =>
		bars({
			label,
			unit: "miles",
			values: found.map((f) => f?.miles),
			show: String,
			best: { end: "lo", gap },
			notes: (i) => {
				const f = found[i];
				return f ? [shortPlace(f.name)] : undefined;
			},
		});
	const convenience = kept([
		distance("Groceries", near("groceries"), GAP.miles),
		distance("A park", near("park"), GAP.miles),
		distance("Hospital", communities.map(hospitalOf), GAP.hospital),
	]);

	// Named and ranked as the page's own rings are.
	const schoolViews = profiles.map((p) => schoolsSection(p?.ranks));
	const schools = kept([
		...SCHOOL_LEVELS.map((level) => {
			const rows = schoolViews.map((v) =>
				v?.schools.find((s) => s.level === level),
			);
			return bars({
				label: level,
				values: rows.map((r) => (r ? 100 - r.fill : undefined)),
				show: (share) => `Top ${share}%`,
				best: { end: "lo", gap: GAP.share },
				share: (share) => (100 - share) / 100,
				notes: (i) => {
					const r = rows[i];
					return r ? [r.name, r.rank.replace(/ of .*$/, "")] : undefined;
				},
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
	const state = schoolViews.find((v) => v !== null)?.state;

	return [
		{ title: "Homes", rows: homes },
		{
			title: "Getting around",
			rows: around,
			drive: {
				to: work,
				places: WORK_PLACES.map((key) => ({ key, label: WORK_LABEL[key] })),
			},
		},
		{ title: "Convenience", rows: convenience },
		{
			title: "Schools",
			...(state ? { aside: `in ${state}` } : {}),
			rows: schools,
		},
		crimeSection(
			communities.map((c) => ({
				city: c.policeCrime?.place ?? c.city ?? "",
				crime: c.policeCrime ?? c.cityCrime,
			})),
			(city, crime) => [crime?.level === "county" ? city : `all of ${city}`],
		),
	].filter((s) => s.rows.length > 0);
}

/**
 * The violent crime each city's police reported, for each 100,000 residents,
 * the state's and the country's figures beside the title. The page's own
 * figure, said the page's way: no lane is marked and no word of ours says
 * which is good (owner, 2026-12-29: 「不要去主观评价安全性的高低，给真实的数据」).
 * A community has none of its own, so its lane says whose it is.
 */
export function crimeSection(
	places: readonly { city: string; crime?: CityCrime | undefined }[],
	notes?: (city: string, crime?: CityCrime) => string[],
): CompareSection<never> {
	const known = places.flatMap((p) => p.crime ?? []);
	const [first] = known;
	const oneState = known.every((c) => c.against === first?.against);
	const oneYear = known.every((c) => c.year === first?.year);
	const aside = [
		first && oneState ? `${first.against} ${first.stateRate}` : null,
		first?.usRate ? `U.S. ${first.usRate}` : null,
	]
		.filter(Boolean)
		.join(" · ");
	return {
		title: "Crime",
		...(aside ? { aside } : {}),
		rows: kept([
			bars({
				label: "Violent crime",
				unit:
					first && oneYear
						? `per 100,000 people, ${first.year}`
						: "per 100,000 people",
				values: places.map((p) => p.crime?.rate),
				show: whole,
				...(notes
					? { notes: (i) => notes(places[i]?.city ?? "", places[i]?.crime) }
					: {}),
			}),
		]),
	};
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

/** What a page of research calls a thing that is paid for apart. */
const EXTRA_WORD: Partial<Record<HomeAmenity, RegExp>> = {
	pool: /\bpools?\b/i,
	clubhouse: /\bclub\b/i,
	tennis: /\btennis\b/i,
	pickleball: /\bpickleball\b/i,
	golf: /\bgolf\b/i,
	fitness: /\b(gym|fitness)\b/i,
};

/**
 * A club's and not the association's: research names it among what costs
 * extra, and not among what the fee covers. Windward's pool is the Racket
 * Social Club's, and the screen had it down as shared by the association
 * until phase1553.
 */
export function costsExtra(
	profile: CommunityProfile | undefined,
	amenity: HomeAmenity,
): boolean {
	const word = EXTRA_WORD[amenity];
	const named = (rows: readonly { title: string; note?: string }[] = []) =>
		rows.some((r) => !!word?.test(`${r.title} ${r.note ?? ""}`));
	return named(profile?.dues?.separate) && !named(profile?.dues?.included);
}

/**
 * What each association shares: a row of photographs for each thing two or
 * more places have a picture of; then what all of them have, in one line;
 * then a row a thing that some have.
 *
 * A thing is there when half the homes sold name it, when the community's own
 * photographs show it, or when research says a club there has it — listings
 * leave out a clubhouse the film stands in front of. Null when no place has
 * anything.
 */
export function communitySection(
	communities: readonly RowCommunity[],
): { shared: string[]; rows: CompareRow[] } | null {
	const photoOf = (c: RowCommunity, a: HomeAmenity) =>
		bestOfKind(c.photos ?? [], a);
	const extra = (c: RowCommunity, a: HomeAmenity) => costsExtra(c.profile, a);
	const has = (c: RowCommunity, a: HomeAmenity) =>
		(c.profile?.homeFacts?.amenities.includes(a) ?? false) ||
		photoOf(c, a) !== undefined ||
		extra(c, a);
	const any = HOME_AMENITIES.filter((a) => communities.some((c) => has(c, a)));
	if (any.length === 0) return null;
	const pictured = any.filter(
		(a) => communities.filter((c) => photoOf(c, a)).length >= 2,
	);
	const rest = any.filter((a) => !pictured.includes(a));
	const all = rest.filter((a) =>
		communities.every((c) => has(c, a) && !extra(c, a)),
	);
	return {
		shared: all.map((a) => AMENITY_WORD[a]),
		rows: [
			...pictured.map(
				(a): CompareRow => ({
					kind: "photos",
					label: AMENITY_WORD[a],
					cells: communities.map((c): PhotoCell | null => {
						const url = photoOf(c, a)?.thumbUrl;
						return has(c, a)
							? {
									...(url ? { url } : {}),
									...(extra(c, a) ? { extra: true } : {}),
								}
							: null;
					}),
				}),
			),
			...rest
				.filter((a) => !all.includes(a))
				.map(
					(a): CompareRow => ({
						kind: "words",
						label: AMENITY_WORD[a],
						cells: communities.map((c) =>
							extra(c, a)
								? { extra: true as const }
								: has(c, a)
									? true
									: c.profile?.homeFacts
										? false
										: null,
						),
					}),
				),
		],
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

/** What the homes are, beyond the second tab's figures. */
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

/** What each place's own page fills its payment calculator with. */
export function payPlaces(
	communities: readonly RowCommunity[],
): (PayPlace | undefined)[] {
	return communities.map((c) =>
		c.profile ? priceSection(c.profile)?.calc : undefined,
	);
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
	return factHost(source) ?? "Percho research";
}
