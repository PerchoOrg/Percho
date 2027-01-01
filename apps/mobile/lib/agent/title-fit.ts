/**
 * A step's title and the small button at the end of its line (phase1187).
 *
 * "Choose communities" in the title's face is 257 pt wide and "Saved picks"
 * as a button 97: with the margins that is a line of 402 pt, more than most
 * iPhones have. So the title is drawn a little smaller to let the button's
 * words stand whole (390 pt wide: 23 pt for 24), and where that would take
 * more than a tenth off it the button says its short words instead (375 pt
 * wide: "Saved · 3"). Measured on the phone, since type may be set larger.
 */

/** The title is not drawn under this share of its size for the whole words. */
const LEAST_FOR_WHOLE = 0.9;
/** Nor under this for any. */
const LEAST = 0.6;

export type TitleFit = {
	/** The button says its short words. */
	short: boolean;
	/** The share of its size the title is drawn at. */
	scale: number;
};

export function titleFit({
	room,
	title,
	button,
	short,
}: {
	/** The line's width, less the space kept between the two. */
	room: number;
	/** The title's width at its whole size. */
	title: number;
	/** The button's width as it now is. */
	button: number;
	/** The button already says its short words. */
	short: boolean;
}): TitleFit {
	const scale = Math.min(1, (room - button) / title);
	// The short words are narrower: the button is measured again with them.
	if (!short && scale < LEAST_FOR_WHOLE) return { short: true, scale: 1 };
	return { short, scale: Math.max(LEAST, scale) };
}
