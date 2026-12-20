/**
 * The You tab's "What matters to you" row (phase1083): what the buyer said, in
 * one line — the priorities on the two highest steps ("A lot", "It's the whole
 * reason"), highest first, by name. The five rows with their dots are behind
 * the row (`components/you/PrioritiesSheet.tsx`).
 *
 * The lower two steps are left out on purpose: every priority starts on "A
 * little", so naming those would list all five for a buyer who has said
 * nothing.
 *
 * Pure: the caller hands over the weights.
 */
import {
	MAX_WEIGHT,
	type PriorityWeights,
	rankedPriorities,
} from "@percho/shared/priorities";

/** What the row says when nothing is on the two highest steps. */
export const NOTHING_HIGH = "Nothing yet";

export function prioritySummary(weights: PriorityWeights): string {
	const high = rankedPriorities(weights).filter(
		(p) => weights[p.key] >= MAX_WEIGHT - 1,
	);
	return high.length > 0 ? high.map((p) => p.label).join(", ") : NOTHING_HIGH;
}
