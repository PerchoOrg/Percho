/**
 * The words of the owner's film re-cut bar (phase611,
 * `components/community/FilmRecutBar.tsx`).
 */

/** "2 to remove, 3 to re-frame" — what a re-cut would do. */
export function changesLine(c: { deleted: number; reframed: number }): string {
	const parts = [
		c.deleted > 0 ? `${c.deleted} to remove` : "",
		c.reframed > 0 ? `${c.reframed} to re-frame` : "",
	].filter(Boolean);
	return parts.length > 0 ? parts.join(", ") : "Nothing waiting";
}
