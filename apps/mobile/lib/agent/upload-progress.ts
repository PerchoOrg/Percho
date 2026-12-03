/**
 * How far a batch of uploads is, and how many go at once (phase651). Pure, so
 * it is tested without a phone.
 */

/** Files sent at the same time: two, so a long video does not hold the photos behind it. */
export const UPLOADS_AT_ONCE = 2;

/**
 * The share of all the bytes that has gone, 0–1. `sent[i]` is what file `i`
 * has sent so far; a file never counts for more than its own size.
 */
export function overall(
	sizes: readonly number[],
	sent: readonly number[],
): number {
	const total = sizes.reduce((a, b) => a + Math.max(b, 0), 0);
	if (total <= 0) return 0;
	const gone = sizes.reduce(
		(a, size, i) => a + Math.min(Math.max(sent[i] ?? 0, 0), Math.max(size, 0)),
		0,
	);
	return gone / total;
}

/** Run `work` over `count` indexes, at most `atOnce` at a time. */
export async function pool(
	count: number,
	atOnce: number,
	work: (i: number) => Promise<void>,
): Promise<void> {
	let next = 0;
	const lane = async () => {
		while (next < count) {
			const i = next++;
			await work(i);
		}
	};
	await Promise.all(
		Array.from({ length: Math.max(1, Math.min(atOnce, count)) }, lane),
	);
}
