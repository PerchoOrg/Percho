/**
 * The opening questions (phase759): what the buyer said about the move and
 * about how they want to live, read as the deck needs it.
 *
 * Owner, 2026-12-07, on `/demos/feed-questions-v2`: 「可以」. Two parts
 * (`content.ts`, `part`):
 *
 *   · the move — why they are here, how far along, near where. These choose
 *     what the feed is made of and how hard the later answers act:
 *
 *       why     moving   city films first; no question needs a place name
 *               local    no city films; asked the city instead of "near"
 *               looking  nothing more is asked until a like
 *       stage   starting  the answers lean the order (`soft`)
 *               choosing  places that fit come first (`strong`)
 *               homes /   and a place over the budget, or of the wrong kind
 *               ready     of home, is not dealt (`strict`)
 *
 *   · how to live — the budget, the kind of home, schools, what is outside
 *     the door, new or grown in. Each answer is a CONDITION on a place.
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
import type { TradeoffAnswer } from "./signals";

export type Why = "moving" | "local" | "looking";
export type Stage = "starting" | "choosing" | "homes" | "ready";
/** How hard a stated condition acts on the order. */
export type Strength = "soft" | "strong" | "strict";

type Answers = readonly TradeoffAnswer[] | undefined;

/** The eight, in their order. */
export const OPENERS: readonly TradeoffCardV3[] = TRADEOFFS.filter(
	(q) => q.first !== undefined,
).sort((a, b) => (a.first ?? 0) - (b.first ?? 0));

const optionOf = (answers: Answers, cardId: string): string | undefined =>
	answers?.find((a) => a.cardId === cardId)?.option;

export function whyOf(answers: Answers): Why | undefined {
	const v = optionOf(answers, "q-why");
	return v === "moving" || v === "local" || v === "looking" ? v : undefined;
}

export function stageOf(answers: Answers): Stage | undefined {
	const v = optionOf(answers, "q-stage");
	return v === "starting" || v === "choosing" || v === "homes" || v === "ready"
		? v
		: undefined;
}

export function strengthOf(answers: Answers): Strength {
	if (whyOf(answers) === "looking") return "soft";
	const stage = stageOf(answers);
	if (stage === "choosing") return "strong";
	return stage === "homes" || stage === "ready" ? "strict" : "soft";
}

/** Whether homes for sale in the places that fit join the deck. */
export function dealsHomes(answers: Answers): boolean {
	return strengthOf(answers) === "strict";
}

/**
 * Whether an opening question is on this buyer's path. Someone only looking
 * is not asked how far along they are; "near where" is the newcomer's
 * question and "which area" the local's — and with no answer to why, the
 * newcomer's, which anyone can answer.
 */
function applies(q: TradeoffCardV3, why: Why | undefined): boolean {
	if (q.id === "q-stage") return why !== "looking";
	if (q.id === "q-near") return why === undefined || why === "moving";
	if (q.id === "q-area") return why === "local";
	return true;
}

/** The opening questions this buyer is asked, in order. */
export function openingPath(answers: Answers): readonly TradeoffCardV3[] {
	const why = whyOf(answers);
	return OPENERS.filter((q) => applies(q, why));
}

/**
 * Where a question card stands among the opening questions: its number, the
 * path's length, and which are answered. Counted by the answers given, so a
 * question swiped past leaves no gap.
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
		case "unit":
			if (f.unitId === undefined) return undefined;
			return f.unitId === m.value;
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
 * answered with something that narrows. "Not for us", "Nowhere in
 * particular" and the questions about the move itself state none.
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
			// A city is named when the card is dealt: its unit is the option's id.
			const where: OptionMatch | undefined =
				q.id === "q-area"
					? a.option === "any"
						? undefined
						: { field: "unit", value: a.option }
					: q.options?.find((o) => o.id === a.option)?.where;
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
