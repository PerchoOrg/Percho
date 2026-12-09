/**
 * The agent's talking portrait (phase475): a circle burned into a Spotlight
 * cut by `scripts/render-worker/portrait.py` — top at 17% of the film's
 * height, 24% of its width across, 3% in from the right, on a 1080 × 1576
 * film. The feed card shows the film whole, so the shares carry over to it
 * (`CardCorner`).
 */
export const PORTRAIT_TOP = 0.17;
export const PORTRAIT_SIZE = 0.24;
export const PORTRAIT_RIGHT = 0.03;
const FILM_W = 1080;
const FILM_H = 1576;

/** Where the film and its circle land in a box the film covers. */
export interface PortraitFrame {
	/** The film's drawn size and offset in the box (offsets ≤ 0). */
	width: number;
	height: number;
	left: number;
	top: number;
	/** The circle, from the box's top and right edges. */
	circleTop: number;
	circleRight: number;
	circleSize: number;
}

/**
 * The film drawn to cover a `width` × `height` box, as `cover` would, but
 * lowered until the circle's top is at `clearOf` or below — the explore
 * hero is shorter than the film, and centring it put the circle under the
 * status bar and the button row (phase858). Never lowered past the film's
 * own top edge; only the foot is trimmed more.
 */
export function portraitFrame(
	width: number,
	height: number,
	clearOf: number,
): PortraitFrame {
	const scale = Math.max(width / FILM_W, height / FILM_H);
	const w = FILM_W * scale;
	const h = FILM_H * scale;
	const left = (width - w) / 2;
	const centred = (height - h) / 2;
	const top = Math.min(0, Math.max(centred, clearOf - PORTRAIT_TOP * h));
	return {
		width: w,
		height: h,
		left,
		top,
		circleTop: top + PORTRAIT_TOP * h,
		circleRight: PORTRAIT_RIGHT * w + left,
		circleSize: PORTRAIT_SIZE * w,
	};
}
