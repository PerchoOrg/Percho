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

/** A re-cut's stage as the bar shows it: the server's, plus "done". */
export type BarStage =
	| "idle"
	| "rendering"
	| "queued"
	| "assembling"
	| "done"
	| "failed";

export const inProgress = (s: BarStage): boolean =>
	s === "rendering" || s === "queued" || s === "assembling";

/**
 * The bar's line for a re-cut that has been asked for (phase623; owner:
 * 「recut 之后要显示enum状态」). Null when there is no re-cut to speak of.
 */
export function stageLine(stage: BarStage): string | null {
	switch (stage) {
		case "rendering":
			return "1 of 3 · Rendering shots";
		case "queued":
			return "2 of 3 · Waiting to assemble";
		case "assembling":
			return "3 of 3 · Assembling video";
		case "done":
			return "Done. Reopen this page for the new video.";
		case "failed":
			return "Re-cut failed.";
		default:
			return null;
	}
}
