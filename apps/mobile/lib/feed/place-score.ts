/**
 * How well a place fits what a buyer has shown — the one score the feed
 * orders communities and city films by (phase425; the design is
 * `docs/design/recommendation.md` §2–§5).
 *
 * Until now a like moved its city's tally and nothing else: a buyer who
 * hearted three $800K places with lakes was shown more of those three CITIES,
 * at any price. This reads the liked places' own figures — the ones their
 * cards print — and scores every other place against them.
 *
 * ── A sum of named parts, not a model ───────────────────────────────────────
 *
 * Each part is one plain reason ("a city you liked", "close in price"), so a
 * score can be read back to the person it was made for (`explainScore`). It
 * is hand-written arithmetic on purpose: there is no data to train on, and
 * the FMLS agreement forbids running Licensed Data through AI once homes are
 * scored by the same table.
 *
 * ── Facts, not weights ──────────────────────────────────────────────────────
 *
 * Nothing here is stored. `signals` records WHICH places were liked or looked
 * into; their price and character are read off the pool at ranking time, as
 * `TradeoffAnswer` does for questions. A figure the server corrects tomorrow
 * re-ranks every earlier like with no migration.
 *
 * ── What never enters it ────────────────────────────────────────────────────
 *
 * Who lives in a place, and who the buyer is. The `family` dim is left out of
 * the character tags; school grade counts only when the buyer raised Schools
 * themselves (owner, 2026-11-28: 「同意」) and is never inferred from likes.
 *
 * Pure: no store reads, no clock.
 */
import type { PriorityWeights } from "@percho/shared/priorities";
import { GRADES, dollars, minutes } from "../you/liked-facts";
import type { CommunityCardV3, FeedCardV3, PlaceMatch } from "./card-types";
import { TRADEOFFS } from "./content";
import type { GeoUnit } from "./geo-unit";
import type { SignalState } from "./signals";

/**
 * The most each part can add; they sum to 100. `answers` was 10 until phase428
 * and one answer moved a place by 5 — the owner asked that an answer visibly
 * help the feed (2026-11-29), so one answer now moves it by the full 15.
 */
export const SCORE_WEIGHTS = {
	place: 28,
	price: 22,
	stated: 13,
	tags: 12,
	answers: 15,
	level: 10,
} as const;

export type ScorePart = keyof typeof SCORE_WEIGHTS;
export type ScoreParts = Readonly<Record<ScorePart, number>>;

/** A tally past this says no more — as `GEO_CAP` has it for the old ledger. */
const TALLY_CAP = 3;
/** A thumbs-down, or a quick swipe past, counts half against a place's city. */
const NEGATIVE_SHARE = 0.5;
/** A city this close to a liked one shares some of its lift. */
const NEIGHBOUR_MILES = 9;
const NEIGHBOUR_SHARE = 0.4;
/** Within 15% of the liked price is a full match; past ~2× it counts against. */
const PRICE_NEAR = 0.15;
const PRICE_FAR = 0.75;
const PRICE_FLOOR = -0.6;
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
/** One answer on a side is the whole of the answers part. */
const ANSWER_SPAN = 1;

/**
 * Dims that describe who lives somewhere, or a school — never a taste to
 * infer (see the header).
 */
const NOT_A_TAG = new Set(["family", "schools"]);

/** What a place's card says about it, as numbers. Absent → the card has none. */
export interface PlaceFeatures {
	/** The card's id: a community's, or `area-<unit id>`. */
	id: string;
	kind: "community" | "area";
	/** The city it is in — its own unit, for a city. */
	unitId?: string;
	point?: { lat: number; lng: number };
	price?: number;
	/** Index into `GRADES`: 0 is the best letter. */
	grade?: number;
	minutes?: number;
	tags: readonly string[];
}

function cellFigures(
	cells: readonly { value: string; label: string; topic?: string }[],
): Pick<PlaceFeatures, "price" | "grade" | "minutes"> & { newBuild: boolean } {
	let price: number | undefined;
	let grade: number | undefined;
	let mins: number | undefined;
	let newBuild = false;
	for (const cell of cells) {
		const d = dollars(cell.value);
		if (d !== null && price === undefined) {
			price = d;
			newBuild = cell.label.startsWith("new homes");
			continue;
		}
		if (cell.topic === "schools" && GRADES.includes(cell.value)) {
			grade = GRADES.indexOf(cell.value);
			continue;
		}
		const m = minutes(cell.value);
		if (m !== null && mins === undefined) mins = m;
	}
	return {
		...(price !== undefined ? { price } : {}),
		...(grade !== undefined ? { grade } : {}),
		...(mins !== undefined ? { minutes: mins } : {}),
		newBuild,
	};
}

/**
 * What a neighbourhood is like, in the words the place questions use
 * (phase427) — on top of its own dims:
 *
 *   `new_build` — its price line is "new homes from".
 *   `club`      — a country club by name, or its film has its own golf course.
 *   `trails`    — outdoors in its dims, or its film has its own lake or trail.
 *   `dining`    — lively in its dims, or its chips count the restaurants near.
 *
 * "Its own" is a tour segment named after the neighbourhood — "White Columns
 * Golf Course" — not the public course the film drives to.
 */
function placeTags(card: CommunityCardV3, newBuild: boolean): string[] {
	const dims = card.dims ?? [];
	const own = (card.tourSegments ?? [])
		.filter((s) => s.name.startsWith(card.name))
		.map((s) => s.name);
	const tags = new Set<string>(
		dims.filter((d) => !NOT_A_TAG.has(d)) as string[],
	);
	if (newBuild) tags.add("new_build");
	if (/country club/i.test(card.name) || own.some((n) => /golf/i.test(n))) {
		tags.add("club");
	}
	if (
		dims.includes("outdoors") ||
		dims.includes("trails") ||
		own.some((n) => /lake|trail/i.test(n))
	) {
		tags.add("trails");
	}
	if (
		dims.includes("hip") ||
		dims.includes("nightlife") ||
		(card.signals ?? []).some((s) => /restaurant/i.test(s.label))
	) {
		tags.add("dining");
	}
	return [...tags];
}

export function communityFeatures(card: CommunityCardV3): PlaceFeatures {
	const { newBuild, ...figures } = cellFigures(card.glance?.cells ?? []);
	return {
		id: card.id,
		kind: "community",
		...(card.geoUnitId ? { unitId: card.geoUnitId } : {}),
		...(card.lat !== undefined && card.lng !== undefined
			? { point: { lat: card.lat, lng: card.lng } }
			: {}),
		...figures,
		tags: placeTags(card, newBuild),
	};
}

export function areaFeatures(unit: GeoUnit): PlaceFeatures {
	const { newBuild: _unused, ...figures } = cellFigures(
		unit.glance?.cells ?? [],
	);
	return {
		id: `area-${unit.id}`,
		kind: "area",
		unitId: unit.id,
		point: unit.centroid,
		...figures,
		tags: [],
	};
}

/** What the liked and looked-into places have in common. */
export interface Taste {
	/** The liked places' price, as a weighted mean of log dollars. */
	price?: { centre: number; weight: number };
	tags: Readonly<Record<string, number>>;
	/** Cities hearted on their own card — their communities are the next step. */
	likedUnits: ReadonlySet<string>;
}

export function tasteOf(
	signals: SignalState,
	communities: readonly CommunityCardV3[],
): Taste {
	const liked = new Set(signals.likedCommunityIds);
	const passed = new Set(signals.passedCommunityIds);
	const interest = signals.interest ?? {};
	const tags: Record<string, number> = {};
	let priceSum = 0;
	let priceWeight = 0;

	for (const card of communities) {
		// One place, one weight: a thumbs-down, else a like, else what looking
		// into it was worth.
		const w = passed.has(card.id)
			? -NEGATIVE_SHARE
			: liked.has(card.id)
				? 1
				: Math.max(-NEGATIVE_SHARE, Math.min(1, interest[card.id] ?? 0));
		if (w === 0) continue;
		const f = communityFeatures(card);
		for (const tag of f.tags) tags[tag] = (tags[tag] ?? 0) + w;
		// Only what drew the buyer says where their price sits: a place turned
		// down for its streets says nothing about the money.
		if (w > 0 && f.price !== undefined) {
			priceSum += Math.log(f.price) * w;
			priceWeight += w;
		}
	}

	// A budget answered is said outright: as strong as two likes at that figure.
	for (const answer of signals.answers ?? []) {
		if (answer.value === undefined || answer.value <= 0) continue;
		priceSum += Math.log(answer.value) * BUDGET_WEIGHT;
		priceWeight += BUDGET_WEIGHT;
	}

	return {
		...(priceWeight > 0
			? { price: { centre: priceSum / priceWeight, weight: priceWeight } }
			: {}),
		tags,
		likedUnits: new Set(signals.likedAreaIds ?? []),
	};
}

/** What a score needs that is not the place under scoring. Build once per rank. */
export interface ScoreContext {
	signals: SignalState;
	taste: Taste;
	units: ReadonlyMap<string, GeoUnit>;
	/** Each stated priority, 0 (left neutral) to 1 ("the whole reason"). */
	stated: { schools: number; cost: number; commute: number };
	/** 0–1 standing among places of its kind: 1 is the cheapest, the closest. */
	cheap: ReadonlyMap<string, number>;
	close: ReadonlyMap<string, number>;
	/** Each filmed city's drive downtown, by unit id — `cityDrive` reads it. */
	cityMinutes: ReadonlyMap<string, number>;
}

/**
 * How far above neutral the buyer raised a priority. `defaultWeights` is 1 for
 * everything — "said nothing" — so only a raise is a statement; the feed does
 * not rank on a default.
 */
function raised(weight: number | undefined): number {
	return Math.max(0, Math.min(2, (weight ?? 1) - 1)) / 2;
}

function standing(
	places: readonly PlaceFeatures[],
	figure: (f: PlaceFeatures) => number | undefined,
	into: Map<string, number>,
): void {
	const having = places.filter((f) => figure(f) !== undefined);
	if (having.length < 2) return;
	const values = having.map((f) => figure(f) as number).sort((a, b) => a - b);
	const span = values.length - 1;
	for (const f of having) {
		// The lowest figure stands at 1; equal figures stand together.
		into.set(f.id, 1 - values.indexOf(figure(f) as number) / span);
	}
}

export function scoreContext(
	signals: SignalState,
	pool: {
		communities: readonly CommunityCardV3[];
		geoUnits: readonly GeoUnit[];
	},
	priorities?: PriorityWeights,
): ScoreContext {
	const cheap = new Map<string, number>();
	const close = new Map<string, number>();
	// A city's median and a community's own figure are different measures, and
	// "to downtown" is a different trip from "to the highway": each kind
	// stands among its own.
	for (const places of [
		pool.communities.map(communityFeatures),
		pool.geoUnits.filter((u) => u.glance).map(areaFeatures),
	]) {
		standing(places, (f) => f.price, cheap);
		standing(places, (f) => f.minutes, close);
	}
	return {
		signals,
		taste: tasteOf(signals, pool.communities),
		units: new Map(pool.geoUnits.map((u) => [u.id, u])),
		stated: {
			schools: raised(priorities?.schools),
			cost: raised(priorities?.cost),
			commute: raised(priorities?.commute),
		},
		cheap,
		close,
		cityMinutes: new Map(
			pool.geoUnits.flatMap((u) => {
				const m = areaFeatures(u).minutes;
				return m === undefined ? [] : [[u.id, m] as const];
			}),
		),
	};
}

/** Whether the buyer raised any priority the feed can rank on. */
export function hasStatedForFeed(ctx: ScoreContext): boolean {
	return ctx.stated.schools + ctx.stated.cost + ctx.stated.commute > 0;
}

function clamp(v: number, lo: number, hi: number): number {
	return Math.max(lo, Math.min(hi, v));
}

function miles(
	a: { lat: number; lng: number },
	b: { lat: number; lng: number },
): number {
	const x = (a.lng - b.lng) * 57.2;
	const y = (a.lat - b.lat) * 69;
	return Math.sqrt(x * x + y * y);
}

/** A city's standing with the buyer: likes less half the turn-downs. */
function unitNet(signals: SignalState, unitId: string): number | undefined {
	const g = signals.geo.find((x) => x.unitId === unitId);
	return g === undefined ? undefined : g.right - g.left * NEGATIVE_SHARE;
}

/** Whether the buyer has reacted to this place's city at all. */
export function hasCityEvidence(f: PlaceFeatures, ctx: ScoreContext): boolean {
	return f.unitId !== undefined && unitNet(ctx.signals, f.unitId) !== undefined;
}

function placePart(f: PlaceFeatures, ctx: ScoreContext): number {
	const own =
		f.unitId === undefined ? undefined : unitNet(ctx.signals, f.unitId);
	if (own !== undefined && own !== 0)
		return clamp(own, -TALLY_CAP, TALLY_CAP) / TALLY_CAP;
	const at =
		f.point ?? (f.unitId ? ctx.units.get(f.unitId)?.centroid : undefined);
	if (at === undefined) return 0;
	let best = 0;
	for (const g of ctx.signals.geo) {
		if (g.unitId === f.unitId) continue;
		const net = g.right - g.left * NEGATIVE_SHARE;
		if (net <= 0) continue;
		const centre = ctx.units.get(g.unitId)?.centroid;
		if (centre === undefined || miles(at, centre) > NEIGHBOUR_MILES) continue;
		best = Math.max(
			best,
			(NEIGHBOUR_SHARE * Math.min(net, TALLY_CAP)) / TALLY_CAP,
		);
	}
	return best;
}

function pricePart(f: PlaceFeatures, ctx: ScoreContext): number {
	// A city film is not priced like a neighbourhood: its figure is a median
	// over everything in it.
	if (f.kind === "area" || f.price === undefined) return 0;
	const liked = ctx.taste.price;
	if (liked === undefined) return 0;
	const gap = Math.abs(Math.log(f.price) - liked.centre);
	const fit =
		gap <= PRICE_NEAR
			? 1
			: gap >= PRICE_FAR
				? PRICE_FLOOR
				: 1 -
					((gap - PRICE_NEAR) / (PRICE_FAR - PRICE_NEAR)) * (1 - PRICE_FLOOR);
	return fit * Math.min(1, liked.weight / PRICE_CONFIDENCE);
}

function statedPart(f: PlaceFeatures, ctx: ScoreContext): number {
	const { schools, cost, commute } = ctx.stated;
	let said = 0;
	let sum = 0;
	const add = (weight: number, standing: number | undefined) => {
		if (weight === 0 || standing === undefined) return;
		said += weight;
		sum += weight * (standing * 2 - 1);
	};
	add(
		schools,
		f.grade === undefined ? undefined : 1 - f.grade / (GRADES.length - 1),
	);
	add(cost, ctx.cheap.get(f.id));
	add(commute, ctx.close.get(f.id));
	return said === 0 ? 0 : sum / Math.max(1, said);
}

function tagsPart(f: PlaceFeatures, ctx: ScoreContext): number {
	if (f.tags.length === 0) return 0;
	let sum = 0;
	for (const tag of f.tags) {
		sum += clamp(ctx.taste.tags[tag] ?? 0, -TAG_CAP, TAG_CAP) / TAG_CAP;
	}
	// √n, so a place with five tags is not five times the match of one with one.
	return clamp(sum / Math.sqrt(f.tags.length), -1, 1);
}

/** Whether a place falls on one side of a place question. */
export function placeMatches(
	f: PlaceFeatures,
	match: PlaceMatch,
	ctx: Pick<ScoreContext, "cityMinutes">,
): boolean {
	switch (match.field) {
		case "priceNear":
			// A city's figure is a median over everything in it, not a price.
			if (f.kind === "area" || f.price === undefined || !match.value) {
				return false;
			}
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
	}
}

/**
 * The place questions answered, read against this place at ranking time — the
 * answer is the fact, the matcher is read now, as `TradeoffAnswer` has it.
 * Only place questions count here: a question about the inside of a house
 * says nothing about a neighbourhood.
 */
function answersPart(f: PlaceFeatures, ctx: ScoreContext): number {
	let sum = 0;
	for (const answer of ctx.signals.answers ?? []) {
		const q = TRADEOFFS.find((t) => t.id === answer.cardId);
		if (!q?.places) continue;
		const chosen = answer.chose === "left" ? q.left : q.right;
		const other = answer.chose === "left" ? q.right : q.left;
		// The budget speaks through the price part (`tasteOf`); counting it here
		// as well would let one answer outweigh every like.
		if (chosen.place?.field === "priceNear") continue;
		if (chosen.place && placeMatches(f, chosen.place, ctx)) sum += ANSWER_FOR;
		else if (other.place && placeMatches(f, other.place, ctx)) {
			sum -= ANSWER_AGAINST;
		}
	}
	return clamp(sum / ANSWER_SPAN, -1, 1);
}

export interface PlaceScore {
	total: number;
	parts: ScoreParts;
}

export function scorePlace(f: PlaceFeatures, ctx: ScoreContext): PlaceScore {
	const parts: ScoreParts = {
		place: SCORE_WEIGHTS.place * placePart(f, ctx),
		price: SCORE_WEIGHTS.price * pricePart(f, ctx),
		stated: SCORE_WEIGHTS.stated * statedPart(f, ctx),
		tags: SCORE_WEIGHTS.tags * tagsPart(f, ctx),
		answers: SCORE_WEIGHTS.answers * answersPart(f, ctx),
		level:
			f.kind === "community" &&
			f.unitId !== undefined &&
			ctx.taste.likedUnits.has(f.unitId)
				? SCORE_WEIGHTS.level
				: 0,
	};
	let total = 0;
	for (const key of Object.keys(parts) as ScorePart[]) total += parts[key];
	return { total, parts };
}

// ─── The order a deck reads them in ──────────────────────────────────────────

/**
 * Twelve places as the deck wants them: seven that fit best, three that fit
 * on price and character in a city the buyer has not reacted to, two from the
 * corner of the pool they have been shown least.
 *
 * The explore slots are the answer to 「最感兴趣的是第10000个怎么办」 for a
 * place the buyer could not have asked for: every corner comes round.
 */
type SlotKind = "fit" | "near" | "explore";
const PATTERN: readonly SlotKind[] = [
	"fit",
	"fit",
	"near",
	"fit",
	"explore",
	"fit",
	"near",
	"fit",
	"fit",
	"explore",
	"near",
	"fit",
];
/** Each further place from one city counts this much less, so two liked cities both show. */
const SAME_CITY_DISCOUNT = 0.85;
const DISCOUNT_WINDOW = PATTERN.length;

export interface Ranked<T> {
	item: T;
	features: PlaceFeatures;
	total: number;
}

/** Which third of the pool's prices a place sits in — an explore corner's second axis. */
function priceBand(
	price: number | undefined,
	cuts: readonly [number, number],
): string {
	if (price === undefined) return "none";
	return price < cuts[0] ? "low" : price < cuts[1] ? "mid" : "high";
}

/**
 * `ranked` best first. `seen` are the ids the buyer has already been shown —
 * what makes a corner "shown least".
 */
export function interleave<T>(
	ranked: readonly Ranked<T>[],
	ctx: ScoreContext,
	seen: ReadonlySet<string>,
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

	// Only what is still to be shown takes a slot; what has been seen follows,
	// best first, for the loop past the pool's end.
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

	const best = (allowed: (r: Ranked<T>) => boolean): Ranked<T> | undefined => {
		let pick: Ranked<T> | undefined;
		let value = Number.NEGATIVE_INFINITY;
		for (const pass of [true, false]) {
			for (const r of left) {
				if (!allowed(r)) continue;
				if (pass && thirdInARow(r)) continue;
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
		return pick;
	};

	const least = (): Ranked<T> | undefined => {
		let pick: Ranked<T> | undefined;
		let count = Number.POSITIVE_INFINITY;
		for (const r of left) {
			if (thirdInARow(r)) continue;
			const n = shown.get(cornerOf(r)) ?? 0;
			// `left` is best-first, so the first place found in the least-shown
			// corner is that corner's best.
			if (n < count) {
				count = n;
				pick = r;
			}
		}
		return pick;
	};

	// The pattern carries on from what has been dealt, so a deck re-dealt after
	// every signal still reaches its near and explore slots.
	for (let i = again.length; left.length > 0; i++) {
		const slot = PATTERN[i % PATTERN.length];
		const pick =
			(slot === "near"
				? best((r) => !hasCityEvidence(r.features, ctx))
				: slot === "explore"
					? least()
					: undefined) ?? best(() => true);
		if (pick === undefined) break;
		left.splice(left.indexOf(pick), 1);
		out.push(pick);
		shown.set(cornerOf(pick), (shown.get(cornerOf(pick)) ?? 0) + 1);
	}
	return [...out, ...again].map((r) => r.item);
}

/**
 * The opening hand, for a buyer who has shown nothing yet: each place the one
 * furthest — in city and in price — from those already dealt, so that every
 * reaction rules out the most.
 */
export function spread<T>(items: readonly Ranked<T>[]): T[] {
	const left = [...items];
	const out: Ranked<T>[] = [];
	const gap = (a: PlaceFeatures, b: PlaceFeatures): number =>
		(a.unitId === b.unitId ? 0 : 1) +
		(a.price !== undefined && b.price !== undefined
			? Math.min(1, Math.abs(Math.log(a.price) - Math.log(b.price)))
			: 0.5);
	while (left.length > 0) {
		let pick = 0;
		let far = -1;
		for (let i = 0; i < left.length && out.length > 0; i++) {
			const f = (left[i] as Ranked<T>).features;
			let nearest = Number.POSITIVE_INFINITY;
			for (const o of out) nearest = Math.min(nearest, gap(f, o.features));
			if (nearest > far) {
				far = nearest;
				pick = i;
			}
		}
		out.push(...left.splice(pick, 1));
	}
	return out.map((r) => r.item);
}

/**
 * The dev bundle's score sheet: the cards from `from` on, one line each, as
 * the ranking sees them now. Cards the score does not rank are left out.
 */
export function scoreSheet(
	cards: readonly FeedCardV3[],
	from: number,
	ctx: ScoreContext,
): string {
	const lines: string[] = [];
	for (const card of cards.slice(from)) {
		if (card.kind === "community") {
			lines.push(
				explainScore(card.name, scorePlace(communityFeatures(card), ctx)),
			);
		} else if (card.kind === "area") {
			lines.push(
				explainScore(
					`${card.unit.name} (city)`,
					scorePlace(areaFeatures(card.unit), ctx),
				),
			);
		}
	}
	return lines.join("\n");
}

/** A score as a line a person can read — the dev bundle's score sheet. */
export function explainScore(name: string, score: PlaceScore): string {
	const parts = (Object.keys(score.parts) as ScorePart[])
		.filter((k) => Math.abs(score.parts[k]) >= 0.5)
		.map(
			(k) =>
				`${k} ${score.parts[k] > 0 ? "+" : ""}${score.parts[k].toFixed(0)}`,
		);
	return `${score.total.toFixed(0).padStart(3)}  ${name}${parts.length > 0 ? `  (${parts.join(", ")})` : ""}`;
}
