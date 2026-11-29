/**
 * The place questions against the live pool of 2026-11-29 (21 filmed
 * neighbourhoods, 8 city films — `fixtures/live-pool-2026-11-29.json`).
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
		readFileSync(join(__dirname, "fixtures/live-pool-2026-11-29.json"), "utf8"),
	),
).pool;

const PLACE_QUESTIONS = TRADEOFFS.filter((q) => q.places);
/** Budget figures as the live pool deals them. */
const BUDGET = { left: 675_000, right: 900_000 };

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
	const value = q.left.place?.field === "priceNear" ? BUDGET[chose] : undefined;
	return {
		...EMPTY_SIGNALS,
		answers: [
			{
				axis: q.axis,
				cardId: q.id,
				chose,
				...(value !== undefined ? { value } : {}),
			},
		],
	};
}

/** How many of the first `n` neighbourhoods dealt fall on the side chosen. */
function onSide(
	q: TradeoffCardV3,
	chose: "left" | "right",
	dealt: readonly CommunityCardV3[],
	n: number,
): number {
	const ctx = scoreContext(EMPTY_SIGNALS, pool);
	const side = chose === "left" ? q.left : q.right;
	const match =
		side.place?.field === "priceNear"
			? { field: "priceNear" as const, value: BUDGET[chose] }
			: side.place;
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
			const q = generateFeed({
				stage: 4,
				signals,
				pool,
				seenIds: [],
				count: 4,
				listings: false,
			}).cards[3];
			if (q?.kind !== "tradeoff") break;
			asked.push(q.id);
			const l = q.left.photos?.length ?? 0;
			expect(l, q.id).toBeGreaterThanOrEqual(2);
			expect(q.right.photos?.length, q.id).toBe(l);
			for (const p of [...(q.left.photos ?? []), ...(q.right.photos ?? [])]) {
				expect(p.url, q.id).toMatch(/^https:\/\//);
			}
			signals = {
				...signals,
				answers: [
					...(signals.answers ?? []),
					{
						axis: q.axis,
						cardId: q.id,
						chose: "left",
						...(q.left.place?.field === "priceNear" &&
						q.left.place.value !== undefined
							? { value: q.left.place.value }
							: {}),
					},
				],
			};
		}
		// Most of the bank is askable on today's pool.
		expect(asked.length).toBeGreaterThanOrEqual(5);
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
