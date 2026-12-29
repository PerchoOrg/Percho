/**
 * A city film at the whole screen. The film is drawn to the feed card's shape,
 * 1080 × 1576, and a phone is much narrower: covering it trims a sixth of the
 * width off each side, and the figures burned into the film start 8.5% in
 * (`LEFT_EDGE`, `scripts/render-worker/callouts.py`). "32,421 jobs in Bothell"
 * lost its first digit (owner, 2026-12-29: 「explore全屏的时候会截掉文字」).
 */
const FILM_W = 1080;
const FILM_H = 1576;
/** The band of the film's width a figure, its label and its source stand in. */
const WORDS_LEFT = 0.085;
const WORDS_RIGHT = 0.76;
/** Air kept beside them: the margin of the page's own words over the film. */
const MARGIN = 12;

export interface FilmFrame {
	width: number;
	height: number;
	left: number;
	top: number;
}

/**
 * The film drawn to cover a `width` × `height` box, but never so large that the
 * figures' band is trimmed, and moved aside as little as keeps the band clear.
 * On a tall phone that leaves it about 6% short of the foot, where the line
 * and the credit stand (`FilmFrame.height` < `height`); it never leaves a side
 * open. PURE.
 */
export function figureFrame(width: number, height: number): FilmFrame {
	const covering = Math.max(width, (height * FILM_W) / FILM_H);
	const clear = (width - 2 * MARGIN) / (WORDS_RIGHT - WORDS_LEFT);
	const w = Math.max(width, Math.min(covering, clear));
	const h = (w * FILM_H) / FILM_W;
	const centred = (width - w) / 2;
	const left = Math.min(
		0,
		Math.max(
			width - w,
			Math.min(
				Math.max(centred, MARGIN - WORDS_LEFT * w),
				width - MARGIN - WORDS_RIGHT * w,
			),
		),
	);
	return { width: w, height: h, left, top: Math.min(0, (height - h) / 2) };
}
