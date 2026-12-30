/**
 * The opening questions (phase759; reworded phase763; two since phase786):
 * what someone said about why they are here, and a buyer's budget, read as
 * the deck needs it.
 *
 * Owner, 2026-12-07, on `/demos/feed-questions-v2`: 「可以」; then, on the
 * first set, 「我们不要assume他们都是买房子的人」 (`/demos/question-card-v2`).
 * So the first answer decides what is asked at all:
 *
 *       why     buying     the budget, one film later; places that fit come
 *                          first (`strong`), and homes for sale are dealt
 *               renting    nothing more — every price on file is a sale price
 *               exploring  nothing more; trade-offs once they like a place
 *               agent      nothing more
 *               not said   nothing more of the opening; the trade-offs they
 *                          answer lean the order (`soft`)
 *
 * Why is asked after the third film, not before the first (phase1514,
 * `isQuestionPosition`). Until then someone who had not said was asked the
 * budget too; a question card passed by is not followed by another.
 *
 * An agent — by their account, by "I'm a real estate agent" tapped
 * (`state/role-ask.ts`) or by an old "agent" answer — is not asked why: they
 * are asked where most of their clients buy (`q-agent-area`), and nothing
 * after it (phase1081).
 *
 * phase773 asked five: also whether they live in Atlanta, near where (or
 * which part) and how far along. The owner took them out (phase786):
 * 「你住在亚特兰大吗 想住在哪一带附近 这些没必要， 如果没有明显的用户的
 * benefit，多余的动作只会增加用户的流失 用户很多的动作已经说明需求了，比如
 * filter的筛选，search的小区和城市」, and 「可以」 to how far along with them —
 * it only set how hard the answers act, which no one sees. Where someone wants
 * to be is now read from what they do: the Search tab's conditions and
 * searches (`search-signals.ts`) and their likes. A Price chosen in Search
 * is the budget said, and the question is not asked (`settled`).
 *
 * The budget is a CONDITION on a place; so is each condition chosen in
 * Search (`search-signals.ts`), counted beside it by the deck.
 *
 * A place stands by how many conditions it misses. That is counted here, on
 * the phone, beside the shared score (`@percho/shared/recommend`) rather than
 * inside it: the score's answers part is one answer wide, and several stated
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
import { regionOf } from "@percho/shared/regions";
import type { OptionMatch, TradeoffCardV3 } from "./card-types";
import { TRADEOFFS } from "./content";
import type { TradeoffAnswer } from "./signals";

export type Why = "buying" | "renting" | "agent" | "exploring";
/** How hard a stated condition acts on the order. */
export type Strength = "soft" | "strong";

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
 * Why, as the deck reads it: an agent's account is an agent whatever was
 * answered.
 */
function whyNow(answers: Answers, agent: boolean): Why | undefined {
	return agent ? "agent" : whyOf(answers);
}

/** Only someone who said they are buying is narrowed. */
export function strengthOf(answers: Answers): Strength {
	return whyOf(answers) === "buying" ? "strong" : "soft";
}

/** Whether homes for sale in the places that fit join the deck: a buyer's. */
export function dealsHomes(answers: Answers): boolean {
	return whyOf(answers) === "buying";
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

/** An agent's one question: where most of their clients buy. */
export const AGENT_QUESTION_ID = "q-agent-area";

/**
 * A deck once its holder turns out to be an agent: the buyer's questions from
 * `from` on leave it, and the agent's own stays (phase1513). An agent opens on
 * Search, so their feed is dealt with that question already in it.
 */
export function withoutBuyerQuestions<T extends { id: string; kind: string }>(
	deck: readonly T[],
	from: number,
): T[] {
	return deck.filter(
		(c, i) => i < from || c.kind !== "tradeoff" || c.id === AGENT_QUESTION_ID,
	);
}

/**
 * The opening questions this person is asked, in order. `settled` holds the
 * questions what they did in Search already answered (`settledBySearch`);
 * `agent`, an agent's account (`GenerateFeedInput.agent`).
 */
export function openingPath(
	answers: Answers,
	settled?: ReadonlySet<string>,
	agent = false,
): readonly TradeoffCardV3[] {
	const why = whyNow(answers, agent);
	return OPENERS.filter((q) => {
		if (why === "agent") return q.id === AGENT_QUESTION_ID;
		if (q.id === AGENT_QUESTION_ID) return false;
		if (q.id === "q-why") return true;
		if (settled?.has(q.id)) return false;
		return q.id === "q-budget" ? why === "buying" : true;
	});
}

/**
 * The trade-offs each kind of person is asked (owner, 2026-12-20, on
 * `/demos/question-review-v2`, with 「租房也问新旧」「经纪人不问价位」):
 *
 *       buying, or not said   every one
 *       renting               every one but gated-or-fees: the landlord pays
 *                             the association
 *       exploring             established-or-new and Saturday, once they like
 *                             a place (`asks`) — nothing of money or schools
 *       agent                 none (`openingPath` holds their one question)
 */
const EXPLORING_ASKS: ReadonlySet<string> = new Set([
	"to-trees-vs-new-streets",
	"to-saturday",
]);
const RENTING_SKIPS: ReadonlySet<string> = new Set(["to-gate"]);

export function asksTradeoff(
	answers: Answers,
	agent: boolean,
	cardId: string,
): boolean {
	switch (whyNow(answers, agent)) {
		case "agent":
			return false;
		case "exploring":
			return EXPLORING_ASKS.has(cardId);
		case "renting":
			return !RENTING_SKIPS.has(cardId);
		default:
			return true;
	}
}

/** Whether a question is one of this person's at all — for My picks. */
export function isAskedOf(
	card: TradeoffCardV3,
	answers: Answers,
	agent: boolean,
): boolean {
	return card.first !== undefined
		? openingPath(answers, undefined, agent).some((q) => q.id === card.id)
		: asksTradeoff(answers, agent, card.id);
}

/**
 * Where a question stands in this person's opening: its number, the path's
 * length, and which are answered. Counted by the answers given, so a question
 * swiped past leaves no gap. Drawn as "Question n of N" over a bar in
 * phase779; since phase788 the place block reads it only to title the last
 * question "One last question".
 */
export function openingProgress(
	cardId: string,
	answers: Answers,
	settled?: ReadonlySet<string>,
): { number: number; steps: { id: string; done: boolean; here: boolean }[] } {
	const path = openingPath(answers, settled);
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
 * about the person — why, and the retired whether they live here and how
 * far along — state none. A retired question's answer states none, but for
 * the two-figure budget's.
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
				out.push({ fit: (f) => doorFit(f, { field: "priceNear", value }) });
			}
			continue;
		}
		if (q.first === undefined) continue;
		if (a.option !== undefined) {
			// A row the bank has says what it asks.
			const option = a.option;
			const where: OptionMatch | undefined = q.options?.find(
				(o) => o.id === option,
			)?.where;
			if (where) out.push({ fit: (f) => optionFit(f, where) });
			continue;
		}
		if (q.options !== undefined) continue;
		const side = a.chose === "left" ? q.left : q.right;
		const place = side.place;
		if (side.open || place === undefined) continue;
		out.push({ fit: (f) => doorFit(f, place) });
	}
	return out;
}

/** A place with no figure for a condition half-misses it. */
const UNKNOWN = 0.5;

/** How a place stands against the conditions. */
export function standingOf(
	f: ItemFeatures,
	conditions: readonly Condition[],
): { misses: number } {
	let misses = 0;
	for (const c of conditions) {
		const fit = c.fit(f);
		if (fit === undefined) misses += UNKNOWN;
		else if (!fit) misses += 1;
	}
	return { misses };
}

/**
 * What a miss takes off a place's score. `soft`: a tenth of the scale each,
 * so the places that fit lead and the deck still mixes. Otherwise more than
 * the whole scale, so no score lifts a place over one that misses less.
 */
export function missPenalty(strength: Strength): number {
	return strength === "soft" ? 10 : 200;
}
