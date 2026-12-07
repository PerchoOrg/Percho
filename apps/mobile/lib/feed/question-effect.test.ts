/**
 * The place questions against the live pool of 2026-12-07 (59 filmed
 * neighbourhoods, 55 of them with `homeFacts`, and 8 city films —
 * `fixtures/live-pool-2026-12-07.json`; the pool of 2026-11-29 until
 * phase741, which had neither the home facts nor enough places per highway).
 *
 * Owner, 2026-11-29: 「问题卡要确保两边都有图像 并且答案可以帮助推荐」. So, for
 * every place question: both doors carry pictures whenever it is asked, and
 * either answer moves the next places dealt towards that side.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { placeMatches } from "@percho/shared/recommend";
import { describe, expect, it } from "vitest";
import type { CommunityCardV3, TradeoffCardV3 } from "./card-types";
import { TRADEOFFS } from "./content";
import { generateFeed } from "./generate-feed";
import { communityFeatures, scoreContext } from "./place-score";
import { parsePoolResponse } from "./pool-dto";
import { EMPTY_SIGNALS, type SignalState } from "./signals";

const pool = parsePoolResponse(
	JSON.parse(
		readFileSync(join(__dirname, "fixtures/live-pool-2026-12-07.json"), "utf8"),
	),
).pool;

const PLACE_QUESTIONS = TRADEOFFS.filter((q) => q.places);

/** The first question in a deck's first four cards. */
function firstQuestion(signals: SignalState): TradeoffCardV3 | undefined {
	return generateFeed({
		stage: 4,
		signals,
		pool,
		seenIds: [],
		count: 4,
		listings: false,
	}).cards.find((c): c is TradeoffCardV3 => c.kind === "tradeoff");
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
 * The two questions whose sides are filled in when they are dealt, as the
 * live pool deals them: the budget's two figures, the side of town's two
 * highways.
 */
const DEALT_BUDGET = firstQuestion(EMPTY_SIGNALS);
const DEALT_SIDE =
	DEALT_BUDGET &&
	firstQuestion({
		...EMPTY_SIGNALS,
		answers: [answerTo(DEALT_BUDGET, "left")],
	});
/** A question as dealt — the bank's own entry when its sides are fixed. */
function asDealt(q: TradeoffCardV3): TradeoffCardV3 {
	return [DEALT_BUDGET, DEALT_SIDE].find((d) => d?.id === q.id) ?? q;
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
	return { ...EMPTY_SIGNALS, answers: [answerTo(asDealt(q), chose)] };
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
		let signals = EMPTY_SIGNALS;
		const asked: string[] = [];
		// Answer whatever is asked, again and again, until nothing more is.
		for (let round = 0; round < PLACE_QUESTIONS.length; round++) {
			const q = firstQuestion(signals);
			if (q === undefined) break;
			asked.push(q.id);
			// Places stand behind both doors, not only pictures (phase741).
			const ctx = scoreContext(signals, pool);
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
			signals = {
				...signals,
				answers: [...(signals.answers ?? []), answerTo(q, "left")],
			};
		}
		// The three that speak to the heaviest parts of the score come first,
		// in their order.
		expect(asked.slice(0, 3)).toEqual(["to-budget", "to-side", "to-home-kind"]);
		// One thing is asked once: of the three that ask "room or reach", one.
		expect(
			asked.filter(
				(id) => TRADEOFFS.find((t) => t.id === id)?.asks === "room-or-reach",
			),
		).toHaveLength(1);
		// Most of the bank is askable on today's pool.
		expect(asked.length).toBeGreaterThanOrEqual(6);
	});

	it("names the two highways with the most places, and the cities along them", () => {
		expect(DEALT_SIDE?.id).toBe("to-side");
		expect(DEALT_SIDE?.left.label).toMatch(/^Up (GA-400|I-85)$/);
		expect(DEALT_SIDE?.right.label).toMatch(/^Up (GA-400|I-85)$/);
		expect(DEALT_SIDE?.left.label).not.toBe(DEALT_SIDE?.right.label);
		expect(DEALT_SIDE?.left.support).toMatch(/ · /);
	});

	for (const q of PLACE_QUESTIONS) {
		for (const chose of ["left", "right"] as const) {
			it(`${q.id}: "${chose}" brings that side forward`, () => {
				const before = onSide(q, chose, places(EMPTY_SIGNALS), 4);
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
});
