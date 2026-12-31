/**
 * The whole pool, asked for once (phase1597): every filmed community, city and
 * metro area, some 240 KB as sent and 1.7 MB opened out.
 *
 * Each screen that reads it asked for it itself, so the feed's answer was
 * fetched and parsed again as each Explore page opened, for the three
 * photographs of "You may also like". Whoever asks while an answer is on its
 * way waits for that one, and whoever asks soon after it has it at once.
 */
import type { FeedPool } from "./generate-feed";

export interface WholePool {
	pool: FeedPool;
	done: boolean;
}

/** Past this it is asked for again: a place may have come on show, or left it. */
export const WHOLE_FRESH_MS = 5 * 60 * 1000;

let last: { url: string; at: number; answer: Promise<WholePool> } | null = null;

/** What `url` answers: the last answer while it is fresh, else `ask`'s. A failure is not kept. */
export function askWhole(
	url: string,
	ask: () => Promise<WholePool>,
	now = Date.now(),
): Promise<WholePool> {
	if (last && last.url === url && now - last.at < WHOLE_FRESH_MS) {
		return last.answer;
	}
	const mine = { url, at: now, answer: ask() };
	last = mine;
	mine.answer.catch(() => {
		if (last === mine) last = null;
	});
	return mine.answer;
}
