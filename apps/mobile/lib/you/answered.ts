/**
 * "You said" on the You tab (phase427): the place questions the buyer has
 * answered, as the door they chose read — "Around $900K", "A quiet street".
 *
 * Only place questions: those are the ones that order the feed in this build
 * (`place-score.ts`). Newest last, as they were answered.
 *
 * Since phase741 each is a row that can be turned or taken back (owner,
 * 2026-12-07, on `/demos/community-filter-v3`: 「可以」): so it carries the
 * question, and the other door where the answer can be turned to it.
 *
 * Pure: the caller hands over the answers.
 */
import { TRADEOFFS } from "../feed/content";
import { priceLabel } from "../feed/generate-feed";
import type { TradeoffAnswer } from "../feed/signals";

export interface AnsweredRow {
	cardId: string;
	/** The question as the card asked it. */
	prompt: string;
	/** The door chosen. */
	label: string;
	/**
	 * The door not chosen — absent when it was never kept (a budget answered
	 * before phase741), and then the answer can only be removed.
	 */
	other?: string;
}

export function answeredRows(
	answers: readonly TradeoffAnswer[] | undefined,
): AnsweredRow[] {
	const out: AnsweredRow[] = [];
	for (const answer of answers ?? []) {
		const question = TRADEOFFS.find((q) => q.id === answer.cardId);
		if (!question?.places) continue;
		// A list question (phase759): the row tapped, in the card's own words.
		// It has no other door; the answer is changed by removing it.
		if (question.options !== undefined) {
			const label =
				answer.said ??
				question.options.find((o) => o.id === answer.option)?.label;
			if (label !== undefined) {
				out.push({ cardId: question.id, prompt: question.prompt, label });
			}
			continue;
		}
		const chosen = answer.chose === "left" ? question.left : question.right;
		const passed = answer.chose === "left" ? question.right : question.left;
		// The budget's figures and the side of town's highways were named when
		// the card was dealt, and are kept with the answer.
		const dealt =
			chosen.place?.field === "priceNear" || chosen.place?.field === "corridor";
		const label =
			answer.value !== undefined
				? `Around ${priceLabel(answer.value)}`
				: answer.pick !== undefined
					? `Up ${answer.pick}`
					: chosen.label;
		const other =
			answer.otherValue !== undefined
				? `Around ${priceLabel(answer.otherValue)}`
				: answer.pass !== undefined
					? `Up ${answer.pass}`
					: dealt
						? undefined
						: passed.label;
		out.push({
			cardId: question.id,
			prompt: question.prompt,
			label,
			...(other !== undefined ? { other } : {}),
		});
	}
	return out;
}
