/**
 * The opening questions (phase759; reworded phase763): what someone said
 * about why they are here and how they want to live, read as the deck needs
 * it.
 *
 * Owner, 2026-12-07, on `/demos/feed-questions-v2`: 「可以」; then, on the
 * first set, 「我们不要assume他们都是买房子的人」 (`/demos/question-card-v2`).
 * So the first answer decides what is asked at all:
 *
 *       why     buying     everything below
 *               renting    not how far along or the budget — every price on
 *                          file is a sale price — and no homes for sale
 *               exploring  nothing more; trade-offs once they like a place
 *               agent      nothing more
 *       live    new        city films first; asked "near where"
 *               yes        no city films; asked which part of Atlanta instead
 *       stage   starting   the answers lean the order (`soft`)
 *      (buyer)  choosing   places that fit come first (`strong`)
 *               homes /    and a place over the budget, or of the wrong kind
 *               ready      of home, is not dealt (`strict`)
 *               not said   as choosing, with homes for sale dealt, for someone
 *                          who said they are buying (phase769)
 *
 * Five since phase773 (owner: 「改成3个问题 最重要的就行」, then 「是否住在亚特兰
 * 大、进行到哪一步 这两个也要问 剩下的可以放到tradeoff卡里慢慢问」); schools,
 * the kind of home, what is outside the door and new or grown in are
 * trade-offs.
 *
 * Near where (or which part) and the budget — and the kind of home, schools,
 * what is outside the door, new or grown in, from a phone that answered them
 * as openers in phase759–767 — are each a CONDITION on a place.
 *
 * A place stands by how many conditions it misses. That is counted here, on
 * the phone, beside the shared score (`@percho/shared/recommend`) rather than
 * inside it: the score's answers part is one answer wide, and six stated
 * conditions have to add up. A trade-off answered later is not a condition —
 * it stays in the score, a tie-breaker among places that stand alike.
 *
 * Pure: answers in, readings out.
 */
import {
	type ItemFeatures,
	type PlaceMatch,
	placeMatches,
} from "@percho/shared/recommend";
import type { OptionMatch, TradeoffCardV3 } from "./card-types";
import { TRADEOFFS } from "./content";
import { isRegion, regionOf } from "./regions";
import type { TradeoffAnswer } from "./signals";

export type Why = "buying" | "renting" | "agent" | "exploring";
export type Stage = "starting" | "choosing" | "homes" | "ready";
/** How hard a stated condition acts on the order. */
export type Strength = "soft" | "strong" | "strict";

type Answers = readonly TradeoffAnswer[] | undefined;

/** The opening questions, in their order. */
export const OPENERS: readonly TradeoffCardV3[] = TRADEOFFS.filter(
	(q) => q.first !== undefined,
).sort((a, b) => (a.first ?? 0) - (b.first ?? 0));

const optionOf = (answers: Answers, cardId: string): string | undefined =>
	answers?.find((a) => a.cardId === cardId)?.option;

/**
 * Why someone is here. "looking" is phase759's word for exploring; its
 * "moving" and "local" said nothing of buying, and read as no answer.
 */
export function whyOf(answers: Answers): Why | undefined {
	const v = optionOf(answers, "q-why");
	if (v === "looking") return "exploring";
	return v === "buying" || v === "renting" || v === "agent" || v === "exploring"
		? v
		: undefined;
}

/**
 * Whether they would be new to Atlanta: true, false (they live here), or
 * undefined when not said. phase759 asked it inside "why".
 */
export function newHereOf(answers: Answers): boolean | undefined {
	const live = optionOf(answers, "q-live");
	if (live === "new") return true;
	if (live === "yes") return false;
	const was = optionOf(answers, "q-why");
	return was === "moving" ? true : was === "local" ? false : undefined;
}

export function stageOf(answers: Answers): Stage | undefined {
	const v = optionOf(answers, "q-stage");
	return v === "starting" || v === "choosing" || v === "homes" || v === "ready"
		? v
		: undefined;
}

/** A buyer, or someone who has not said: the questions about buying are theirs. */
function mayBuy(why: Why | undefined): boolean {
	return why === undefined || why === "buying";
}

export function strengthOf(answers: Answers): Strength {
	// Only a buyer is narrowed.
	const why = whyOf(answers);
	if (!mayBuy(why)) return "soft";
	const stage = stageOf(answers);
	// Not said — skipped, or from phase769's three: someone buying.
	if (stage === undefined) return why === "buying" ? "strong" : "soft";
	if (stage === "choosing") return "strong";
	return stage === "homes" || stage === "ready" ? "strict" : "soft";
}

/** Whether homes for sale in the places that fit join the deck. */
export function dealsHomes(answers: Answers): boolean {
	if (stageOf(answers) === undefined) return whyOf(answers) === "buying";
	return strengthOf(answers) === "strict";
}

/**
 * When the deck may ask at all: an agent is asked nothing after the first
 * question, and someone exploring nothing until they like a place — a
 * question then has a reason.
 */
export function asks(answers: Answers): "always" | "after-like" | "never" {
	const why = whyOf(answers);
	return why === "agent"
		? "never"
		: why === "exploring"
			? "after-like"
			: "always";
}

/** The questions only a buyer is asked. */
const BUYING = new Set(["q-stage", "q-budget"]);
/** The questions about where: someone moving is asked them, someone exploring is not. */
const WHERE = new Set(["q-live", "q-near", "q-area"]);

/** Whether an opening question is on this person's path. */
function applies(
	q: TradeoffCardV3,
	why: Why | undefined,
	newHere: boolean | undefined,
): boolean {
	if (q.id === "q-why") return true;
	if (why === "agent") return false;
	if (BUYING.has(q.id)) return mayBuy(why);
	if (WHERE.has(q.id)) {
		if (why === "exploring") return false;
		// "Near where" is for someone new, and for someone who has not said —
		// anyone can answer it; "which part" for someone who lives here.
		if (q.id === "q-near") return newHere !== false;
		if (q.id === "q-area") return newHere === false;
	}
	return true;
}

/** The opening questions this person is asked, in order. */
export function openingPath(answers: Answers): readonly TradeoffCardV3[] {
	const why = whyOf(answers);
	const newHere = newHereOf(answers);
	return OPENERS.filter((q) => applies(q, why, newHere));
}

/**
 * Where a question stands in this person's opening: its number, the path's
 * length, and which are answered. Counted by the answers given, so a question
 * swiped past leaves no gap. Back in phase779 (owner, 2026-12-07: 「还是改成之
 * 前问题进度模式 现在很confuse」) after phase763 took it out.
 */
export function openingProgress(
	cardId: string,
	answers: Answers,
): { number: number; steps: { id: string; done: boolean; here: boolean }[] } {
	const path = openingPath(answers);
	const done = (id: string) => answers?.some((a) => a.cardId === id) ?? false;
	const before = path.filter((q) => q.id !== cardId && done(q.id)).length;
	const filled = before + (done(cardId) ? 1 : 0);
	return {
		number: Math.min(before + 1, path.length),
		steps: path.map((q, i) => ({
			id: q.id,
			done: i < filled,
			here: i === before && i >= filled,
		})),
	};
}

// ─── Conditions ──────────────────────────────────────────────────────────────

export interface Condition {
	/** Missing it takes the place out of a `strict` deck: the budget, the kind of home. */
	strict: boolean;
	/** Whether a place meets it; undefined when the place has no figure to say. */
	fit: (f: ItemFeatures) => boolean | undefined;
}

const NO_CITIES = { cityMinutes: new Map<string, number>() };

/** Straight-line miles between two points — near enough at a metro's scale. */
function miles(
	a: { lat: number; lng: number },
	b: { lat: number; lng: number },
): number {
	const y = (a.lat - b.lat) * 69;
	const x = (a.lng - b.lng) * 69 * Math.cos((a.lat * Math.PI) / 180);
	return Math.hypot(x, y);
}

function optionFit(f: ItemFeatures, m: OptionMatch): boolean | undefined {
	switch (m.field) {
		case "priceBand":
			// A city's median is not what a home in it costs.
			if (f.kind === "area" || f.price === undefined) return undefined;
			return f.price >= m.from && f.price < m.to;
		case "near":
			if (f.point === undefined) return undefined;
			return miles(f.point, m) <= m.miles;
		case "region": {
			const region = regionOf(f);
			return region === undefined ? undefined : region === m.value;
		}
	}
}

/** Whether a place has the figure a door's matcher reads. */
function knows(f: ItemFeatures, m: PlaceMatch): boolean {
	switch (m.field) {
		case "homeKind":
			return f.homeKinds !== undefined;
		case "built":
			return f.built !== undefined;
		case "grade":
			return f.grade !== undefined;
		case "priceNear":
			return f.price !== undefined;
		default:
			return true;
	}
}

function doorFit(f: ItemFeatures, m: PlaceMatch): boolean | undefined {
	// A city's film is of no kind of home, age or school zone.
	if (f.kind === "area" || !knows(f, m)) return undefined;
	return placeMatches(f, m, NO_CITIES);
}

/**
 * What the buyer has asked of a place: one condition per opening question
 * answered with something that narrows. "Not for us" and the questions
 * about the person — why, whether they live here, how far along — state none.
 */
export function conditionsOf(answers: Answers): Condition[] {
	const out: Condition[] = [];
	for (const a of answers ?? []) {
		const q = TRADEOFFS.find((t) => t.id === a.cardId);
		if (!q) continue;
		// The two-figure budget, answered before the bands: around its figure.
		if (q.retired) {
			const value = a.value;
			if (value !== undefined) {
				out.push({
					strict: true,
					fit: (f) => doorFit(f, { field: "priceNear", value }),
				});
			}
			continue;
		}
		if (q.first === undefined) continue;
		if (a.option !== undefined) {
			// A row the bank has says what it asks; the parts of the metro are
			// named when the card is dealt, and the option's id is the region.
			const option = a.option;
			const where: OptionMatch | undefined =
				q.options?.find((o) => o.id === option)?.where ??
				(q.axis === "near" && isRegion(option)
					? { field: "region", value: option }
					: undefined);
			if (where) {
				out.push({
					strict: where.field === "priceBand",
					fit: (f) => optionFit(f, where),
				});
			}
			continue;
		}
		if (q.options !== undefined) continue;
		const side = a.chose === "left" ? q.left : q.right;
		const place = side.place;
		if (side.open || place === undefined) continue;
		out.push({
			strict: place.field === "homeKind",
			fit: (f) => doorFit(f, place),
		});
	}
	return out;
}

/** A place with no figure for a condition half-misses it. */
const UNKNOWN = 0.5;

/** How a place stands against the conditions. */
export function standingOf(
	f: ItemFeatures,
	conditions: readonly Condition[],
): { misses: number; out: boolean } {
	let misses = 0;
	let out = false;
	for (const c of conditions) {
		const fit = c.fit(f);
		if (fit === undefined) misses += UNKNOWN;
		else if (!fit) {
			misses += 1;
			if (c.strict) out = true;
		}
	}
	return { misses, out };
}

/**
 * What a miss takes off a place's score. `soft`: a tenth of the scale each,
 * so the places that fit lead and the deck still mixes. Otherwise more than
 * the whole scale, so no score lifts a place over one that misses less.
 */
export function missPenalty(strength: Strength): number {
	return strength === "soft" ? 10 : 200;
}
