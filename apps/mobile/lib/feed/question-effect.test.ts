/**
 * The place questions against the live pool of 2026-12-07 (59 filmed
 * neighbourhoods, 55 of them with `homeFacts`, and 8 city films —
 * `fixtures/live-pool-2026-12-07.json`; the pool of 2026-11-29 until
 * phase741, which had neither the home facts nor enough places per highway).
 *
 * Owner, 2026-11-29: 「问题卡要确保两边都有图像 并且答案可以帮助推荐」. So, for
 * every place question with two doors: both carry pictures whenever it is
 * asked, and either answer moves the next places dealt towards that side.
 *
 * Since phase759 the deck opens on eight opening questions (`opening.test.ts`
 * has their order and the list questions among them); the trade-offs follow.
 * They are tested here from a buyer who has swiped past the opening twice —
 * `PAST_OPENING` — so the questions dealt are the trade-offs.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { placeMatches } from "@percho/shared/recommend";
import { describe, expect, it } from "vitest";
import type { CommunityCardV3, TradeoffCardV3 } from "./card-types";
import { TRADEOFFS } from "./content";
import { generateFeed } from "./generate-feed";
import { OPENERS } from "./opening";
import { communityFeatures, scoreContext } from "./place-score";
import { parsePoolResponse } from "./pool-dto";
import { EMPTY_SIGNALS, type SignalState } from "./signals";

const pool = parsePoolResponse(
	JSON.parse(
		readFileSync(join(__dirname, "fixtures/live-pool-2026-12-07.json"), "utf8"),
	),
).pool;

/** The place questions with two doors that the deck may still ask. */
const DOOR_QUESTIONS = TRADEOFFS.filter(
	(q) => q.places && q.options === undefined && !q.retired,
);

/** The place questions of three or four answers (phase968). */
const OPTION_QUESTIONS = TRADEOFFS.filter(
	(q) =>
		q.places && q.options !== undefined && q.first === undefined && !q.retired,
);

/** A buyer who swiped past every opening question twice: they are not asked again. */
const PAST_OPENING: SignalState = {
	...EMPTY_SIGNALS,
	questionSkips: Object.fromEntries(OPENERS.map((q) => [q.id, 2])),
};

/** The first question in a deck's first twelve cards — its eleventh, a trade-off. */
function firstQuestion(signals: SignalState): TradeoffCardV3 | undefined {
	return generateFeed({
		stage: 4,
		signals,
		pool,
		seenIds: [],
		count: 12,
		listings: false,
	}).cards.find((c): c is TradeoffCardV3 => c.kind === "tradeoff");
}

/** An answer to a card of answers: the option's id. */
function optionAnswer(q: TradeoffCardV3, option: string) {
	return { axis: q.axis, cardId: q.id, chose: "left" as const, option };
}

/** An answer to a card as it was dealt — its figures and highways with it. */
function answerTo(q: TradeoffCardV3, chose: "left" | "right") {
	const chosen = chose === "left" ? q.left : q.right;
	const other = chose === "left" ? q.right : q.left;
	return {
		axis: q.axis,
		cardId: q.id,
		chose,
		...(chosen.place?.field === "priceNear" && chosen.place.value !== undefined
			? { value: chosen.place.value }
			: {}),
		...(chosen.place?.field === "corridor" && chosen.place.value !== undefined
			? { pick: chosen.place.value }
			: {}),
		...(other.place?.field === "corridor" && other.place.value !== undefined
			? { pass: other.place.value }
			: {}),
	};
}

/**
 * Every trade-off the live pool deals, answering "left" to each as it comes,
 * as dealt — the side of town with its two highways.
 */
const DEALT: TradeoffCardV3[] = [];
{
	let signals = PAST_OPENING;
	const rounds = DOOR_QUESTIONS.length + OPTION_QUESTIONS.length;
	for (let round = 0; round < rounds; round++) {
		const q = firstQuestion(signals);
		if (q === undefined) break;
		DEALT.push(q);
		const first = q.options?.[0]?.id;
		signals = {
			...signals,
			answers: [
				...(signals.answers ?? []),
				first !== undefined ? optionAnswer(q, first) : answerTo(q, "left"),
			],
		};
	}
}
/** The two-figure budget is no longer dealt: its figures, as it used to carry them. */
const BUDGET = TRADEOFFS.find((q) => q.id === "to-budget") as TradeoffCardV3;
const DEALT_BUDGET: TradeoffCardV3 = {
	...BUDGET,
	left: { ...BUDGET.left, place: { field: "priceNear", value: 525_000 } },
	right: { ...BUDGET.right, place: { field: "priceNear", value: 875_000 } },
};
/** A question as dealt — the bank's own entry when its sides are fixed. */
function asDealt(q: TradeoffCardV3): TradeoffCardV3 {
	return [DEALT_BUDGET].find((d) => d.id === q.id) ?? q;
}

function places(signals: SignalState, count = 12): CommunityCardV3[] {
	return generateFeed({
		stage: 4,
		signals,
		pool,
		seenIds: [],
		count,
		listings: false,
	}).cards.filter((c): c is CommunityCardV3 => c.kind === "community");
}

function answered(q: TradeoffCardV3, chose: "left" | "right"): SignalState {
	return { ...PAST_OPENING, answers: [answerTo(asDealt(q), chose)] };
}

/** How many of the first `n` neighbourhoods dealt fall on the side chosen. */
function onSide(
	q: TradeoffCardV3,
	chose: "left" | "right",
	dealt: readonly CommunityCardV3[],
	n: number,
): number {
	const ctx = scoreContext(EMPTY_SIGNALS, pool);
	const match = (chose === "left" ? asDealt(q).left : asDealt(q).right).place;
	if (match === undefined) return 0;
	return dealt
		.slice(0, n)
		.filter((c) => placeMatches(communityFeatures(c), match, ctx)).length;
}

describe("every place question, on the live pool", () => {
	it("is asked with pictures on both doors, the same number each side", () => {
		const ctx = scoreContext(PAST_OPENING, pool);
		for (const q of DEALT) {
			if (q.options !== undefined) {
				// Every answer that asks something has places behind it, and a
				// picture card a picture for every answer (phase968).
				for (const o of q.options) {
					const match = o.place;
					if (o.open || match === undefined) continue;
					expect(
						pool.communities.filter((c) =>
							placeMatches(communityFeatures(c), match, ctx),
						).length,
						`${q.id}: ${o.label}`,
					).toBeGreaterThanOrEqual(2);
					if (q.look === "grid") expect(o.frame, o.id).toMatch(/^https:\/\//);
				}
				continue;
			}
			// Places stand behind both doors, not only pictures (phase741).
			for (const side of [q.left, q.right]) {
				const match = side.place;
				expect(
					match &&
						pool.communities.filter((c) =>
							placeMatches(communityFeatures(c), match, ctx),
						).length,
					`${q.id}: ${side.label}`,
				).toBeGreaterThanOrEqual(2);
			}
			const l = q.left.photos?.length ?? 0;
			expect(l, q.id).toBeGreaterThanOrEqual(2);
			expect(q.right.photos?.length, q.id).toBe(l);
			for (const p of [...(q.left.photos ?? []), ...(q.right.photos ?? [])]) {
				expect(p.url, q.id).toMatch(/^https:\/\//);
			}
		}
		const asked = DEALT.map((q) => q.id);
		// No opening question among them, and none twice.
		expect(asked.filter((id) => OPENERS.some((q) => q.id === id))).toEqual([]);
		expect(new Set(asked).size).toBe(asked.length);
		// None that is retired, and the six of phase968 on today's pool.
		expect(
			asked.filter((id) => TRADEOFFS.find((t) => t.id === id)?.retired),
		).toEqual([]);
		expect([...asked].sort()).toEqual(
			[...DOOR_QUESTIONS, ...OPTION_QUESTIONS].map((q) => q.id).sort(),
		);
	});

	it("words the drive question's homes and drive from the places behind each answer", () => {
		const drive = DEALT.find((q) => q.id === "to-drive");
		expect(drive?.options?.[0]?.detail).toMatch(/^Around [\d,]+ sq ft$/);
		expect(drive?.options?.[1]?.detail).toMatch(
			/^Around \d+ min to the highway$/,
		);
		expect(drive?.options?.[2]?.detail).toBeUndefined();
	});

	for (const q of DOOR_QUESTIONS) {
		for (const chose of ["left", "right"] as const) {
			// A door that narrows nothing moves nothing.
			if ((chose === "left" ? q.left : q.right).open) continue;
			it(`${q.id}: "${chose}" brings that side forward`, () => {
				const before = onSide(q, chose, places(PAST_OPENING), 4);
				const after = onSide(q, chose, places(answered(q, chose)), 4);
				// City films have no side for most questions, so count
				// neighbourhoods: of the first four dealt, more are on the side
				// chosen than were before — or all four already were.
				expect(after, `${q.id} ${chose}`).toBeGreaterThanOrEqual(
					Math.min(4, before + 1),
				);
			});
		}
	}

	for (const q of OPTION_QUESTIONS) {
		for (const o of q.options ?? []) {
			const match = o.place;
			if (o.open || match === undefined) continue;
			it(`${q.id}: "${o.id}" brings its places forward`, () => {
				const ctx = scoreContext(EMPTY_SIGNALS, pool);
				const count = (dealt: readonly CommunityCardV3[]) =>
					dealt
						.slice(0, 4)
						.filter((c) => placeMatches(communityFeatures(c), match, ctx))
						.length;
				const before = count(places(PAST_OPENING));
				const after = count(
					places({ ...PAST_OPENING, answers: [optionAnswer(q, o.id)] }),
				);
				expect(after, `${q.id} ${o.id}`).toBeGreaterThanOrEqual(
					Math.min(4, before + 1),
				);
			});
		}
	}
});
