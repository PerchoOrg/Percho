/**
 * The recommendation score — one table for the phone and the server
 * (phase459; the design is `docs/design/recommendation.md` §2–§7).
 *
 * The phone ranks what it holds after every signal; the server ranks the whole
 * catalogue for each page (`/api/mobile/feed/ranked`). Both call this file, so
 * the order a page arrives in and the order the phone re-deals it in are the
 * same order.
 *
 * ── What is scored ─────────────────────────────────────────────────────────
 *
 * An ITEM: a neighbourhood, a city's film, or a home. Each is reduced to its
 * figures (`ItemFeatures`) by whoever holds it — the phone from its cards
 * (`apps/mobile/lib/feed/place-score.ts`), the server from its rows
 * (`apps/web/lib/feed/ranked/catalogue.ts`). A home carries its own price,
 * beds and size, and takes its neighbourhood's grade, minutes and character.
 *
 * ── Who is scored for ──────────────────────────────────────────────────────
 *
 * A `Profile`: what the buyer did and said, as facts — which items they liked
 * or looked into, their city tallies, their answers WITH the
 * matchers those answers stand for. It is what the phone sends the server, so
 * the server needs neither the phone's state nor its question bank.
 *
 * ── A sum of named parts, not a model ──────────────────────────────────────
 *
 * Each part is one plain reason. Hand-written arithmetic on purpose: there is
 * no data to train on, and the FMLS agreement (§3.7) forbids running Licensed
 * Data through AI. A sum of stored figures is arithmetic.
 *
 * ── What never enters it ───────────────────────────────────────────────────
 *
 * Who lives in a place, and who the buyer is: no resident words in the tags,
 * no app language or locale anywhere in `Profile`.
 *
 * ── What weighs most ───────────────────────────────────────────────────────
 *
 * Price, place and schools are what a buyer decides on; a place's character is
 * a tie-breaker (owner, 2026-11-30: 「最后用户决定去哪买租 价格影响很大 … 剩余的
 * 包括community都是次要的」, 「价格 学区 位置等等都是重要考虑因素」). School
 * grade is read from the places the buyer liked as well as from Schools raised
 * — the owner's choice ("B"), taken knowing the fair-housing caution that had
 * kept it to Schools raised: a grade follows the buyer's own likes, never who
 * lives anywhere.
 *
 * And the deck leaves room (「我们的平台要open … 不要尝试去做决策 要给空间」):
 * besides the explore slots, every twelve carry a place from the side of an
 * answered question the buyer did not choose.
 *
 * Pure: no clock, no I/O.
 */
import {
	type GlanceCell,
	SCHOOL_GRADES,
	dollarsOf,
	gradeIndexOf,
	minutesOf,
} from "./glance";
import type {
	CommunityCommute,
	CommunityHomeFacts,
	HomeAmenity,
	HomeFeature,
	HomeKind,
	WorkPlace,
} from "./community-profile";

/**
 * The most each part can add. From the worst place to the best they span 199:
 * a missed condition has to take more than that (`missPenalty`, the phone's
 * `lib/feed/opening.ts`).
 */
export const SCORE_WEIGHTS = {
	price: 27,
	place: 26,
	schools: 14,
	stated: 8,
	tags: 7,
	// Six questions at 4 each (phase1635): together under price, and under place.
	answers: 24,
	level: 10,
} as const;

export type ScorePart = keyof typeof SCORE_WEIGHTS;
export type ScoreParts = Readonly<Record<ScorePart, number>>;

/** A tally past this says no more. */
const TALLY_CAP = 3;
/** A quick swipe past counts half. */
export const NEGATIVE_SHARE = 0.5;
/** A city this close to a liked one shares some of its lift. */
const NEIGHBOUR_MILES = 9;
const NEIGHBOUR_SHARE = 0.4;
/** Within 15% of the liked price is a full match; past ~2× it counts against. */
const PRICE_NEAR = 0.15;
const PRICE_FAR = 0.75;
const PRICE_FLOOR = -0.6;
/** How much less the edge of a "near" band scores than its centre. */
const NEAR_SLOPE = 0.1;
/** Two likes' worth of evidence before the price part speaks at full voice. */
const PRICE_CONFIDENCE = 2;
const TAG_CAP = 2;
/** What a budget answer counts for in the liked price, a like being 1. */
const BUDGET_WEIGHT = 2;
/** "Around $675K" is within a fifth of it either way. */
const PRICE_NEAR_SPAN = 0.2;
/** An answer counts this much for the side chosen, and half against the other. */
const ANSWER_FOR = 1;
const ANSWER_AGAINST = 0.5;
/**
 * How many answers fill the answers part: the six trade-offs, each met adding
 * the same. Until phase1635 one filled it, so a place that met one answer
 * stood level with a place that met them all (owner, 2026-12-31: 「你喜欢的
 * 东西越多，那当然这个可以累加了」).
 */
const ANSWER_SPAN = 6;
/**
 * Schools: a grade at or above the liked places' is a full match; each letter
 * step below (A to A−, A− to B+) takes off this much.
 */
const GRADE_STEP = 0.4;
/** The side of town chosen, and the one passed over, as shares of the place part. */
const SIDE_FOR = 0.5;
const SIDE_AGAINST = 0.25;
const GRADE_FLOOR = -0.6;
/** Two likes' worth of evidence before the schools part speaks at full voice. */
const GRADE_CONFIDENCE = 2;
/** A home's beds within one, its size within a fifth, of the homes liked. */
const HOME_SQFT_SPAN = 0.2;
/** Liked homes before their beds and size are read as a taste — `fit.ts`'s floor. */
const HOME_PROFILE_MIN = 3;

// ─── Items ───────────────────────────────────────────────────────────────────

export type ItemKind = "community" | "area" | "home";

export interface ItemFeatures {
	/** The id the deck deals it under: a community's, `area-<unit>`, a listing's. */
	id: string;
	kind: ItemKind;
	/** The city unit it is in (`city:suwanee-ga`) — its own, for a city. */
	unitId?: string;
	point?: { lat: number; lng: number };
	/** Dollars: a neighbourhood's printed value, a city's median, a home's price. */
	price?: number;
	/** Index into `GRADES`: 0 is the best letter. */
	grade?: number;
	/** A neighbourhood's (or a home's neighbourhood's) drive to the highway; a city's downtown. */
	minutes?: number;
	/** Character, in the place questions' words (`placeTags`). */
	tags: readonly string[];
	/** The highway a neighbourhood's drive is to, by its trunk: "GA-400", "I-85". */
	corridor?: string;
	/**
	 * What the homes sold in a neighbourhood are (`homeFacts`, phase741): kinds
	 * at a fifth of its sales, the middle sale's year, size, lot and dues, and
	 * what the association shares.
	 */
	homeKinds?: readonly HomeKind[];
	built?: number;
	homeSqft?: number;
	lotAcres?: number;
	dues?: number;
	amenities?: readonly HomeAmenity[];
	/** Bedrooms in the ninetieth sale (phase1095): the most a buyer finds here. */
	bedsHi?: number;
	/** What half the homes sold have (phase1093). */
	features?: readonly HomeFeature[];
	/** Homes were still being built here in the window's last year or so (phase1095). */
	newHomes?: boolean;
	/**
	 * Minutes by car to each place of work (phase1095). It was the rush hour's
	 * until phase1682; installed apps read it by this name.
	 */
	rush?: Partial<Record<WorkPlace, number>>;
	/** The school district its schools belong to (phase1096). */
	district?: string;
	/** A home's neighbourhood. */
	communityId?: string;
	beds?: number;
	sqft?: number;
	yearBuilt?: number;
}

/** What a glance's cells say as numbers, and whether its price is a new-build "from". */
export function glanceFigures(
	cells: readonly Pick<GlanceCell, "value" | "label" | "topic">[],
): {
	price?: number;
	grade?: number;
	minutes?: number;
	highway?: string;
	newBuild: boolean;
} {
	let price: number | undefined;
	let grade: number | undefined;
	let mins: number | undefined;
	let highway: string | undefined;
	let newBuild = false;
	for (const cell of cells) {
		const d = dollarsOf(cell.value);
		if (d !== null && price === undefined) {
			price = d;
			newBuild = cell.label.startsWith("new homes");
			continue;
		}
		const g = cell.topic === "schools" ? gradeIndexOf(cell.value) : null;
		if (g !== null) {
			grade = g;
			continue;
		}
		const m = minutesOf(cell.value);
		if (m !== null && mins === undefined) {
			mins = m;
			// "to GA-400" — a neighbourhood's drive names its road; a city's
			// ("to downtown Atlanta") is left out where it is read.
			if (cell.label.startsWith("to ")) highway = cell.label.slice(3);
		}
	}
	return {
		...(price !== undefined ? { price } : {}),
		...(grade !== undefined ? { grade } : {}),
		...(mins !== undefined ? { minutes: mins } : {}),
		...(highway ? { highway } : {}),
		newBuild,
	};
}

/**
 * Spurs that feed a trunk. A buyer who says "up I-85" means Buford on I-985
 * and Lawrenceville on GA-316 too; asked apart, each spur is too few places
 * to be a side of town.
 */
const TRUNK: Readonly<Record<string, string>> = {
	"I-985": "I-85",
	"GA-316": "I-85",
};

/** The side of town a highway stands for. */
export function corridorOf(road: string): string {
	return TRUNK[road] ?? road;
}

/** Dims that describe who lives somewhere, or a school — never a taste to infer. */
const NOT_A_TAG = new Set(["family", "schools"]);

/** What a film shows of the neighbourhood's own: a golf course, a lake or a trail. */
export function filmTags(
	name: string,
	places: readonly string[],
): ("club" | "trails")[] {
	const own = places.filter((n) => n.startsWith(name));
	return [
		...(own.some((n) => /golf/i.test(n)) ? (["club"] as const) : []),
		...(own.some((n) => /lake|trail/i.test(n)) ? (["trails"] as const) : []),
	];
}

/**
 * What a neighbourhood is like, in the words the place questions use — on top
 * of its own dims:
 *
 *   `new_build` — its price line is "new homes from".
 *   `club`      — a country club by name, or its film has its own golf course.
 *   `trails`    — outdoors in its dims, or its film has its own lake or trail.
 *   `dining`    — lively in its dims, or its chips count the restaurants near.
 *
 * "Its own" is a tour segment named after the neighbourhood — "White Columns
 * Golf Course" — not the public course the film drives to.
 */
export function placeTags(place: {
	name: string;
	dims?: readonly string[];
	/** What the film was found to have, where its places are not sent (phase1593). */
	filmTags?: readonly string[];
	segmentNames?: readonly string[];
	chips?: readonly string[];
	newBuild: boolean;
}): string[] {
	const dims = place.dims ?? [];
	const film = place.filmTags ?? filmTags(place.name, place.segmentNames ?? []);
	const tags = new Set<string>(dims.filter((d) => !NOT_A_TAG.has(d)));
	if (place.newBuild) tags.add("new_build");
	if (/country club/i.test(place.name) || film.includes("club"))
		tags.add("club");
	if (
		dims.includes("outdoors") ||
		dims.includes("trails") ||
		film.includes("trails")
	) {
		tags.add("trails");
	}
	if (
		dims.includes("hip") ||
		dims.includes("nightlife") ||
		(place.chips ?? []).some((c) => /restaurant/i.test(c))
	) {
		tags.add("dining");
	}
	return [...tags];
}

// ─── Rows → items ────────────────────────────────────────────────────────────
//
// The server's pool rows and the phone's cards carry these fields under the
// same names (`apps/mobile/lib/feed/pool-dto.ts` parses one into the other),
// so one reading serves both.

/** What a neighbourhood row or card carries that the score reads. */
export interface PlaceRow {
  id: string;
  name: string;
  geoUnitId?: string | undefined;
  lat?: number | undefined;
  lng?: number | undefined;
  dims?: readonly string[] | undefined;
  glance?: { cells: readonly Pick<GlanceCell, 'value' | 'label' | 'topic'>[] } | undefined;
  tourSegments?: readonly { name: string }[] | undefined;
  /** `filmTags` of its film, sent in place of the film's places (phase1593). */
  filmTags?: readonly string[] | undefined;
  signals?: readonly { label: string }[] | undefined;
  homeFacts?: CommunityHomeFacts | undefined;
  commute?: CommunityCommute | undefined;
  schoolDistrict?: string | undefined;
  /**
   * The drive to the nearest highway, "6 min" / "to I-85" (phase1096). Read
   * before the card's figures: from phase1096 the card's third figure is the
   * year built, and a server before it sends no such field.
   */
  highway?: { display: string; label: string } | undefined;
}

/**
 * Whether homes were still being built: the newest of the sales (the 90th by
 * year) is from the year after the window opened — a window from 2024-12
 * asks 2025 or later. Read from the facts, so it moves on with each count.
 */
function stillBuilding(homes: CommunityHomeFacts): boolean {
  const opened = Number(homes.since.slice(0, 4));
  return homes.built !== undefined && Number.isFinite(opened) && homes.built.hi >= opened + 1;
}

/** The minutes, place by place. */
function rushOf(commute: CommunityCommute): Partial<Record<WorkPlace, number>> {
  const out: Partial<Record<WorkPlace, number>> = {};
  for (const [to, drive] of Object.entries(commute.to) as [WorkPlace, { offPeak: number }][]) {
    out[to] = drive.offPeak;
  }
  return out;
}

export function communityItem(row: PlaceRow): ItemFeatures {
  const {
    newBuild,
    highway: cardHighway,
    minutes: cardMinutes,
    ...figures
  } = glanceFigures(row.glance?.cells ?? []);
  const highway = row.highway?.label.startsWith('to ')
    ? row.highway.label.slice(3)
    : cardHighway;
  const minutes = (row.highway ? minutesOf(row.highway.display) : null) ?? cardMinutes;
  const homes = row.homeFacts;
  return {
    id: row.id,
    kind: 'community',
    ...(highway ? { corridor: corridorOf(highway) } : {}),
    ...(homes
      ? {
          homeKinds: homes.kinds,
          amenities: homes.amenities,
          ...(homes.built ? { built: homes.built.mid } : {}),
          ...(homes.sqft ? { homeSqft: homes.sqft.mid } : {}),
          ...(homes.lotAcres ? { lotAcres: homes.lotAcres.mid } : {}),
          ...(homes.duesMonthly !== undefined ? { dues: homes.duesMonthly } : {}),
          ...(homes.beds ? { bedsHi: homes.beds.hi } : {}),
          ...(homes.features ? { features: homes.features } : {}),
          newHomes: stillBuilding(homes),
        }
      : {}),
    ...(row.commute ? { rush: rushOf(row.commute) } : {}),
    ...(row.schoolDistrict ? { district: row.schoolDistrict } : {}),
    ...(minutes !== undefined ? { minutes } : {}),
    ...(row.geoUnitId ? { unitId: row.geoUnitId } : {}),
    ...(row.lat !== undefined && row.lng !== undefined ? { point: { lat: row.lat, lng: row.lng } } : {}),
    ...figures,
    tags: placeTags({
      name: row.name,
      ...(row.dims ? { dims: row.dims } : {}),
      ...(row.filmTags ? { filmTags: row.filmTags } : {}),
      segmentNames: (row.tourSegments ?? []).map((s) => s.name),
      chips: (row.signals ?? []).map((s) => s.label),
      newBuild,
    }),
  };
}

/** What a city row or card carries that the score reads. */
export interface CityRow {
  id: string;
  centroid: { lat: number; lng: number };
  glance?: { cells: readonly Pick<GlanceCell, 'value' | 'label' | 'topic'>[] } | undefined;
}

export function cityItem(row: CityRow): ItemFeatures {
  // A city's drive is downtown, not to a highway: its road is no side of town.
  const { newBuild: _unused, highway: _road, ...figures } = glanceFigures(row.glance?.cells ?? []);
  return { id: `area-${row.id}`, kind: 'area', unitId: row.id, point: row.centroid, ...figures, tags: [] };
}

export function cityUnitOf(row: CityRow): CityUnit {
  const m = cityItem(row).minutes;
  return { id: row.id, centroid: row.centroid, ...(m !== undefined ? { minutes: m } : {}) };
}

/** What a home row or card carries that the score reads. */
export interface HomeRow {
  id: string;
  geoUnitId?: string | undefined;
  lat?: number | undefined;
  lng?: number | undefined;
  price?: number | undefined;
  beds?: number | undefined;
  sqft?: number | undefined;
  yearBuilt?: number | undefined;
  /** The wire carries the neighbourhood's slug here. */
  communityId?: string | undefined;
}

/**
 * A home: its own price, beds, size and year; its neighbourhood's grade,
 * minutes and character when the neighbourhood is in hand (`community`, with
 * its id — the buyer's likes are by id, the wire's join is by slug).
 */
export function homeItem(row: HomeRow, community?: ItemFeatures): ItemFeatures {
  return {
    id: row.id,
    kind: 'home',
    ...(row.geoUnitId ? { unitId: row.geoUnitId } : community?.unitId ? { unitId: community.unitId } : {}),
    ...(row.lat !== undefined && row.lng !== undefined
      ? { point: { lat: row.lat, lng: row.lng } }
      : community?.point
        ? { point: community.point }
        : {}),
    ...(row.price !== undefined ? { price: row.price } : {}),
    ...(community?.grade !== undefined ? { grade: community.grade } : {}),
    ...(community?.minutes !== undefined ? { minutes: community.minutes } : {}),
    tags: community?.tags.filter((t) => t !== 'new_build') ?? [],
    ...(community ? { communityId: community.id } : row.communityId ? { communityId: row.communityId } : {}),
    ...(row.beds !== undefined ? { beds: row.beds } : {}),
    ...(row.sqft !== undefined ? { sqft: row.sqft } : {}),
    ...(row.yearBuilt !== undefined ? { yearBuilt: row.yearBuilt } : {}),
  };
}

// ─── Questions' matchers ─────────────────────────────────────────────────────

/** A place question's side, as data (`apps/mobile/lib/feed/content.ts`). */
export type PlaceMatch =
	| { field: "priceNear"; value?: number }
	| { field: "corridor"; value?: string }
	| {
			field: "minutes" | "cityDrive" | "built" | "dues" | "homeSqft";
			op: "lte" | "gte";
			value: number;
	  }
	| { field: "tag" | "notTag"; tag: string }
	/** The school grade as an index into `SCHOOL_GRADES` — 0 is the best letter. */
	| { field: "grade"; op: "lte" | "gte"; value: number }
	| { field: "homeKind"; kind: HomeKind; only?: true }
	| { field: "amenity"; amenity: HomeAmenity };

/** A house question's side, as data — tested against the catalogue's medians. */
export type HomeMatch =
	| { field: "yearBuilt"; op: "gte" | "lte"; value: number }
	| { field: "beds"; op: "gte" | "lte"; value: number }
	| {
			field: "sqft" | "price" | "sqftPerBed";
			op: "aboveMedian" | "belowMedian";
	  };

export interface SideMatch {
	place?: PlaceMatch;
	home?: HomeMatch;
}

/** One answered question: the side chosen, the side not, as matchers. */
export interface ProfileAnswer {
	chosen: SideMatch;
	other?: SideMatch;
	/** The budget question's figure. */
	value?: number;
}

// ─── The buyer ───────────────────────────────────────────────────────────────

export interface Profile {
	/** City tallies: likes and looks for, quick skips against. */
	units: Readonly<Record<string, { right: number; left: number }>>;
	/**
	 * What each item the buyer reacted to is worth to their taste: 1 a like,
	 * a looked-into or quickly left item between (−0.5 … 1).
	 */
	weights: Readonly<Record<string, number>>;
	/** Cities hearted on their own card. */
	likedUnits: readonly string[];
	/** Neighbourhoods hearted — their homes are the next step. */
	likedPlaces: readonly string[];
	answers: readonly ProfileAnswer[];
	/** Schools, Cost and Convenience as raised above neutral, 0 … 1. */
	stated: { schools: number; cost: number; commute: number };
}

export const EMPTY_PROFILE: Profile = {
	units: {},
	weights: {},
	likedUnits: [],
	likedPlaces: [],
	answers: [],
	stated: { schools: 0, cost: 0, commute: 0 },
};

/** What the reacted-to items have in common. */
export interface Taste {
	/** The liked items' price, as a weighted mean of log dollars. */
	price?: { centre: number; weight: number };
	/** The liked items' school grade, as a weighted mean of `SCHOOL_GRADES` indexes. */
	grade?: { centre: number; weight: number };
	tags: Readonly<Record<string, number>>;
	/** The liked homes' beds and size, once there are enough of them. */
	home?: { beds?: number; sqft?: number };
}

function median(values: readonly number[]): number | undefined {
	if (values.length === 0) return undefined;
	const s = [...values].sort((a, b) => a - b);
	const mid = Math.floor(s.length / 2);
	return s.length % 2 === 1
		? (s[mid] as number)
		: ((s[mid - 1] as number) + (s[mid] as number)) / 2;
}

export function tasteOf(
	profile: Profile,
	items: readonly ItemFeatures[],
): Taste {
	const tags: Record<string, number> = {};
	let priceSum = 0;
	let priceWeight = 0;
	let gradeSum = 0;
	let gradeWeight = 0;
	const beds: number[] = [];
	const sqft: number[] = [];
	for (const f of items) {
		const w = profile.weights[f.id];
		if (w === undefined || w === 0) continue;
		for (const tag of f.tags) tags[tag] = (tags[tag] ?? 0) + w;
		// Only what drew the buyer says where their price sits: a place turned
		// down for its streets says nothing about the money. A city's median is
		// not a price anyone pays.
		if (w > 0 && f.price !== undefined && f.kind !== "area") {
			priceSum += Math.log(f.price) * w;
			priceWeight += w;
		}
		if (w > 0 && f.grade !== undefined) {
			gradeSum += f.grade * w;
			gradeWeight += w;
		}
		if (w >= 1 && f.kind === "home") {
			if (f.beds !== undefined) beds.push(f.beds);
			if (f.sqft !== undefined) sqft.push(f.sqft);
		}
	}
	// A budget answered is said outright: as strong as two likes at that figure.
	for (const answer of profile.answers) {
		if (answer.value === undefined || answer.value <= 0) continue;
		priceSum += Math.log(answer.value) * BUDGET_WEIGHT;
		priceWeight += BUDGET_WEIGHT;
	}
	const homeBeds = beds.length >= HOME_PROFILE_MIN ? median(beds) : undefined;
	const homeSqft = sqft.length >= HOME_PROFILE_MIN ? median(sqft) : undefined;
	return {
		...(priceWeight > 0
			? { price: { centre: priceSum / priceWeight, weight: priceWeight } }
			: {}),
		...(gradeWeight > 0
			? { grade: { centre: gradeSum / gradeWeight, weight: gradeWeight } }
			: {}),
		tags,
		...(homeBeds !== undefined || homeSqft !== undefined
			? {
					home: {
						...(homeBeds !== undefined ? { beds: homeBeds } : {}),
						...(homeSqft !== undefined ? { sqft: homeSqft } : {}),
					},
				}
			: {}),
	};
}

// ─── Context ─────────────────────────────────────────────────────────────────

/** What a score needs that is not the item under scoring. Build once per rank. */
export interface ScoreContext {
	profile: Profile;
	taste: Taste;
	/** Each city's centre and its drive downtown, by unit id. */
	centres: ReadonlyMap<string, { lat: number; lng: number }>;
	cityMinutes: ReadonlyMap<string, number>;
	/** 0–1 standing among items of its kind: 1 is the cheapest, the closest. */
	cheap: ReadonlyMap<string, number>;
	close: ReadonlyMap<string, number>;
	/** The catalogue's home medians, for the house questions' matchers. */
	medians: { price?: number; sqft?: number; sqftPerBed?: number };
	likedUnits: ReadonlySet<string>;
	likedPlaces: ReadonlySet<string>;
}

function standing(
	items: readonly ItemFeatures[],
	figure: (f: ItemFeatures) => number | undefined,
	into: Map<string, number>,
): void {
	const having = items.filter((f) => figure(f) !== undefined);
	if (having.length < 2) return;
	const values = having.map((f) => figure(f) as number).sort((a, b) => a - b);
	const span = values.length - 1;
	for (const f of having)
		into.set(f.id, 1 - values.indexOf(figure(f) as number) / span);
}

export interface CityUnit {
	id: string;
	centroid: { lat: number; lng: number };
	/** Its drive downtown, when its film prints one. */
	minutes?: number;
}

/**
 * `items` is everything being ranked AND everything the buyer reacted to that
 * is still known — the taste is read off the latter.
 */
export function scoreContext(
	profile: Profile,
	items: readonly ItemFeatures[],
	cities: readonly CityUnit[],
): ScoreContext {
	const cheap = new Map<string, number>();
	const close = new Map<string, number>();
	// Each kind stands among its own: a city's median and a home's price are
	// different measures, and "to downtown" is a different trip.
	for (const kind of ["community", "area", "home"] as const) {
		const own = items.filter((f) => f.kind === kind);
		standing(own, (f) => f.price, cheap);
		standing(own, (f) => f.minutes, close);
	}
	const homes = items.filter((f) => f.kind === "home");
	const perBed = homes
		.filter((h) => h.sqft !== undefined && h.beds !== undefined && h.beds > 0)
		.map((h) => (h.sqft as number) / (h.beds as number));
	const medians = {
		...(() => {
			const p = median(
				homes.flatMap((h) => (h.price === undefined ? [] : [h.price])),
			);
			return p === undefined ? {} : { price: p };
		})(),
		...(() => {
			const s = median(
				homes.flatMap((h) => (h.sqft === undefined ? [] : [h.sqft])),
			);
			return s === undefined ? {} : { sqft: s };
		})(),
		...(() => {
			const b = median(perBed);
			return b === undefined ? {} : { sqftPerBed: b };
		})(),
	};
	return {
		profile,
		taste: tasteOf(profile, items),
		centres: new Map(cities.map((c) => [c.id, c.centroid])),
		cityMinutes: new Map(
			cities.flatMap((c) =>
				c.minutes === undefined ? [] : [[c.id, c.minutes] as const],
			),
		),
		cheap,
		close,
		medians,
		likedUnits: new Set(profile.likedUnits),
		likedPlaces: new Set(profile.likedPlaces),
	};
}

/** Whether the buyer raised any priority the feed can rank on. */
export function hasStated(profile: Profile): boolean {
	return (
		profile.stated.schools + profile.stated.cost + profile.stated.commute > 0
	);
}

/** Whether the profile says anything at all — else the deck deals its opening hand. */
export function knowsBuyer(profile: Profile): boolean {
	return (
		Object.keys(profile.units).length > 0 ||
		Object.keys(profile.weights).length > 0 ||
		profile.likedUnits.length > 0 ||
		profile.answers.length > 0 ||
		hasStated(profile)
	);
}

// ─── Parts ───────────────────────────────────────────────────────────────────

function clamp(v: number, lo: number, hi: number): number {
	return Math.max(lo, Math.min(hi, v));
}

/** Miles between two points, near enough to order places by. */
export function miles(
	a: { lat: number; lng: number },
	b: { lat: number; lng: number },
): number {
	const x = (a.lng - b.lng) * 57.2;
	const y = (a.lat - b.lat) * 69;
	return Math.sqrt(x * x + y * y);
}

/** A city's standing with the buyer: likes less half the turn-downs. */
function unitNet(profile: Profile, unitId: string): number | undefined {
	const g = profile.units[unitId];
	return g === undefined ? undefined : g.right - g.left * NEGATIVE_SHARE;
}

/** Whether the buyer has reacted to this item's city at all. */
export function hasCityEvidence(f: ItemFeatures, ctx: ScoreContext): boolean {
	return f.unitId !== undefined && unitNet(ctx.profile, f.unitId) !== undefined;
}

/**
 * A side of town said outright (the `to-side` question): half the place part
 * for a neighbourhood on the highway chosen, half of that against one on the
 * highway passed over. A question about where, so it speaks here and not in
 * the answers part — as the budget speaks through the price.
 */
function sidePart(f: ItemFeatures, ctx: ScoreContext): number {
	if (f.corridor === undefined) return 0;
	let sum = 0;
	for (const answer of ctx.profile.answers) {
		const chosen = answer.chosen.place;
		if (chosen?.field !== "corridor" || chosen.value === undefined) continue;
		const other = answer.other?.place;
		if (f.corridor === chosen.value) sum += SIDE_FOR;
		else if (other?.field === "corridor" && other.value === f.corridor)
			sum -= SIDE_AGAINST;
	}
	return sum;
}

function placePart(f: ItemFeatures, ctx: ScoreContext): number {
	return clamp(cityPart(f, ctx) + sidePart(f, ctx), -1, 1);
}

function cityPart(f: ItemFeatures, ctx: ScoreContext): number {
	const own =
		f.unitId === undefined ? undefined : unitNet(ctx.profile, f.unitId);
	if (own !== undefined && own !== 0)
		return clamp(own, -TALLY_CAP, TALLY_CAP) / TALLY_CAP;
	const at = f.point ?? (f.unitId ? ctx.centres.get(f.unitId) : undefined);
	if (at === undefined) return 0;
	let best = 0;
	for (const [unitId, g] of Object.entries(ctx.profile.units)) {
		if (unitId === f.unitId) continue;
		const net = g.right - g.left * NEGATIVE_SHARE;
		if (net <= 0) continue;
		const centre = ctx.centres.get(unitId);
		if (centre === undefined || miles(at, centre) > NEIGHBOUR_MILES) continue;
		best = Math.max(
			best,
			(NEIGHBOUR_SHARE * Math.min(net, TALLY_CAP)) / TALLY_CAP,
		);
	}
	return best;
}

function pricePart(f: ItemFeatures, ctx: ScoreContext): number {
	// A city's film is not priced: its figure is a median over everything in it.
	if (f.kind === "area" || f.price === undefined) return 0;
	const liked = ctx.taste.price;
	if (liked === undefined) return 0;
	const gap = Math.abs(Math.log(f.price) - liked.centre);
	// Inside the band the nearer still scores a little more: among 10,000 homes
	// dozens fall inside it, and a flat 1 left the order of a tie to the
	// catalogue's own order — the last home lost every tie (phase460).
	const fit =
		gap <= PRICE_NEAR
			? 1 - NEAR_SLOPE * (gap / PRICE_NEAR)
			: gap >= PRICE_FAR
				? PRICE_FLOOR
				: 1 -
					NEAR_SLOPE -
					((gap - PRICE_NEAR) / (PRICE_FAR - PRICE_NEAR)) *
						(1 - NEAR_SLOPE - PRICE_FLOOR);
	return fit * Math.min(1, liked.weight / PRICE_CONFIDENCE);
}

/**
 * The item's schools: against the liked places' grade, and — when the buyer
 * raised Schools — against the scale itself, a better grade the better.
 * Index 0 is the best grade.
 */
function schoolsPart(f: ItemFeatures, ctx: ScoreContext): number {
	if (f.grade === undefined) return 0;
	let sum = 0;
	const liked = ctx.taste.grade;
	if (liked !== undefined) {
		const below = f.grade - liked.centre;
		const fit =
			below <= 0
				? 1 - NEAR_SLOPE * Math.min(1, -below / 3)
				: Math.max(GRADE_FLOOR, 1 - below * GRADE_STEP);
		sum += fit * Math.min(1, liked.weight / GRADE_CONFIDENCE);
	}
	const said = ctx.profile.stated.schools;
	if (said > 0) {
		sum += said * (1 - (2 * f.grade) / (SCHOOL_GRADES.length - 1));
	}
	return clamp(sum, -1, 1);
}

function statedPart(f: ItemFeatures, ctx: ScoreContext): number {
	const { cost, commute } = ctx.profile.stated;
	let said = 0;
	let sum = 0;
	const add = (weight: number, at: number | undefined) => {
		if (weight === 0 || at === undefined) return;
		said += weight;
		sum += weight * (at * 2 - 1);
	};
	add(cost, ctx.cheap.get(f.id));
	add(commute, ctx.close.get(f.id));
	return said === 0 ? 0 : sum / Math.max(1, said);
}

function tagsPart(f: ItemFeatures, ctx: ScoreContext): number {
	let sum = 0;
	let n = 0;
	for (const tag of f.tags) {
		sum += clamp(ctx.taste.tags[tag] ?? 0, -TAG_CAP, TAG_CAP) / TAG_CAP;
		n += 1;
	}
	// √n, so an item with five tags is not five times the match of one with one.
	const character = n === 0 ? 0 : clamp(sum / Math.sqrt(n), -1, 1);

	// A home is also like the homes liked, or not: its beds and its size. Kept
	// as its own half rather than added to the tags — the character of a liked
	// neighbourhood fills the part on its own, and a shape added to it would
	// change nothing (phase460).
	const home = ctx.taste.home;
	if (f.kind !== "home" || home === undefined) return character;
	let fit = 0;
	let k = 0;
	if (home.beds !== undefined && f.beds !== undefined) {
		const off = Math.abs(f.beds - home.beds);
		fit += off <= 1 ? 1 - NEAR_SLOPE * off : -0.5;
		k += 1;
	}
	if (home.sqft !== undefined && f.sqft !== undefined) {
		const off = Math.abs(Math.log(f.sqft / home.sqft));
		fit += off <= HOME_SQFT_SPAN ? 1 - NEAR_SLOPE * (off / HOME_SQFT_SPAN) : -0.5;
		k += 1;
	}
	return k === 0 ? character : (character + fit / k) / 2;
}

/** Whether an item falls on one side of a place question. */
export function placeMatches(
	f: ItemFeatures,
	match: PlaceMatch,
	ctx: Pick<ScoreContext, "cityMinutes">,
): boolean {
	switch (match.field) {
		case "priceNear":
			if (f.kind === "area" || f.price === undefined || !match.value)
				return false;
			return (
				Math.abs(Math.log(f.price) - Math.log(match.value)) <= PRICE_NEAR_SPAN
			);
		case "minutes":
			// A city's minutes are to downtown, not to the highway.
			if (f.kind === "area" || f.minutes === undefined) return false;
			return match.op === "lte"
				? f.minutes <= match.value
				: f.minutes >= match.value;
		case "cityDrive": {
			const m =
				f.kind === "area"
					? f.minutes
					: f.unitId === undefined
						? undefined
						: ctx.cityMinutes.get(f.unitId);
			if (m === undefined) return false;
			return match.op === "lte" ? m <= match.value : m >= match.value;
		}
		case "tag":
			return f.tags.includes(match.tag);
		case "notTag":
			// A city's film carries no tags: it is on neither side.
			return f.kind !== "area" && !f.tags.includes(match.tag);
		case "corridor":
			return match.value !== undefined && f.corridor === match.value;
		case "grade":
			// A city's grade is its schools at large, not a neighbourhood's zone.
			if (f.kind === "area" || f.grade === undefined) return false;
			return match.op === "lte"
				? f.grade <= match.value
				: f.grade >= match.value;
		case "built":
		case "dues":
		case "homeSqft": {
			// A place whose sales were not counted is on neither side.
			const v = f[match.field];
			if (v === undefined) return false;
			return match.op === "lte" ? v <= match.value : v >= match.value;
		}
		case "homeKind": {
			const kinds = f.homeKinds;
			if (kinds === undefined || !kinds.includes(match.kind)) return false;
			return match.only ? kinds.length === 1 : true;
		}
		case "amenity":
			return f.amenities?.includes(match.amenity) ?? false;
	}
}

/** Whether a home falls on one side of a house question. */
export function homeMatches(
	f: ItemFeatures,
	match: HomeMatch,
	medians: ScoreContext["medians"],
): boolean {
	if (f.kind !== "home") return false;
	if (match.field === "yearBuilt") {
		if (f.yearBuilt === undefined) return false;
		return match.op === "gte"
			? f.yearBuilt >= match.value
			: f.yearBuilt <= match.value;
	}
	if (match.field === "beds") {
		if (f.beds === undefined) return false;
		return match.op === "gte" ? f.beds >= match.value : f.beds <= match.value;
	}
	const threshold = medians[match.field];
	const value =
		match.field === "sqft"
			? f.sqft
			: match.field === "price"
				? f.price
				: f.sqft !== undefined && f.beds !== undefined && f.beds > 0
					? f.sqft / f.beds
					: undefined;
	if (threshold === undefined || value === undefined) return false;
	return match.op === "aboveMedian" ? value > threshold : value < threshold;
}

function sideMatches(
	f: ItemFeatures,
	side: SideMatch | undefined,
	ctx: ScoreContext,
): boolean {
	if (side === undefined) return false;
	if (side.place !== undefined && placeMatches(f, side.place, ctx)) return true;
	return side.home !== undefined && homeMatches(f, side.home, ctx.medians);
}

function answersPart(f: ItemFeatures, ctx: ScoreContext): number {
	let sum = 0;
	for (const answer of ctx.profile.answers) {
		// The budget speaks through the price part (`tasteOf`); counting it here
		// as well would let one answer outweigh every like.
		if (answer.chosen.place?.field === "priceNear") continue;
		// And the side of town through the place part (`sidePart`).
		if (answer.chosen.place?.field === "corridor") continue;
		if (sideMatches(f, answer.chosen, ctx)) sum += ANSWER_FOR;
		else if (sideMatches(f, answer.other, ctx)) sum -= ANSWER_AGAINST;
	}
	return clamp(sum / ANSWER_SPAN, -1, 1);
}

/** The next step down from a like: a liked city's neighbourhoods, a liked neighbourhood's homes. */
function levelPart(f: ItemFeatures, ctx: ScoreContext): number {
	if (f.kind === "community") {
		return f.unitId !== undefined && ctx.likedUnits.has(f.unitId) ? 1 : 0;
	}
	if (f.kind === "home") {
		if (f.communityId !== undefined && ctx.likedPlaces.has(f.communityId))
			return 1;
		return f.unitId !== undefined && ctx.likedUnits.has(f.unitId) ? 0.5 : 0;
	}
	return 0;
}

export interface ItemScore {
	total: number;
	parts: ScoreParts;
}

export function scoreItem(f: ItemFeatures, ctx: ScoreContext): ItemScore {
	const parts: ScoreParts = {
		price: SCORE_WEIGHTS.price * pricePart(f, ctx),
		place: SCORE_WEIGHTS.place * placePart(f, ctx),
		schools: SCORE_WEIGHTS.schools * schoolsPart(f, ctx),
		stated: SCORE_WEIGHTS.stated * statedPart(f, ctx),
		tags: SCORE_WEIGHTS.tags * tagsPart(f, ctx),
		answers: SCORE_WEIGHTS.answers * answersPart(f, ctx),
		level: SCORE_WEIGHTS.level * levelPart(f, ctx),
	};
	let total = 0;
	for (const key of Object.keys(parts) as ScorePart[]) total += parts[key];
	return { total, parts };
}

// ─── The order a deck reads them in ──────────────────────────────────────────

/**
 * Twelve items as the deck wants them: six that fit best, three that fit in
 * a city the buyer has not reacted to, two from the corner of the catalogue
 * they have been shown least, and one from the side of an answered question
 * they did not choose — "Brand-new streets" chosen, a street of mature trees
 * still comes (phase486). With no such answer that slot is a fit.
 *
 * The explore slots are the answer to 「最感兴趣的是第10000个怎么办」 for an
 * item the buyer could not have asked for: every corner comes round.
 */
type SlotKind = "fit" | "near" | "explore" | "other";
const PATTERN: readonly SlotKind[] = [
	"fit",
	"fit",
	"near",
	"fit",
	"explore",
	"fit",
	"near",
	"other",
	"fit",
	"explore",
	"near",
	"fit",
];
/** Each further item from one city counts this much less, so two liked cities both show. */
const SAME_CITY_DISCOUNT = 0.85;
const DISCOUNT_WINDOW = PATTERN.length;

export interface Ranked<T> {
	item: T;
	features: ItemFeatures;
	total: number;
}

/** Which third of the prices an item sits in — an explore corner's second axis. */
function priceBand(
	price: number | undefined,
	cuts: readonly [number, number],
): string {
	if (price === undefined) return "none";
	return price < cuts[0] ? "low" : price < cuts[1] ? "mid" : "high";
}

/**
 * `ranked` best first. `seen` are the ids the buyer has already been shown —
 * what makes a corner "shown least"; those follow, best first, for the loop
 * past the catalogue's end. `limit` stops early: the server asks for a page
 * of a large catalogue, not all of it.
 */
export function interleave<T>(
	ranked: readonly Ranked<T>[],
	ctx: ScoreContext,
	seen: ReadonlySet<string>,
	limit = Number.POSITIVE_INFINITY,
): T[] {
	const prices = ranked
		.map((r) => r.features.price)
		.filter((p): p is number => p !== undefined)
		.sort((a, b) => a - b);
	const cuts: [number, number] = [
		prices[Math.floor(prices.length / 3)] ?? 0,
		prices[Math.floor((prices.length * 2) / 3)] ?? 0,
	];
	const cornerOf = (r: Ranked<T>) =>
		`${r.features.unitId ?? ""}|${priceBand(r.features.price, cuts)}`;

	const shown = new Map<string, number>();
	const left: Ranked<T>[] = [];
	const again: Ranked<T>[] = [];
	for (const r of ranked) {
		if (seen.has(r.features.id)) {
			shown.set(cornerOf(r), (shown.get(cornerOf(r)) ?? 0) + 1);
			again.push(r);
		} else {
			left.push(r);
		}
	}

	const out: Ranked<T>[] = [];
	const cityOf = (r: Ranked<T> | undefined) => r?.features.unitId;
	const recentFrom = (unitId: string | undefined) =>
		unitId === undefined
			? 0
			: out.slice(-DISCOUNT_WINDOW).filter((r) => cityOf(r) === unitId).length;
	const thirdInARow = (r: Ranked<T>) => {
		const city = cityOf(r);
		return (
			city !== undefined &&
			out.length >= 2 &&
			cityOf(out[out.length - 1]) === city &&
			cityOf(out[out.length - 2]) === city
		);
	};

	// Only the head of a long list can win a fit slot after the city step-down;
	// looking further is wasted work on a catalogue of thousands.
	const HEAD = 400;
	const best = (allowed: (r: Ranked<T>) => boolean): Ranked<T> | undefined => {
		for (const pass of [true, false]) {
			let pick: Ranked<T> | undefined;
			let value = Number.NEGATIVE_INFINITY;
			let looked = 0;
			for (const r of left) {
				if (!allowed(r)) continue;
				if (pass && thirdInARow(r)) continue;
				if (++looked > HEAD) break;
				const v =
					r.total > 0
						? r.total * SAME_CITY_DISCOUNT ** recentFrom(cityOf(r))
						: r.total;
				if (v > value) {
					value = v;
					pick = r;
				}
			}
			if (pick !== undefined) return pick;
		}
		return undefined;
	};

	/*
	 * An explore slot reaches for what the buyer has NOT shown a taste for: a
	 * corner in a city they have not reacted to and the price band furthest
	 * from the one they like, the least-shown such corner first (phase462).
	 * Picking merely the least-shown corner's best item landed it next to the
	 * taste — after one liked neighbourhood every "explore" home on production
	 * sat in the same $80K band as the fits.
	 */
	const likedBand =
		ctx.taste.price === undefined
			? undefined
			: priceBand(Math.exp(ctx.taste.price.centre), cuts);
	const BANDS = ["low", "mid", "high"];
	/** 0 for the band furthest from the liked one, 2 for the liked band itself. */
	const bandNearness = (r: Ranked<T>) => {
		if (likedBand === undefined) return 0;
		const at = BANDS.indexOf(priceBand(r.features.price, cuts));
		if (at === -1) return 1;
		return 2 - Math.abs(at - BANDS.indexOf(likedBand));
	};
	const familiarity = (r: Ranked<T>) =>
		(hasCityEvidence(r.features, ctx) ? 1 : 0) + bandNearness(r);
	const least = (): Ranked<T> | undefined => {
		let pick: Ranked<T> | undefined;
		let key = Number.POSITIVE_INFINITY;
		for (const r of left) {
			if (thirdInARow(r)) continue;
			// Unfamiliar first, then least shown among the unfamiliar (capped, so
			// a corner shown twice is not buried under a familiar one); `left` is
			// best-first, so the first item found at the lowest key is that
			// corner's best. Shown-ness first put a never-shown corner just
			// beside the taste ahead of a far one shown once (phase462.1).
			const k =
				familiarity(r) * 3 + Math.min(2, shown.get(cornerOf(r)) ?? 0);
			if (k < key) {
				key = k;
				pick = r;
				if (k === 0) break;
			}
		}
		return pick;
	};

	/*
	 * The side not chosen, question by question in turn: the best place on the
	 * other side of one answer. The budget is left out — its other figure is
	 * not kept, and the explore slots already reach the far price band.
	 */
	const others = ctx.profile.answers
		.map((a) => a.other)
		.filter((o): o is SideMatch => o !== undefined);
	let otherTurn = 0;
	const otherSide = (): Ranked<T> | undefined => {
		for (let k = 0; k < others.length; k++) {
			const side = others[(otherTurn + k) % others.length];
			const pick = best((r) => sideMatches(r.features, side, ctx));
			if (pick !== undefined) {
				otherTurn += k + 1;
				return pick;
			}
		}
		return undefined;
	};

	// The pattern carries on from what has been dealt, so a deck re-dealt after
	// every signal still reaches its near, explore and other slots.
	for (let i = again.length; left.length > 0 && out.length < limit; i++) {
		const slot = PATTERN[i % PATTERN.length];
		const pick =
			(slot === "near"
				? best((r) => !hasCityEvidence(r.features, ctx))
				: slot === "explore"
					? least()
					: slot === "other"
						? otherSide()
						: undefined) ?? best(() => true);
		if (pick === undefined) break;
		left.splice(left.indexOf(pick), 1);
		out.push(pick);
		shown.set(cornerOf(pick), (shown.get(cornerOf(pick)) ?? 0) + 1);
	}
	const rest = out.length < limit ? again.slice(0, limit - out.length) : [];
	return [...out, ...rest].map((r) => r.item);
}

/**
 * The opening hand, for a buyer who has shown nothing yet: each item the one
 * furthest — in city and in price — from those already dealt, so that every
 * reaction rules out the most.
 */
export function spread<T>(
	items: readonly Ranked<T>[],
	limit = Number.POSITIVE_INFINITY,
): T[] {
	const left = [...items];
	// How near each of `left` is to the nearest of those dealt, kept as they are
	// dealt: measured afresh for each, a first feed took over half a minute with 836
	// communities (phase1513).
	const near = left.map(() => Number.POSITIVE_INFINITY);
	const out: Ranked<T>[] = [];
	const gap = (a: ItemFeatures, b: ItemFeatures): number =>
		(a.unitId === b.unitId ? 0 : 1) +
		(a.price !== undefined && b.price !== undefined
			? Math.min(1, Math.abs(Math.log(a.price) - Math.log(b.price)))
			: 0.5);
	while (left.length > 0 && out.length < limit) {
		let pick = 0;
		for (let i = 1; i < left.length; i++) {
			if ((near[i] as number) > (near[pick] as number)) pick = i;
		}
		const [dealt] = left.splice(pick, 1) as [Ranked<T>];
		near.splice(pick, 1);
		out.push(dealt);
		for (let i = 0; i < left.length; i++) {
			near[i] = Math.min(
				near[i] as number,
				gap((left[i] as Ranked<T>).features, dealt.features),
			);
		}
	}
	return out.map((r) => r.item);
}

/** A score as a line a person can read — the dev bundle's score sheet. */
export function explainScore(name: string, score: ItemScore): string {
	const parts = (Object.keys(score.parts) as ScorePart[])
		.filter((k) => Math.abs(score.parts[k]) >= 0.5)
		.map(
			(k) =>
				`${k} ${score.parts[k] > 0 ? "+" : ""}${score.parts[k].toFixed(0)}`,
		);
	return `${score.total.toFixed(0).padStart(3)}  ${name}${parts.length > 0 ? `  (${parts.join(", ")})` : ""}`;
}

// ─── A page of the whole catalogue ───────────────────────────────────────────

export interface RankRequest {
  profile: Profile;
  /** Items the buyer has been shown: never dealt again here, but counted for explore. */
  seen: readonly string[];
  /** How many of each kind to return. */
  limit: number;
  /** Which kinds to rank. Absent → all. */
  kinds?: readonly ItemKind[];
}

/**
 * The next items to deal from a whole catalogue, per kind, best first in the
 * deck's own order — six that fit, three near, two to explore, one from the
 * side not chosen — or the
 * opening hand for a buyer who has shown nothing.
 *
 * This is what lets the 10,000th home be dealt: every page is chosen from
 * everything, not read off a fixed list (`docs/design/recommendation.md` §9).
 * Nothing seen is returned.
 */
export function rankCatalogue(
  items: readonly ItemFeatures[],
  cities: readonly CityUnit[],
  request: RankRequest,
): Record<ItemKind, string[]> {
  const ctx = scoreContext(request.profile, items, cities);
  const seen = new Set(request.seen);
  const knows = knowsBuyer(request.profile);
  const out: Record<ItemKind, string[]> = { community: [], area: [], home: [] };
  for (const kind of request.kinds ?? (['community', 'area', 'home'] as const)) {
    const ranked: Ranked<ItemFeatures>[] = [];
    for (const f of items) {
      if (f.kind !== kind) continue;
      ranked.push({ item: f, features: f, total: scoreItem(f, ctx).total });
    }
    ranked.sort((a, b) => b.total - a.total);
    const order = knows
      ? interleave(ranked, ctx, seen, request.limit + seen.size)
      : spread(
          ranked.filter((r) => !seen.has(r.features.id)),
          request.limit,
        );
    out[kind] = order
      .filter((f) => !seen.has(f.id))
      .slice(0, request.limit)
      .map((f) => f.id);
  }
  return out;
}
