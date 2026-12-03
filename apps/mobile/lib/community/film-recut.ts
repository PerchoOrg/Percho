/**
 * The words of the owner's film re-cut bar (phase611,
 * `components/community/FilmRecutBar.tsx`).
 */

/**
 * "2 to remove, 3 to re-frame · 12 not reviewed" — what a re-cut would do,
 * then how many of the model's proposals he has not ruled on. A re-cut leaves
 * those as they are (phase612: only what he approved is applied).
 */
export function changesLine(c: {
	deleted: number;
	reframed: number;
	proposals?: number;
}): string {
	const parts = [
		c.deleted > 0 ? `${c.deleted} to remove` : "",
		c.reframed > 0 ? `${c.reframed} to re-frame` : "",
	].filter(Boolean);
	const waiting = parts.length > 0 ? parts.join(", ") : "Nothing waiting";
	return (c.proposals ?? 0) > 0
		? `${waiting} · ${c.proposals} not reviewed`
		: waiting;
}
