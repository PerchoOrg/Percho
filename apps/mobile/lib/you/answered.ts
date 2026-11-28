/**
 * "You said" on the You tab (phase427): the place questions the buyer has
 * answered, as the door they chose read — "Around $900K", "A quiet street".
 *
 * Only place questions: those are the ones that order the feed in this build
 * (`place-score.ts`). Newest last, as they were answered.
 *
 * Pure: the caller hands over the answers.
 */
import { TRADEOFFS } from "../feed/content";
import { priceLabel } from "../feed/generate-feed";
import type { TradeoffAnswer } from "../feed/signals";

export function answeredLabels(
	answers: readonly TradeoffAnswer[] | undefined,
): string[] {
	const out: string[] = [];
	for (const answer of answers ?? []) {
		const question = TRADEOFFS.find((q) => q.id === answer.cardId);
		if (!question?.places) continue;
		const side = answer.chose === "left" ? question.left : question.right;
		out.push(
			answer.value !== undefined
				? `Around ${priceLabel(answer.value)}`
				: side.label,
		);
	}
	return out;
}
